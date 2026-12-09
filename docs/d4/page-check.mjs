// Checks the D4 redesign (chart and achievements) and the whole Savings page in a real browser (read-only: the stand-in wallet never signs):
//   - all three rows (draw|progress, chart|achievements, board|history) share one 7:5 split: same left edge, same right edge, same column widths
//   - one column below the width where the cards no longer fit; the same rule for every row
//   - the chart shows its dates and amounts, reads a day on hover and with the arrow keys, labels never overlap
//   - the eight badges are all there, earned ones are marked, the others show their progress, nothing is cut off
//   - no sideways scroll, no nested scroll, no console errors
// Usage: BASE_URL=http://localhost:4173 bun docs/d4/page-check.mjs   (CHECK=1 exits 1 on any failed rule; FULL=1366x768-dark,... takes whole-page pictures)
import { mkdirSync, writeFileSync } from 'node:fs'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const OUT = process.env.OUT ?? 'docs/d4/check'
const ACCOUNT = process.env.ACCOUNT ?? '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const SIZES = (process.env.SIZES ?? '1093x620,1229x650,1280x720,1366x768,1440x900,1920x1080').split(',').map((s) => s.split('x').map(Number))
const THEMES = (process.env.THEMES ?? 'dark,light').split(',')
const LANG = process.env.PAGE_LANG ?? 'vi'
const FULL = new Set((process.env.FULL ?? '1366x768-dark,1366x768-light,1920x1080-dark,1093x620-dark').split(','))
const CONTENT_MIN = 944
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

const facts = () => {
  const box = (el) => {
    const b = el.getBoundingClientRect()
    return { x: Math.round(b.x), y: Math.round(b.y + scrollY), w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right), bottom: Math.round(b.bottom + scrollY) }
  }
  const container = document.querySelector('.page-container')
  const rows = [...document.querySelectorAll('.page-grid-fit')].map((row) => ({ left: box(row.children[0]), right: box(row.children[1]) }))
  const row2 = document.querySelectorAll('.page-grid-fit')[1]
  const chartSvg = row2?.querySelector('figure svg')
  const texts = chartSvg ? [...chartSvg.querySelectorAll('text')].map((t) => ({ text: t.textContent.trim(), size: parseFloat(getComputedStyle(t).fontSize), box: (() => { const b = t.getBoundingClientRect(); return { x: b.x, right: b.right, y: b.y, bottom: b.bottom } })() })) : []
  const overlaps = []
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i].box, b = texts[j].box
    if (a.x < b.right - 0.5 && b.x < a.right - 0.5 && a.y < b.bottom - 0.5 && b.y < a.bottom - 0.5) overlaps.push(`${texts[i].text} / ${texts[j].text}`)
  }
  const badges = [...document.querySelectorAll('.ach-item')].map((li) => {
    const b = li.getBoundingClientRect()
    const clipped = [...li.querySelectorAll('p, span:not(.sr-only)')].some((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible')
    const share = li.querySelector('button')
    return { unlocked: li.dataset.unlocked === '1', name: li.querySelector('p')?.textContent?.trim(), h: Math.round(b.height), clipped, hasBar: !!li.querySelector('[role=progressbar]'), shareH: share ? Math.round(share.getBoundingClientRect().height) : null, overflowY: li.scrollHeight > li.clientHeight + 1 }
  })
  const nested = [...document.querySelectorAll('main *')]
    .filter((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1)
    .map((e) => (typeof e.className === 'string' ? e.className.split(/\s+/)[0] : e.tagName))
  const ellipsis = [...document.querySelectorAll('.page-container *')].filter((e) => getComputedStyle(e).textOverflow === 'ellipsis' && e.clientWidth > 4 && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.trim().slice(0, 30))
  return {
    contentW: container ? Math.round(container.clientWidth) : null,
    rows,
    chart: chartSvg ? { w: Math.round(chartSvg.getBoundingClientRect().width), h: Math.round(chartSvg.getBoundingClientRect().height), texts, overlaps, small: texts.filter((t) => t.size < 12).map((t) => t.text) } : null,
    badges,
    nested,
    ellipsis,
    overflowX: document.documentElement.scrollWidth > innerWidth + 1,
  }
}

const connect = async (page) => {
  await page.getByRole('button', { name: /Kết nối ví|Connect Wallet/i }).first().click()
  await page.getByText('Browser Wallet').click()
  await page.waitForSelector('.progress-shell', { timeout: 30000 })
}

const near = (a, b, tol = 1.5) => Math.abs(a - b) <= tol
const browser = await chromium.launch()
const results = []
const failures = []

for (const [w, h] of SIZES) {
  for (const theme of THEMES) {
    const name = `${w}x${h}-${theme}`
    const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })
    await context.addInitScript(provider, { account: ACCOUNT })
    await context.addInitScript(({ theme, lang }) => {
      localStorage.setItem('lucky365-theme', theme)
      localStorage.setItem('lucky365-lang', lang)
      localStorage.setItem('lucky365-tour-seen', '1')
      localStorage.setItem('lucky365-mascot-prefs', JSON.stringify({ enabled: false, tone: 'fun', frequency: 'normal' }))
    }, { theme, lang: LANG })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(`pageerror: ${String(e).slice(0, 140)}`))
    page.on('console', (m) => {
      // A rate-limited public RPC answers with an error now and then; that is the network, not the page.
      if (m.type() === 'error' && !/rate limit|Failed to load resource|429|net::ERR/i.test(m.text())) errors.push(`console: ${m.text().slice(0, 140)}`)
    })
    await page.goto(BASE, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('nav[aria-label]', { timeout: 30000 }).catch(() => {})
    await connect(page)
    await page.waitForSelector('.ach-item', { timeout: 20000 })
    await page.waitForSelector('.page-grid-fit:nth-of-type(2) figure svg', { timeout: 20000 }).catch(() => {})
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(1800)

    const issues = []
    const f = await page.evaluate(facts)
    const sideBySide = f.rows.every((r) => r.right.x > r.left.right)
    const stacked = f.rows.every((r) => near(r.right.x, r.left.x))
    if (f.rows.length !== 3) issues.push(`expected 3 rows, found ${f.rows.length}`)
    if (f.contentW >= CONTENT_MIN && !sideBySide) issues.push('the content is wide enough but a row is not two columns')
    if (f.contentW < CONTENT_MIN && !stacked) issues.push('the content is narrow but a row is still two columns')
    if (sideBySide) {
      const [a, b, c] = f.rows
      const same = (get) => near(get(a), get(b)) && near(get(b), get(c))
      if (!same((r) => r.left.x)) issues.push(`left edges differ: ${f.rows.map((r) => r.left.x).join(', ')}`)
      if (!same((r) => r.left.w)) issues.push(`left column widths differ: ${f.rows.map((r) => r.left.w).join(', ')}`)
      if (!same((r) => r.right.x)) issues.push(`right column starts differ: ${f.rows.map((r) => r.right.x).join(', ')}`)
      if (!same((r) => r.right.right)) issues.push(`right edges differ: ${f.rows.map((r) => r.right.right).join(', ')}`)
      for (const [i, r] of f.rows.entries()) if (!near(r.left.h, r.right.h)) issues.push(`row ${i + 1}: the two cards have different heights (${r.left.h} and ${r.right.h})`)
    }
    const gap1 = Math.min(f.rows[1].left.y, f.rows[1].right.y) - Math.max(f.rows[0].left.bottom, f.rows[0].right.bottom)
    const gap2 = Math.min(f.rows[2].left.y, f.rows[2].right.y) - Math.max(f.rows[1].left.bottom, f.rows[1].right.bottom)
    if (!near(gap1, gap2) || gap1 < 12 || gap1 > 28) issues.push(`the gaps between rows differ: ${gap1}px and ${gap2}px`)
    if (f.overflowX) issues.push('sideways scroll')
    if (f.nested.filter((c) => c !== 'history-scroll' && c !== 'side-groups').length) issues.push(`nested scroll areas: ${f.nested.join(', ')}`)
    if (f.ellipsis.length) issues.push(`text cut off with an ellipsis: ${f.ellipsis.join(' | ')}`)

    // chart
    if (!f.chart) issues.push('the chart is missing')
    else {
      if (f.chart.overlaps.length) issues.push(`chart labels overlap: ${f.chart.overlaps.join(', ')}`)
      if (f.chart.small.length) issues.push(`chart text under 12px: ${f.chart.small.join(', ')}`)
      if (f.chart.texts.length < 5) issues.push(`the chart shows only ${f.chart.texts.length} labels`)
    }
    // badges
    if (f.badges.length !== 8) issues.push(`expected 8 badges, found ${f.badges.length}`)
    for (const b of f.badges) {
      if (b.clipped || b.overflowY) issues.push(`badge "${b.name}" is cut off`)
      if (!b.unlocked && !b.hasBar) issues.push(`locked badge "${b.name}" shows no progress`)
      if (b.unlocked && (b.shareH ?? 0) < 44) issues.push(`earned badge "${b.name}" has no 44px share button`)
    }

    // chart interaction: hover reads a day, the arrow keys move it, leaving clears it
    const svg = page.locator('.page-grid-fit').nth(1).locator('figure svg')
    const readout = page.locator('.page-grid-fit').nth(1).locator('figure [aria-live=polite] .text-xs').first()
    const before = (await readout.innerText()).trim()
    await svg.scrollIntoViewIfNeeded()
    const box = await svg.boundingBox()
    let hoverText = before
    if (box) {
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5)
      await page.waitForTimeout(200)
      hoverText = (await readout.innerText()).trim()
      if (hoverText === before || /–/.test(hoverText)) issues.push(`hovering the chart does not read a day (shows "${hoverText}")`)
      await page.mouse.move(box.x - 20, box.y - 20)
      await page.waitForTimeout(200)
      if ((await readout.innerText()).trim() !== before) issues.push('leaving the chart does not clear the day')
    }
    await svg.focus()
    await page.keyboard.press('ArrowLeft')
    await page.waitForTimeout(150)
    const keyText = (await readout.innerText()).trim()
    if (/–/.test(keyText)) issues.push('the arrow key does not read a day on the chart')
    await page.keyboard.press('Escape')

    if (errors.length) issues.push(...errors)

    await page.locator('.page-grid-fit').nth(1).screenshot({ path: `${OUT}/${name}-row2.png` })
    if (FULL.has(name)) {
      await page.locator('main').screenshot({ path: `${OUT}/${name}-page.png` })
      for (const [i, label] of [[0, 'row1'], [2, 'row3']]) await page.locator('.page-grid-fit').nth(i).screenshot({ path: `${OUT}/${name}-${label}.png` })
    }
    console.log(`${name} content=${f.contentW} rows=${f.rows.map((r) => `${r.left.w}|${r.right.w}`).join(' ')} gaps=${gap1}/${gap2} chart=${f.chart ? `${f.chart.w}x${f.chart.h}` : '-'} badges=${f.badges.filter((b) => b.unlocked).length}/${f.badges.length} ${issues.length ? 'PROBLEMS: ' + issues.join('; ') : 'ok'}`)
    if (issues.length) failures.push(`${name}: ${issues.join('; ')}`)
    results.push({ name, facts: f, hover: { before, hoverText, keyText }, issues })
    await context.close()
  }
}
await browser.close()
writeFileSync(`${OUT}/results.json`, JSON.stringify({ results, failures }, null, 2))
if (failures.length) {
  console.log(`FAILED ${failures.length}:`)
  for (const m of failures) console.log(m)
  if (process.env.CHECK) process.exit(1)
} else console.log('ALL CHECKS PASSED')
