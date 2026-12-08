// Checks the D1/D2 layout refinement in a real browser (read-only: the stand-in wallet never signs):
//   - the two cards at the top sit side by side (7:5) once the content area is wide enough, one column below
//   - the sidebar folds by itself on narrower windows, stays out of your way when you chose, never needs a scrollbar from 600px tall
//   - nothing scrolls sideways, nothing is cut off, the buttons still work
//   - a window dragged across the edges changes the layout only where it should (no flicker)
// Usage: BASE_URL=http://localhost:4173 node docs/d2/refine-check.mjs   (CHECK=1 makes it exit 1 on any failed rule)
import { mkdirSync, writeFileSync } from 'node:fs'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const OUT = process.env.OUT ?? 'docs/d2/refine'
const ACCOUNT = process.env.ACCOUNT ?? '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const SIZES = process.env.SIZES === 'none' ? [] : (process.env.SIZES ?? '1093x620,1229x650,1280x720,1366x650,1920x950,1920x1080').split(',').map((s) => s.split('x').map(Number))
const THEMES = (process.env.THEMES ?? 'dark,light').split(',')
const MODES = (process.env.MODES ?? 'auto,expanded,collapsed').split(',')
const SHOTS = process.env.SHOTS !== '0'
const CONTENT_MIN = 944 // the content width where the two cards go side by side (CSS: @container page (min-width: 944px))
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

const measure = () => {
  const r = (el) => {
    const b = el.getBoundingClientRect()
    return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), bottom: Math.round(b.bottom), right: Math.round(b.right) }
  }
  const nav = document.querySelector('nav[aria-label]')
  const scroller = nav?.querySelector('.side-groups')
  const draw = document.getElementById('draw-card')
  const progress = document.querySelector('.progress-shell')
  const grid = document.querySelector('.page-grid-fit')
  const container = document.querySelector('.page-container')
  const items = nav ? [...nav.querySelectorAll('a, button')].map((el) => ({ label: el.getAttribute('aria-label') || el.textContent.trim().slice(0, 24), ...r(el) })) : []
  const sr = scroller ? r(scroller) : null
  const scrolls = scroller ? scroller.scrollHeight > scroller.clientHeight + 1 : false
  const innerItems = scroller ? [...scroller.querySelectorAll('a, button')].map((el) => ({ label: el.getAttribute('aria-label') || el.textContent.trim().slice(0, 24), ...r(el) })) : []
  const cut = scrolls ? [] : innerItems.filter((i) => sr && (i.bottom > sr.bottom + 1 || i.y < sr.y - 1)).map((i) => i.label)
  const outsideViewport = items.filter((i) => i.bottom > innerHeight + 0.5 || i.y < -0.5 || i.right > innerWidth + 0.5).map((i) => i.label)
  const handle = nav?.querySelector('.side-handle')
  const settings = [...(nav?.querySelectorAll('.side-foot button') ?? [])][0]
  // Text the two cards cut off with "..." (it would not fit the width it was given).
  const truncated = [...document.querySelectorAll('#draw-card *, .progress-shell *')]
    .filter((el) => getComputedStyle(el).textOverflow === 'ellipsis' && el.clientWidth > 4 && el.scrollWidth > el.clientWidth + 1)
    .map((el) => el.textContent.trim().slice(0, 30))
  const overflowers = [...document.querySelectorAll('body *')]
    .filter((el) => el.getBoundingClientRect().right > innerWidth + 1 && getComputedStyle(el).position !== 'fixed')
    .slice(0, 5)
    .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`)
  return {
    innerWidth,
    innerHeight,
    overflowX: document.documentElement.scrollWidth > innerWidth + 1,
    truncated,
    overflowers,
    sidebarW: nav ? Math.round(nav.getBoundingClientRect().width) : null,
    sidebar: { scrolls, scrollOverflow: scroller ? scroller.scrollHeight - scroller.clientHeight : 0, cut, outsideViewport, itemCount: items.length },
    handle: handle ? r(handle) : null,
    settings: settings ? r(settings) : null,
    contentW: container ? Math.round(container.clientWidth) : null,
    gridCols: grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : null,
    draw: draw ? r(draw) : null,
    progress: progress ? r(progress) : null,
  }
}

const connect = async (page) => {
  await page.getByRole('button', { name: /Connect Wallet|Kết nối ví/i }).first().click()
  await page.getByText('Browser Wallet').click()
  await page.waitForSelector('.progress-shell', { timeout: 30000 })
  await page.waitForTimeout(1500)
}

const problems = (size, mode, m) => {
  const out = []
  const [w, h] = size
  if (m.overflowX) out.push(`horizontal overflow (${m.overflowers.join(', ')})`)
  if (m.truncated.length) out.push(`text cut off with an ellipsis in the cards: ${m.truncated.join(' | ')}`)
  const expectW = mode === 'collapsed' ? 72 : mode === 'expanded' ? 248 : w < 1280 ? 72 : 248
  if (m.sidebarW !== expectW) out.push(`sidebar ${m.sidebarW}px, expected ${expectW}`)
  if (m.sidebar.scrolls && h >= 600) out.push(`sidebar list scrolls by ${m.sidebar.scrollOverflow}px at height ${h}`)
  if (m.sidebar.cut.length) out.push(`nav items cut: ${m.sidebar.cut.join(', ')}`)
  if (m.sidebar.outsideViewport.length) out.push(`nav items outside the window: ${m.sidebar.outsideViewport.join(', ')}`)
  if (!m.handle || m.handle.right > w || m.handle.y < 0) out.push('fold button not fully reachable')
  const wantTwo = m.contentW >= CONTENT_MIN
  const two = m.draw && m.progress && m.draw.y === m.progress.y
  if (wantTwo !== two) out.push(`cards ${two ? 'side by side' : 'stacked'} but the content is ${m.contentW}px (limit ${CONTENT_MIN})`)
  if (two) {
    const gap = 20
    const col = (m.contentW - 11 * gap) / 12
    const exp7 = 7 * col + 6 * gap
    if (Math.abs(m.draw.w - exp7) > 2) out.push(`left card ${m.draw.w}px, expected about ${Math.round(exp7)} (7 of 12)`)
    if (Math.abs(m.draw.h - m.progress.h) > 1) out.push(`cards differ in height (${m.draw.h} vs ${m.progress.h})`)
  }
  return out
}

const browser = await chromium.launch({ headless: true })
const results = []
const failures = []

for (const [w, h] of SIZES) {
  for (const theme of THEMES) {
    for (const mode of MODES) {
      const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })
      await context.addInitScript(provider, { account: ACCOUNT })
      await context.addInitScript(({ theme, mode }) => {
        localStorage.setItem('lucky365-theme', theme)
        localStorage.setItem('lucky365-lang', 'vi')
        localStorage.setItem('lucky365-tour-seen', '1')
        localStorage.setItem('lucky365-mascot-prefs', JSON.stringify({ enabled: false, tone: 'fun', frequency: 'normal' }))
        if (mode === 'expanded') localStorage.setItem('lucky365-sidebar-collapsed', '0')
        if (mode === 'collapsed') localStorage.setItem('lucky365-sidebar-collapsed', '1')
      }, { theme, mode })
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))
      await page.goto(BASE, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('nav[aria-label]', { timeout: 30000 })
      await connect(page)
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(300)
      const m = await page.evaluate(measure)
      const name = `${w}x${h}-${theme}-${mode}`
      if (SHOTS) await page.screenshot({ path: `${OUT}/${name}.png` })

      // The buttons still work: fold or open the sidebar, then go to Settings and back.
      const before = m.sidebarW
      await page.locator('nav .side-handle').click()
      await page.waitForTimeout(400)
      const after = await page.evaluate(() => Math.round(document.querySelector('nav[aria-label]').getBoundingClientRect().width))
      await page.locator('nav .side-handle').click()
      await page.waitForTimeout(400)
      const back = await page.evaluate(() => Math.round(document.querySelector('nav[aria-label]').getBoundingClientRect().width))
      await page.locator('nav .side-foot button').first().click()
      await page.waitForTimeout(500)
      const onSettings = (await page.locator('#draw-card').count()) === 0
      await page.locator('nav .side-groups button').first().click()
      await page.waitForSelector('#draw-card', { timeout: 10000 })
      const actions = { toggled: after !== before, restored: back === before, settingsOpens: onSettings, backHome: true }

      const issues = problems([w, h], mode, m)
      if (!actions.toggled) issues.push('fold button did nothing')
      if (!actions.restored) issues.push('fold button did not restore')
      if (!actions.settingsOpens) issues.push('Settings did not open')
      if (errors.length) issues.push(`page errors: ${errors.join(' | ')}`)
      results.push({ name, ...m, actions, issues })
      if (issues.length) failures.push(`${name}: ${issues.join('; ')}`)
      console.log(`${name} sidebar=${m.sidebarW} content=${m.contentW} cols=${m.gridCols} draw=${m.draw?.w}x${m.draw?.h} progress=${m.progress?.w}x${m.progress?.h} scroll=${m.sidebar.scrolls} ${issues.length ? 'PROBLEMS: ' + issues.join('; ') : 'ok'}`)
      await context.close()
    }
  }
}

// Dragging the window wider and narrower: the sidebar and the columns change only where they should.
const sweep = []
if (process.env.SWEEP !== '0') {
  const context = await browser.newContext({ viewport: { width: 1500, height: 800 }, deviceScaleFactor: 1 })
  await context.addInitScript(provider, { account: ACCOUNT })
  await context.addInitScript(() => {
    localStorage.setItem('lucky365-theme', 'dark')
    localStorage.setItem('lucky365-lang', 'vi')
    localStorage.setItem('lucky365-tour-seen', '1')
    localStorage.setItem('lucky365-mascot-prefs', JSON.stringify({ enabled: false, tone: 'fun', frequency: 'normal' }))
  })
  const page = await context.newPage()
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('nav[aria-label]', { timeout: 30000 })
  await connect(page)
  const widths = []
  for (let x = 1500; x >= 1000; x -= 20) widths.push(x)
  for (let x = 1000; x <= 1500; x += 20) widths.push(x)
  // A few tiny steps around the edges, in both directions.
  for (const x of [1296, 1290, 1284, 1280, 1279, 1284, 1290, 1296, 1300, 1296, 1290, 1285, 1281, 1279]) widths.push(x)
  for (const x of widths) {
    await page.setViewportSize({ width: x, height: 800 })
    await page.waitForTimeout(260)
    const m = await page.evaluate(measure)
    sweep.push({ width: x, sidebarW: m.sidebarW, contentW: m.contentW, cols: m.gridCols, two: Boolean(m.draw && m.progress && m.draw.y === m.progress.y), overflowX: m.overflowX })
  }
  await context.close()
  // Below 1024px there is no sidebar at all (a drawer menu instead), so only the widths that have one are compared.
  const withSidebar = sweep.filter((s) => s.sidebarW !== null)
  const changes = withSidebar.reduce((n, s, i) => (i > 0 && s.sidebarW !== withSidebar[i - 1].sidebarW ? n + 1 : n), 0)
  const bad = sweep.filter((s) => s.overflowX || (s.sidebarW !== null && s.two !== (s.contentW >= CONTENT_MIN)))
  console.log(`sweep: ${sweep.length} widths, the sidebar changed ${changes} times, ${bad.length} widths with a wrong layout or sideways scroll`)
  // Down 1500 to 1000 and back up: 2 changes. Then the edge steps 1296 .. 1279: down (1279), up (1296), down (1279): 3 more.
  if (changes !== 5) failures.push(`sweep: the sidebar changed ${changes} times, expected 5 (flicker or a missed change)`)
  if (bad.length) failures.push(`sweep: wrong layout at ${bad.map((s) => s.width).join(', ')}`)
}

writeFileSync(`${OUT}/refine-results.json`, JSON.stringify({ results, sweep, failures }, null, 2))
await browser.close()
console.log(failures.length ? `FAILED ${failures.length}:\n${failures.join('\n')}` : 'ALL CHECKS PASSED')
if (process.env.CHECK && failures.length) process.exit(1)
