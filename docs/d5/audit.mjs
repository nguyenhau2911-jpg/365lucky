// Audits the look of the whole Savings page in a real browser (read-only: the stand-in wallet never signs):
// small text, card titles, corners, shadows, spacing, touch targets, colour contrast, keyboard focus, the platform label, headings.
// Usage: BASE_URL=http://localhost:4173 bun docs/d5/audit.mjs   (SIZES, THEMES, LANGS narrow it down; OUT sets the folder)
import { mkdirSync, writeFileSync } from 'node:fs'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const OUT = process.env.OUT ?? 'docs/d5/audit'
const ACCOUNT = process.env.ACCOUNT ?? '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const SIZES = (process.env.SIZES ?? '1366x768,1920x1080,1093x620').split(',').map((s) => s.split('x').map(Number))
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

const audit = () => {
  const visible = (el) => {
    const b = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('.sr-only')
  }
  const sel = (el) => `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className ? '.' + el.className.split(/\s+/).filter(Boolean).slice(0, 3).join('.') : ''}`
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/)
    if (!m) return null
    const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
    return { r, g, b, a }
  }
  const over = (top, bottom) => ({ r: top.r * top.a + bottom.r * (1 - top.a), g: top.g * top.a + bottom.g * (1 - top.a), b: top.b * top.a + bottom.b * (1 - top.a), a: 1 })
  const lum = ({ r, g, b }) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
  }
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
  const pageBg = parse(getComputedStyle(document.body).backgroundColor) ?? { r: 11, g: 16, b: 32, a: 1 }
  const bgOf = (el) => {
    const layers = []
    for (let n = el; n; n = n.parentElement) {
      // A gradient behind the text cannot be read as one colour, so it is left out of the contrast list.
      if (getComputedStyle(n).backgroundImage !== 'none' && !n.matches('body, html')) return null
      const c = parse(getComputedStyle(n).backgroundColor)
      if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break }
    }
    let out = { ...pageBg, a: 1 }
    // The body background is a gradient, so use its first colour as the base when no opaque layer was found.
    for (const layer of layers.reverse()) out = over(layer, out)
    return out
  }

  const main = document.querySelector('main')
  const scope = [main, document.querySelector('nav[aria-label]')].filter(Boolean)
  const all = scope.flatMap((r) => [...r.querySelectorAll('*')])

  // text elements: those with a direct, non-empty text node
  const texts = all.filter((el) => visible(el) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0))
  const small = texts.map((el) => ({ el, size: parseFloat(getComputedStyle(el).fontSize) })).filter((x) => x.size < 12).map((x) => `${x.size}px ${sel(x.el)} "${x.el.textContent.trim().slice(0, 24)}"`)
  const lowContrast = []
  for (const el of texts) {
    const s = getComputedStyle(el)
    const fg = parse(s.color)
    if (!fg) continue
    const bg = bgOf(el)
    if (!bg) continue
    const solidFg = fg.a < 1 ? over(fg, bg) : fg
    const size = parseFloat(s.fontSize)
    const bold = parseInt(s.fontWeight, 10) >= 700
    const large = size >= 24 || (bold && size >= 18.66)
    const r = ratio(solidFg, bg)
    if (r < (large ? 3 : 4.5) && s.opacity !== '0') lowContrast.push(`${r.toFixed(2)} ${sel(el)} "${el.textContent.trim().slice(0, 28)}"`)
  }

  const titles = [...document.querySelectorAll('main section.card, main section.card-hero')].map((card) => {
    const t = card.querySelector('h2, .label') ?? card.querySelector('button span')
    const s = t ? getComputedStyle(t) : null
    const c = getComputedStyle(card)
    return {
      card: sel(card),
      title: t ? `${t.tagName.toLowerCase()} "${t.textContent.trim().slice(0, 26)}"` : '(none)',
      font: s ? `${s.fontSize}/${s.fontWeight} ${s.textTransform} ls${s.letterSpacing} ${s.fontFamily.split(',')[0]}` : '',
      radius: c.borderRadius,
      padding: c.paddingTop,
      shadow: c.boxShadow === 'none' ? 'none' : 'shadow',
      border: c.borderTopWidth + ' ' + c.borderTopColor,
    }
  })
  const radii = {}
  for (const [name, q] of Object.entries({ card: '.card', hero: '.card-hero', inner: '.inner', stat: '.stat', primary: '.btn-primary', ghost: '.btn-ghost', cell: '.board-cell', chip: '.hist-chip' })) {
    const els = [...document.querySelectorAll(q)].filter(visible).slice(0, 40)
    radii[name] = [...new Set(els.map((e) => getComputedStyle(e).borderRadius))]
  }

  const targets = [...document.querySelectorAll('main button, main a, main input, main [role=tab], nav button, nav a')]
    .filter(visible)
    .map((el) => ({ el, b: el.getBoundingClientRect() }))
    .filter((x) => x.b.height < 44 || x.b.width < 44)
    .filter((x) => !(x.el.tagName === 'INPUT' && x.el.type === 'file'))
    .map((x) => `${Math.round(x.b.width)}x${Math.round(x.b.height)} ${sel(x.el)} "${(x.el.getAttribute('aria-label') ?? x.el.textContent).trim().slice(0, 24)}"`)

  const headings = [...document.querySelectorAll('main h1, main h2, main h3, header h1')].filter(visible).map((h) => `${h.tagName.toLowerCase()} ${h.textContent.trim().slice(0, 28)}`)

  const label = [...document.querySelectorAll('*')].find((e) => /Built with Arc Studio/i.test(e.textContent) && e.children.length <= 3 && getComputedStyle(e).position === 'fixed')
  const labelBox = label ? label.getBoundingClientRect() : null
  const interactive = [...document.querySelectorAll('main button, main a, main input')].filter(visible)
  const under = labelBox ? interactive.filter((e) => { const b = e.getBoundingClientRect(); return b.left < labelBox.right && b.right > labelBox.left && b.top < labelBox.bottom && b.bottom > labelBox.top }).map((e) => `${sel(e)} "${(e.getAttribute('aria-label') ?? e.textContent).trim().slice(0, 20)}"`) : []

  const disabled = [...document.querySelectorAll('main button:disabled')].filter(visible).slice(0, 6).map((e) => `${sel(e)} opacity ${getComputedStyle(e).opacity} cursor ${getComputedStyle(e).cursor}`)
  const nested = [...document.querySelectorAll('main *')].filter((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1).map((e) => sel(e))
  return { small, lowContrast, titles, radii, targets, headings, label: labelBox ? { x: Math.round(labelBox.x), y: Math.round(labelBox.y), w: Math.round(labelBox.width), h: Math.round(labelBox.height), under } : null, disabled, nested, overflowX: document.documentElement.scrollWidth > innerWidth + 1 }
}

const focusAudit = async (page) => {
  const missing = []
  await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0) })
  for (let i = 0; i < 90; i++) {
    await page.keyboard.press('Tab')
    const info = await page.evaluate(() => {
      const el = document.activeElement
      if (!el || el === document.body) return null
      const s = getComputedStyle(el)
      const hasOutline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0
      const hasShadow = s.boxShadow !== 'none'
      const b = el.getBoundingClientRect()
      return { ok: hasOutline || hasShadow, name: `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 22)}"`, visible: b.width > 0 && b.height > 0 }
    })
    if (info && info.visible && !info.ok) missing.push(info.name)
  }
  return [...new Set(missing)]
}

const connect = async (page) => {
  await page.getByRole('button', { name: /Kết nối ví|Connect Wallet/i }).first().click()
  await page.getByText('Browser Wallet').click()
  await page.waitForSelector('.progress-shell', { timeout: 30000 })
}

const browser = await chromium.launch()
const results = {}
for (const [w, h] of SIZES) for (const theme of THEMES) for (const lang of LANGS) {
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
  await page.waitForSelector('nav[aria-label]', { timeout: 30000 }).catch(() => {})
  await connect(page)
  await page.waitForSelector('.ach-item', { timeout: 20000 })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(1800)
  const a = await page.evaluate(audit)
  // the platform label next to the very bottom of the page
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await page.waitForTimeout(300)
  const bottom = await page.evaluate(audit)
  a.labelAtBottom = bottom.label
  a.focusMissing = await focusAudit(page)
  a.errors = errors
  results[name] = a
  console.log(`${name}: small=${a.small.length} lowContrast=${a.lowContrast.length} targets<44=${a.targets.length} focusMissing=${a.focusMissing.length} labelOver=${(a.label?.under.length ?? 0)}/${(a.labelAtBottom?.under.length ?? 0)} nested=${a.nested.join(',') || '-'} errors=${errors.length}`)
  await context.close()
}
await browser.close()
writeFileSync(`${OUT}/audit.json`, JSON.stringify(results, null, 2))
