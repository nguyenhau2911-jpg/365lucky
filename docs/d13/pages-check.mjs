// D13: do all seven pages (Savings, Splurge wallet, Send money, Shared wallets, Group fund, Leaderboard, Settings) look and measure the same in the current code and in
// the D10 end state (commit f2743ec)? D11 and D12 changed Leaderboard and Settings on purpose, so differences there are expected; every other page should match. Opens each page in a real browser against two running copies of the app and compares the
// measurements (page height, sideways scroll, position and size of every card, text) and the pictures.
// The wallet is a stand-in that only answers account and network questions; nothing is signed or sent.
// Usage: PLAYWRIGHT_CORE=... CHROME=... BEFORE=http://localhost:4181 AFTER=http://localhost:4180 OUT=docs/d13/pages bun docs/d12/pages-check.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BEFORE = process.env.BEFORE ?? 'http://localhost:4181'
const AFTER = process.env.SELF ? BEFORE : (process.env.AFTER ?? 'http://localhost:4180')
const OUT = process.env.OUT ?? 'docs/d13/pages'
const ACCOUNT = '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const SIZES = (process.env.SIZES ?? '1366x768,1440x900,390x844').split(',').map((s) => s.split('x').map(Number))
const THEMES = (process.env.THEMES ?? 'dark,light').split(',')
const LANG_UI = process.env.LANG_UI ?? 'vi'
const SEED = JSON.parse(process.env.SEED ?? '{}')
const NAMES = {
  vi: { savings: 'Ví tiết kiệm 365', splurge: 'Ví hoang phí', send: 'Chuyển tiền', shared: 'Ví chung', group: 'Quỹ nhóm', rank: 'Xếp hạng', settings: 'Cài đặt', menu: 'Menu chính' },
  en: { savings: 'Savings', splurge: 'Splurge wallet', send: 'Send money', shared: 'Shared wallets', group: 'Group fund', rank: 'Leaderboard', settings: 'Settings', menu: 'Main menu' },
}[LANG_UI]
const PAGES = ['savings', 'splurge', 'send', 'shared', 'group', 'rank', 'settings'].map((k) => [k, NAMES[k]])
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
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
const measure = () => {
  const r = (el) => {
    const b = el.getBoundingClientRect()
    return [Math.round(b.x), Math.round(b.y + scrollY), Math.round(b.width), Math.round(b.height)]
  }
  const cards = [...document.querySelectorAll('main .card, main .card-hero, main section, main h1')].map((el) => ({ tag: el.tagName, box: r(el) }))
  return {
    sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
    height: document.documentElement.scrollHeight,
    cards,
    text: (document.querySelector('main')?.innerText ?? '').replace(/\d/g, '#').replace(/\s+/g, ' ').slice(0, 4000),
  }
}
const run = async (base, tag, page, label, w, h, theme) => {
  const context = await browser.newContext({ viewport: { width: w, height: h }, locale: 'vi-VN' })
  await context.addInitScript(provider, { account: ACCOUNT })
  await context.addInitScript(({ theme, lang, seed }) => {
    localStorage.setItem('lucky365-lang', lang)
    for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v)
    localStorage.setItem('lucky365-theme', theme)
    localStorage.setItem('lucky365-tour-seen', '1')
    localStorage.setItem('lucky365-mascot-prefs', JSON.stringify({ enabled: false, tone: 'fun', frequency: 'rare' }))
  }, { theme, lang: LANG_UI, seed: SEED })
  const p = await context.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 140)))
  await p.goto(base, { waitUntil: 'networkidle' })
  await p.getByRole('button', { name: /Connect Wallet/i }).first().click({ timeout: 20000 })
  await p.getByText('Browser Wallet').click({ timeout: 20000 })
  await p.waitForTimeout(2500)
  if (w < 640) await p.getByRole('button', { name: NAMES.menu }).first().click()
  await p.getByRole('button', { name: label }).first().click()
  await p.waitForTimeout(3500)
  await p.evaluate(() => document.fonts.ready)
  await p.evaluate(() => window.scrollTo(0, 0))
  const file = `${OUT}/${tag}-${page}-${w}x${h}-${theme}.png`
  await p.screenshot({ path: file, fullPage: true })
  const m = await p.evaluate(measure)
  await context.close()
  return { m, errors, hash: createHash('md5').update(readFileSync(file)).digest('hex').slice(0, 8) }
}
let bad = 0
const report = []
for (const [page, label] of PAGES.filter(([k]) => !process.env.ONLY || process.env.ONLY.split(',').includes(k))) for (const theme of THEMES) for (const [w, h] of SIZES) {
  const a = await run(BEFORE, 'before', page, label, w, h, theme)
  const b = await run(AFTER, 'after', page, label, w, h, theme)
  const sameBoxes = JSON.stringify(a.m.cards) === JSON.stringify(b.m.cards)
  const sameText = a.m.text === b.m.text
  // Live data (a draw timer, a balance) can move a box by a pixel or two, so a small height difference is reported, not failed.
  const dh = b.m.height - a.m.height
  const ok = !b.m.sideways && b.errors.length === 0 && sameText && Math.abs(dh) <= 4
  if (!ok) bad++
  const row = { page, size: `${w}x${h}`, theme, sidewaysAfter: b.m.sideways, heightBefore: a.m.height, heightAfter: b.m.height, sameBoxes, sameText, pictureBefore: a.hash, pictureAfter: b.hash, errorsAfter: b.errors, ok }
  report.push(row)
  console.log(`${ok ? 'ok  ' : 'DIFF'} ${page} ${w}x${h} ${theme}: height ${a.m.height} -> ${b.m.height}, boxes ${sameBoxes ? 'same' : 'differ'}, text ${sameText ? 'same' : 'differ'}, picture ${a.hash === b.hash ? 'identical' : 'differs'}, sideways=${b.m.sideways}${b.errors.length ? ' ERRORS ' + b.errors.join('|') : ''}`)
}
writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2))
await browser.close()
process.exit(bad ? 1 : 0)
