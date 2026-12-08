// Looks at the home page layout of a running app in a real browser and prints how the first row is built:
// the DOM chain from <main> to the two cards, the computed grid, every size and position, and the sidebar's scrolling.
// Read-only (the stand-in wallet never signs). Same environment variables as docs/baseline/layout-audit.mjs, plus SIZES="1366x768,1920x1080".
import { mkdirSync, writeFileSync } from 'node:fs'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const OUT = process.env.OUT ?? 'docs/d2/inspect'
const ACCOUNT = process.env.ACCOUNT ?? '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const SIZES = (process.env.SIZES ?? '1366x768,1920x1080').split(',').map((s) => s.split('x').map(Number))
const THEME = process.env.THEME ?? 'dark'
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

const inspect = () => {
  const r = (el) => {
    const b = el.getBoundingClientRect()
    return { x: Math.round(b.x), y: Math.round(b.y + window.scrollY), w: Math.round(b.width), h: Math.round(b.height) }
  }
  const cls = (el) => (typeof el.className === 'string' ? el.className.split(/\s+/).filter(Boolean).slice(0, 6).join('.') : '')
  const tag = (el) => `${el.tagName.toLowerCase()}${cls(el) ? '.' + cls(el) : ''}${el.id ? '#' + el.id : ''}`
  const cs = (el) => getComputedStyle(el)

  const draw = document.getElementById('draw-card')
  // The progress card is the section that has the ring (role=progressbar inside .progress-shell).
  const progress = document.querySelector('.progress-shell')
  const chain = (el) => {
    const out = []
    for (let n = el; n && n.tagName !== 'BODY'; n = n.parentElement) {
      const s = cs(n)
      out.unshift({
        node: tag(n),
        display: s.display,
        gridCols: s.display === 'grid' ? s.gridTemplateColumns : undefined,
        gridColumn: s.gridColumnStart !== 'auto' || s.gridColumnEnd !== 'auto' ? `${s.gridColumnStart} / ${s.gridColumnEnd}` : undefined,
        alignItems: s.display === 'grid' || s.display === 'flex' ? s.alignItems : undefined,
        rect: r(n),
        maxWidth: s.maxWidth !== 'none' ? s.maxWidth : undefined,
      })
      if (n.tagName === 'MAIN') break
    }
    return out
  }
  const grid = draw?.closest('.page-grid')
  const nav = document.querySelector('nav')
  let sidebar = null
  if (nav) {
    const scroller = [...nav.querySelectorAll('div')].find((d) => cs(d).overflowY === 'auto')
    const bottom = nav.lastElementChild
    sidebar = {
      rect: r(nav),
      position: cs(nav).position,
      top: cs(nav).top,
      height: cs(nav).height,
      innerScroller: scroller ? { rect: r(scroller), scrollHeight: scroller.scrollHeight, clientHeight: scroller.clientHeight, scrolls: scroller.scrollHeight > scroller.clientHeight + 1, scrollbarWidth: scroller.offsetWidth - scroller.clientWidth } : null,
      bottomBlock: bottom ? { rect: r(bottom), buttons: [...bottom.querySelectorAll('button')].map((b) => ({ label: (b.getAttribute('aria-label') ?? b.textContent ?? '').trim().slice(0, 24), ...r(b) })) } : null,
      navContentHeight: nav.scrollHeight,
      navClientHeight: nav.clientHeight,
    }
  }
  return {
    viewport: { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio },
    mediaMin1280: window.matchMedia('(min-width: 1280px)').matches,
    mediaMin1024: window.matchMedia('(min-width: 1024px)').matches,
    pageGrid: grid ? { rect: r(grid), cols: cs(grid).gridTemplateColumns, colCount: cs(grid).gridTemplateColumns.split(' ').length, gap: cs(grid).columnGap, alignItems: cs(grid).alignItems } : null,
    drawCard: draw ? r(draw) : null,
    progressCard: progress ? r(progress) : null,
    sideBySide: draw && progress ? Math.abs(r(draw).y - r(progress.closest('.page-grid > div') ?? progress).y) < 8 : null,
    drawChain: draw ? chain(draw) : null,
    progressChain: progress ? chain(progress) : null,
    sidebar,
    docHeight: document.documentElement.scrollHeight,
  }
}

const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
const all = []
for (const [w, h] of SIZES) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: 'vi-VN' })
  await context.addInitScript(provider, { account: ACCOUNT })
  await context.addInitScript(({ theme }) => {
    localStorage.setItem('lucky365-lang', 'vi')
    localStorage.setItem('lucky365-theme', theme)
    localStorage.setItem('lucky365-tour-seen', '1')
    localStorage.setItem('lucky365-mascot-prefs', JSON.stringify({ enabled: false, tone: 'fun', frequency: 'rare' }))
  }, { theme: THEME })
  const page = await context.newPage()
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 90000 })
  await page.waitForSelector('#draw-card', { timeout: 30000 })
  await page.getByRole('button', { name: /Connect Wallet/i }).first().click({ timeout: 15000 }).catch(() => {})
  await page.getByText('Browser Wallet').click({ timeout: 15000 }).catch(() => {})
  await page.waitForSelector('.progress-shell', { timeout: 25000 }).catch(() => {})
  await page.waitForTimeout(4000)
  await page.evaluate(() => document.fonts.ready)
  const data = await page.evaluate(inspect)
  const name = `${w}x${h}`
  await page.screenshot({ path: `${OUT}/${name}-fold.png` })
  // The whole content area (everything inside <main>), top to bottom, so both cards are in the picture.
  const first = await page.locator('main .page-grid').first()
  if (await first.count()) {
    const box = await first.boundingBox()
    if (box) await page.screenshot({ path: `${OUT}/${name}-first-row.png`, fullPage: true, clip: { x: Math.max(0, box.x - 16), y: box.y - 16, width: Math.min(w, box.width + 32), height: box.height + 32 } })
  }
  await page.locator('main').screenshot({ path: `${OUT}/${name}-main.png` })
  all.push({ size: name, ...data })
  console.log(name, 'min1280=' + data.mediaMin1280, 'gridCols=' + (data.pageGrid?.colCount ?? '-'), 'draw=' + JSON.stringify(data.drawCard), 'progress=' + JSON.stringify(data.progressCard), 'sideBySide=' + data.sideBySide, 'sidebarScrolls=' + data.sidebar?.innerScroller?.scrolls)
  await context.close()
}
await browser.close()
writeFileSync(`${OUT}/${process.env.TAG ? process.env.TAG + '-' : ''}inspect.json`, JSON.stringify(all, null, 2))
console.log('INSPECT_DONE')
