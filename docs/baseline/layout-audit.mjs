// Layout audit for the 365 Lucky home page. It opens the built app in a real headless browser at several
// screen sizes, in dark and light mode, with a stand-in wallet (read-only: it only answers account and chain
// questions; reads go to the public Arc Testnet RPC and nothing is ever signed or sent).
//
// Needs: playwright-core, a Chromium headless shell, and the app served (for example `bunx vite preview --port 4173`).
//   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core CHROME=/path/to/chrome-headless-shell \
//   BASE_URL=http://localhost:4173 OUT=docs/baseline bun docs/baseline/layout-audit.mjs
import { mkdirSync, writeFileSync } from 'node:fs'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const OUT = process.env.OUT ?? 'docs/baseline'
const TAG = process.env.TAG ? `${process.env.TAG}-` : ''
const ACCOUNT = process.env.ACCOUNT ?? '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const SIZES = [
  [390, 844],
  [768, 1024],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
]
const THEMES = (process.env.THEMES ?? 'dark,light').split(',')
const ONLY = process.env.ONLY ? process.env.ONLY.split(',').map(Number) : null
mkdirSync(OUT, { recursive: true })

// A minimal EIP-1193 provider: accounts and chain locally, everything else forwarded to the public RPC (read-only).
const provider = ({ account, chain }) => {
  const rpc = 'https://rpc.testnet.arc.io'
  window.ethereum = {
    isMetaMask: true,
    request: async ({ method, params }) => {
      if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [account]
      if (method === 'eth_chainId') return chain
      if (method === 'net_version') return '5042002'
      if (method === 'wallet_switchEthereumChain') return null
      if (method === 'wallet_getPermissions' || method === 'wallet_requestPermissions') return [{ parentCapability: 'eth_accounts' }]
      if (method === 'eth_sendTransaction' || method.startsWith('personal_sign') || method.startsWith('eth_sign')) throw new Error('The audit wallet never signs.')
      const res = await fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params ?? [] }) })
      const json = await res.json()
      if (json.error) throw Object.assign(new Error(json.error.message), { code: json.error.code })
      return json.result
    },
    on() {},
    removeListener() {},
  }
}

// What the page looks like in numbers: widths of the main areas, whether the main action is on screen, and the small things.
const measure = () => {
  const rect = (el) => {
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: Math.round(r.x), y: Math.round(r.y + window.scrollY), w: Math.round(r.width), h: Math.round(r.height) }
  }
  const vw = window.innerWidth
  const vh = window.innerHeight
  const main = document.querySelector('main')
  const nav = document.querySelector('nav') ?? document.querySelector('aside')
  const draw = document.getElementById('draw-card')
  const primary = draw?.querySelector('.btn-primary')
  const pr = primary ? primary.getBoundingClientRect() : null
  const cards = [...document.querySelectorAll('main section.card, main section.card-hero')]
  const topRow = cards.length ? Math.min(...cards.map((c) => Math.round(c.getBoundingClientRect().top + window.scrollY))) : 0
  const firstRow = cards.filter((c) => Math.abs(Math.round(c.getBoundingClientRect().top + window.scrollY) - topRow) < 40)

  const small = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  let node
  let smallCount = 0
  let decorative = 0
  while ((node = walker.nextNode())) {
    const text = node.textContent?.trim()
    if (!text || !node.parentElement) continue
    const style = getComputedStyle(node.parentElement)
    if (style.display === 'none' || style.visibility === 'hidden') continue
    const size = parseFloat(style.fontSize)
    if (size < 12) {
      // The "$" bills in the banner are decoration that falls and fades; they are counted apart.
      if (text === '$') decorative++
      else {
        smallCount++
        if (small.length < 10) small.push(`${size}px "${text.slice(0, 24)}"`)
      }
    }
  }
  const tiny = []
  let tinyCount = 0
  for (const el of document.querySelectorAll('button, a[href], input, select, [role="tab"]')) {
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) continue
    if (r.width < 44 || r.height < 44) {
      tinyCount++
      if (tiny.length < 12) tiny.push(`${Math.round(r.width)}x${Math.round(r.height)} ${(el.getAttribute('aria-label') ?? el.textContent ?? el.getAttribute('placeholder') ?? '').trim().slice(0, 22)}`)
    }
  }
  const wide = []
  for (const el of document.querySelectorAll('main *')) {
    const r = el.getBoundingClientRect()
    if (r.right > vw + 1 && wide.length < 6) wide.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} right=${Math.round(r.right)}`)
  }
  const board = document.querySelector('[id^="board-cell-"]')
  const container = main?.firstElementChild
  const cr = container?.getBoundingClientRect()
  const mr = main?.getBoundingClientRect()
  const menuButton = document.querySelector('button[aria-controls="app-drawer"]')
  return {
    shell: {
      sidebarWidth: nav && vw >= 1024 ? Math.round(nav.getBoundingClientRect().width) : null,
      containerLeftGap: cr && mr ? Math.round(cr.left - mr.left) : null,
      containerRightGap: cr && mr ? Math.round(mr.right - cr.right) : null,
      menuButton: Boolean(menuButton),
    },
    viewport: { w: vw, h: vh },
    docHeight: document.documentElement.scrollHeight,
    horizontalOverflow: document.documentElement.scrollWidth > vw + 1,
    scrollWidth: document.documentElement.scrollWidth,
    sidebar: rect(nav),
    main: rect(main),
    contentContainer: rect(main?.firstElementChild),
    drawCard: rect(draw),
    primaryButton: pr ? { ...rect(primary), fullyVisibleAboveFold: pr.top >= 0 && pr.bottom <= vh } : null,
    cardsInFirstRow: firstRow.length,
    firstRowWidths: firstRow.map((c) => Math.round(c.getBoundingClientRect().width)),
    boardCell: board ? rect(board) : null,
    textUnder12px: { count: smallCount, samples: small, decorativeDollarSigns: decorative },
    targetsUnder44px: { count: tinyCount, samples: tiny },
    overflowingElements: wide,
  }
}

const exe = process.env.CHROME
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] })
const results = []
for (const [w, h] of SIZES) {
  if (ONLY && !ONLY.includes(w)) continue
  for (const theme of THEMES) {
    const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: 'vi-VN' })
    await context.addInitScript(provider, { account: ACCOUNT, chain: process.env.CHAIN ?? '0x4cef52' })
    await context.addInitScript(({ theme, collapsed }) => {
      localStorage.setItem('lucky365-lang', 'vi')
      localStorage.setItem('lucky365-theme', theme)
      localStorage.setItem('lucky365-tour-seen', '1')
      if (collapsed) localStorage.setItem('lucky365-sidebar-collapsed', '1')
      localStorage.setItem('lucky365-mascot-prefs', JSON.stringify({ enabled: false, tone: 'fun', frequency: 'rare' }))
      localStorage.setItem('wagmi.recentConnectorId', '"injected"')
    }, { theme, collapsed: Boolean(process.env.COLLAPSED) })
    const page = await context.newPage()
    const problems = []
    page.on('pageerror', (e) => problems.push(`pageerror ${e.message.slice(0, 200)}`))
    page.on('console', (m) => m.type() === 'error' && problems.push(`console ${m.text().slice(0, 200)}`))
    await page.goto(BASE, { waitUntil: 'networkidle', timeout: 90000 }).catch((e) => problems.push(`goto ${e.message.slice(0, 120)}`))
    await page.waitForSelector('#draw-card', { timeout: 30000 }).catch(() => problems.push('no #draw-card'))
    // Connect the stand-in wallet through the app's own "Connect Wallet" dialog, like a person would.
    if (!process.env.NOCONNECT) {
      await page.getByRole('button', { name: /Connect Wallet/i }).first().click({ timeout: 15000 }).catch(() => problems.push('no connect button'))
      await page.getByText('Browser Wallet').click({ timeout: 15000 }).catch(() => problems.push('no browser wallet option'))
      await page.waitForTimeout(1500)
    }
    await page.waitForTimeout(6000)
    await page.evaluate(() => document.fonts.ready)
    const bodyText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 160))
    if (process.env.VERBOSE) console.log('TEXT', bodyText)
    const name = `${TAG}${w}-${theme}`
    await page.screenshot({ path: `${OUT}/${name}-fold.png` })
    await page.screenshot({ path: `${OUT}/${name}-full.png`, fullPage: true })
    const metrics = await page.evaluate(measure)
    // Under 1024px the menu is a drawer: open it, look at it, and check it shows the pages.
    if (w < 1024) {
      const button = page.locator('button[aria-controls="app-drawer"]')
      if (await button.count()) {
        await page.evaluate(() => window.scrollTo(0, 0))
        await button.click()
        await page.waitForTimeout(600)
        const drawer = await page.evaluate(() => {
          const d = document.getElementById('app-drawer')
          const r = d?.getBoundingClientRect()
          return { open: Boolean(d), width: r ? Math.round(r.width) : 0, links: d ? d.querySelectorAll('button').length : 0 }
        })
        metrics.shell.drawer = drawer
        await page.screenshot({ path: `${OUT}/${name}-drawer.png` })
      }
    }
    results.push({ size: `${w}x${h}`, theme, problems, ...metrics })
    console.log('done', name, 'overflow=' + metrics.horizontalOverflow, 'docH=' + metrics.docHeight, 'problems=' + problems.length)
    await context.close()
  }
}
await browser.close()
writeFileSync(`${OUT}/${TAG}metrics.json`, JSON.stringify(results, null, 2))
console.log('AUDIT_DONE')

// With CHECK=1 the script fails when a hard rule is broken: no sideways scrolling, no page errors, and the main
// action visible without scrolling on a laptop screen. Used from phase D1 on; the baseline is expected to fail at 768px.
if (process.env.CHECK) {
  const collapsed = Boolean(process.env.COLLAPSED)
  const shellProblems = (r) => {
    const w = r.viewport.w
    const out = []
    if (w >= 1024) {
      if (r.shell.sidebarWidth !== (collapsed ? 72 : 248)) out.push(`sidebar is ${r.shell.sidebarWidth}px, expected ${collapsed ? 72 : 248}`)
      if (r.contentContainer.w > 1480) out.push(`content is ${r.contentContainer.w}px wide, over 1480`)
      if (Math.abs(r.shell.containerLeftGap - r.shell.containerRightGap) > 2) out.push(`content is not centred (${r.shell.containerLeftGap} / ${r.shell.containerRightGap})`)
    } else {
      if (r.shell.sidebarWidth !== null) out.push('a fixed sidebar is showing under 1024px')
      if (!r.shell.menuButton) out.push('no menu button under 1024px')
      if (!r.shell.drawer?.open || r.shell.drawer.links < 5) out.push('the drawer did not open with the pages in it')
    }
    if (r.overflowingElements.length > 0) out.push(`elements past the right edge: ${r.overflowingElements.slice(0, 2).join(' ; ')}`)
    return out
  }
  const bad = results.filter((r) => r.horizontalOverflow || r.problems.length > 0 || (r.primaryButton && !r.primaryButton.fullyVisibleAboveFold) || shellProblems(r).length > 0)
  for (const r of bad) console.log('FAIL', r.size, r.theme, r.horizontalOverflow ? 'sideways scroll' : '', r.problems.join('; '), r.primaryButton && !r.primaryButton.fullyVisibleAboveFold ? 'main action below the fold' : '', shellProblems(r).join('; '))
  process.exit(bad.length > 0 ? 1 : 0)
}
