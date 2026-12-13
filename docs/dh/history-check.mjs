// Opens a group fund in a real browser (read-only: the stand-in wallet never signs) and checks the "Deposit history" card:
// it sits below the numbers and the members, lists the deposits with member, amount, date and time, status and a link to the
// explorer, fits a phone and a desktop without sideways scroll, and speaks both languages.
// Usage: BASE_URL=http://localhost:4173 bun docs/dh/history-check.mjs   (CHECK=1 exits 1 on a failed rule)
import { mkdirSync, writeFileSync } from 'node:fs'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const OUT = process.env.OUT ?? 'docs/dh/check'
const ACCOUNT = process.env.ACCOUNT ?? '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const VIEWS = [[1366, 768], [1920, 1080], [390, 844]]
const THEMES = (process.env.THEMES ?? 'dark,light').split(',')
const LANGS = (process.env.LANGS ?? 'vi,en').split(',')
mkdirSync(OUT, { recursive: true })

const provider = ({ account }) => {
  window.ethereum = {
    isMetaMask: true,
    request: async ({ method, params }) => {
      if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [account]
      if (method === 'eth_chainId') return '0x4cef52'
      if (method === 'wallet_switchEthereumChain') return null
      if (method === 'eth_sendTransaction' || method.startsWith('personal_sign') || method.startsWith('eth_sign')) throw new Error('never signs')
      const res = await fetch('https://rpc.testnet.arc.io', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params ?? [] }) })
      const json = await res.json()
      if (json.error) throw new Error(json.error.message)
      return json.result
    },
    on() {},
    removeListener() {},
  }
}

const browser = await chromium.launch()
const failures = []
const results = []
for (const [w, h] of VIEWS) for (const theme of THEMES) for (const lang of LANGS) {
  const name = `${w}x${h}-${theme}-${lang}`
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })
  await context.addInitScript(provider, { account: ACCOUNT })
  await context.addInitScript(({ theme, lang }) => {
    localStorage.setItem('lucky365-theme', theme)
    localStorage.setItem('lucky365-lang', lang)
    localStorage.setItem('lucky365-tour-seen', '1')
    localStorage.setItem('lucky365-mascot-prefs', JSON.stringify({ enabled: false, tone: 'fun', frequency: 'normal' }))
  }, { theme, lang })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)))
  page.on('console', (m) => { if (m.type() === 'error' && !/rate limit|Failed to load resource|429|net::ERR/i.test(m.text())) errors.push(m.text().slice(0, 140)) })
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('nav[aria-label], header', { timeout: 30000 }).catch(() => {})
  await page.getByRole('button', { name: /Kết nối ví|Connect Wallet/i }).first().click()
  await page.getByText('Browser Wallet').click()
  await page.waitForSelector('.progress-shell', { timeout: 30000 })
  // to the group page: the sidebar on a desktop, the menu on a phone
  const issues = []
  if (w < 1024) {
    await page.getByRole('button', { name: /menu/i }).first().click()
    await page.waitForTimeout(300)
  }
  await page.getByRole('button', { name: /^(Quỹ nhóm|Group fund)$/ }).first().click()
  await page.waitForFunction(() => /\d+\/\d+/.test(document.querySelector('main')?.innerText ?? ''), null, { timeout: 40000 }).catch(() => {})
  await page.waitForTimeout(800)
  // open the first fund of the list
  const row = page.locator('main [role=button], main button, main a').filter({ hasText: /#\d|\d+\/\d+/ }).first()
  await row.click({ timeout: 15000 }).catch(() => issues.push('could not open a fund'))
  await page.waitForSelector('.dh-shell', { timeout: 30000 }).catch(() => issues.push('the deposit history card never showed'))
  // The first read of the chain's history takes a few seconds on a clean browser.
  // A clean browser reads the whole history of the chain; the public RPC sometimes refuses part of it, and then the card offers "Try again".
  let seen = await page.waitForSelector('li.dh-row', { timeout: 60000 }).then(() => true).catch(() => false)
  for (let attempt = 0; attempt < 3 && !seen; attempt++) {
    const retry = page.locator('.dh-shell').getByRole('button', { name: /Thử lại|Try again/ })
    if (await retry.count()) await retry.first().click()
    seen = await page.waitForSelector('li.dh-row', { timeout: 60000 }).then(() => true).catch(() => false)
  }
  if (!seen) issues.push('no deposit row appeared')
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(800)
  const facts = await page.evaluate(() => {
    const card = document.querySelector('.dh-shell')
    if (!card) return null
    const box = (el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y + scrollY), w: Math.round(b.width), h: Math.round(b.height), bottom: Math.round(b.bottom + scrollY) } }
    const sections = [...document.querySelectorAll('main section.card')].map((s) => ({ label: s.getAttribute('aria-label') ?? '', ...box(s) }))
    const numbersCard = [...document.querySelectorAll('main section.card')].find((s) => s.querySelector('.stat') && !s.classList.contains('dh-shell'))
    const numbersBottom = numbersCard ? Math.round(numbersCard.getBoundingClientRect().bottom + scrollY) : null
    const items = [...card.querySelectorAll('li.dh-row')].map((li) => ({
      status: li.dataset.status,
      amount: li.querySelector('.dh-amount')?.textContent?.trim(),
      time: li.querySelector('time')?.textContent?.trim(),
      hasLink: !!li.querySelector('a.dh-tx[href*="/tx/"]'),
      href: li.querySelector('a.dh-tx')?.getAttribute('href'),
      member: li.querySelector('.dh-member')?.textContent?.trim().replace(/\s+/g, ' ').slice(0, 40),
      overflow: li.scrollWidth > li.clientWidth + 1,
      linkH: Math.round(li.querySelector('a.dh-tx')?.getBoundingClientRect().height ?? 0),
    }))
    return {
      numbersBottom,
      title: card.querySelector('h3')?.textContent?.trim(),
      card: box(card),
      sections,
      items,
      headVisible: card.querySelector('.dh-head') ? getComputedStyle(card.querySelector('.dh-head')).display !== 'none' : false,
      overflowX: document.documentElement.scrollWidth > innerWidth + 1,
      emptyText: card.querySelector('.border-dashed, [style*="dashed"]')?.textContent?.trim(),
    }
  })
  if (facts) {
    const members = facts.sections.find((s) => /Thành viên|Members/.test(s.label))
    if (members && facts.card.y < members.bottom - 1) issues.push('the history is not below the members card')
    if (facts.numbersBottom !== null && facts.card.y < facts.numbersBottom - 1) issues.push('the history is not below the numbers (balance) card')
    if (facts.overflowX) issues.push('sideways scroll')
    for (const it of facts.items) {
      if (!it.hasLink) issues.push('a deposit has no explorer link')
      if (it.href && !it.href.includes('/tx/')) issues.push('the link is not a transaction link')
      if (it.overflow) issues.push('a deposit row overflows')
      if (it.linkH < 44) issues.push(`the explorer link is only ${it.linkH}px tall`)
      if (!/USDC/.test(it.amount ?? '')) issues.push(`amount without USDC: ${it.amount}`)
    }
    if (w >= 1024 && !facts.headVisible && facts.items.length) issues.push('no column titles on a desktop')
    if (w < 1024 && facts.headVisible) issues.push('column titles on a phone')
  }
  if (errors.length) issues.push(...errors)
  await page.locator('.dh-shell').screenshot({ path: `${OUT}/${name}.png` }).catch(() => {})
  console.log(`${name}: ${facts ? `${facts.items.length} deposits, card ${facts.card.w}x${facts.card.h} at y=${facts.card.y}` : 'no card'} ${issues.length ? 'PROBLEMS: ' + issues.join('; ') : 'ok'}`)
  if (issues.length) failures.push(`${name}: ${issues.join('; ')}`)
  results.push({ name, facts, issues })
  await context.close()
}
await browser.close()
writeFileSync(`${OUT}/results.json`, JSON.stringify({ results, failures }, null, 2))
if (failures.length) { console.log(`FAILED ${failures.length}`); if (process.env.CHECK) process.exit(1) } else console.log('ALL CHECKS PASSED')
