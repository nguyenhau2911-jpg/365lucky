// D13 accessibility scan (automatic, basic): names of controls, image alt text, duplicate ids, heading order, page language,
// text contrast, and keyboard navigation (Tab order, visible focus, traps). Real browser, stand-in wallet, nothing signed.
// Usage: PLAYWRIGHT_CORE=... CHROME=... bun docs/d13/a11y.mjs     Options: PAGES=a,b  THEMES=dark  LANGS=en  SIZE=1440x900  TABS=70
import { mkdirSync, writeFileSync } from 'node:fs'
import { open, goTo, PAGES, browser } from './lib.mjs'

const list = (k, d) => (process.env[k] ?? d).split(',').filter(Boolean)
const OUT = process.env.OUT ?? 'docs/d13/a11y'
mkdirSync(OUT, { recursive: true })

/** Runs inside the page: everything except keyboard navigation. */
const scan = () => {
  const vis = (e) => {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e)
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05
  }
  const text = (e) => (e?.innerText ?? '').replace(/\s+/g, ' ').trim()
  const nameOf = (e) => {
    const lb = e.getAttribute('aria-labelledby')
    const fromIds = lb ? lb.split(/\s+/).map((id) => text(document.getElementById(id))).join(' ').trim() : ''
    const labels = e.labels ? [...e.labels].map(text).join(' ').trim() : ''
    const alt = [...e.querySelectorAll('img[alt]')].map((i) => i.alt).join(' ').trim()
    return e.getAttribute('aria-label')?.trim() || fromIds || labels || text(e) || alt || e.getAttribute('title')?.trim() || ''
  }
  const label = (e) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}.${String(e.className).split(' ')[0].slice(0, 24)}|${text(e).slice(0, 24)}`
  const ui = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=switch], [role=radio], [role=tab], [role=button]')].filter((e) => vis(e) && e.getAttribute('aria-hidden') !== 'true' && !(e.tabIndex < 0 && e.classList.contains('sr-only')))
  const unnamed = ui.filter((e) => !nameOf(e))
  const inputsNoLabel = ui.filter((e) => e.matches('input:not([type=checkbox]):not([type=radio]), select, textarea') && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && !(e.labels && e.labels.length))
  const imgs = [...document.querySelectorAll('img')].filter((i) => vis(i) && !i.hasAttribute('alt') && i.getAttribute('role') !== 'presentation' && i.getAttribute('aria-hidden') !== 'true')
  const ids = {}
  document.querySelectorAll('[id]').forEach((e) => (ids[e.id] = (ids[e.id] ?? 0) + 1))
  const dupIds = Object.keys(ids).filter((k) => ids[k] > 1)
  const heads = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(vis).map((h) => Number(h.tagName[1]))
  const jumps = heads.filter((h, i) => i > 0 && h - heads[i - 1] > 1).length
  return {
    interactive: ui.length,
    unnamed: unnamed.slice(0, 5).map(label),
    unnamedN: unnamed.length,
    inputsNoLabel: inputsNoLabel.slice(0, 4).map(label),
    inputsNoLabelN: inputsNoLabel.length,
    imgsNoAlt: imgs.length,
    dupIds,
    h1: heads.filter((h) => h === 1).length,
    headingJumps: jumps,
    htmlLang: document.documentElement.lang,
    title: document.title,
  }
}

/**
 * Text contrast measured from the real picture: the text is made invisible, the screen is photographed while scrolling, and the colour
 * behind each piece of text is read from that photo (so gradients and glass cards are measured too). Text that sits next to an icon or
 * a coloured chip is measured only on its own line box. Disabled controls are listed but not counted.
 */
async function contrastPixels(page) {
  const total = await page.evaluate(() => {
    window.scrollTo(0, 0)
    const cv = document.createElement('canvas')
    cv.width = cv.height = 1
    const cx = cv.getContext('2d', { willReadFrequently: true })
    const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255] }
    window.__ct = []
    for (const e of document.querySelectorAll('body *')) {
      if (e.closest('.sr-only, [aria-hidden=true], svg')) continue
      const nodes = [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim().length > 1)
      if (!nodes.length) continue
      const s = getComputedStyle(e)
      if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) < 0.05) continue
      const range = document.createRange()
      range.setStartBefore(nodes[0])
      range.setEndAfter(nodes[nodes.length - 1])
      if (range.getClientRects().length !== 1) continue
      const fg = rgba(s.color)
      const ctl = e.closest('button, a, input, select, textarea, [role=switch], [role=radio], [role=tab]')
      window.__ct.push({ node: nodes[0], last: nodes[nodes.length - 1], fg: [fg[0], fg[1], fg[2], fg[3] * Number(s.opacity)], size: parseFloat(s.fontSize), bold: Number(s.fontWeight) >= 700, text: (e.innerText || '').trim().slice(0, 32), cls: String(e.className).split(' ')[0].slice(0, 24), disabled: Boolean(ctl && (ctl.disabled || ctl.getAttribute('aria-disabled') === 'true')), done: false })
    }
    window.__ct = window.__ct.slice(0, 600)
    return { n: window.__ct.length, height: document.documentElement.scrollHeight, vh: innerHeight }
  })
  const res = { checked: 0, fails: [], disabledBelow: [] }
  const seen = new Set()
  const style = await page.addStyleTag({ content: '*{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important}::placeholder{color:transparent!important}' })
  for (let y = 0; y < total.height; y += total.vh - 120) {
    await page.evaluate((yy) => window.scrollTo(0, yy), y)
    await page.waitForTimeout(120)
    const shot = (await page.screenshot({ timeout: 20000 })).toString('base64')
    const part = await page.evaluate(async (shot) => {
      const img = new Image()
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + shot })
      const cv = document.createElement('canvas')
      cv.width = img.width
      cv.height = img.height
      const cx = cv.getContext('2d', { willReadFrequently: true })
      cx.drawImage(img, 0, 0)
      const scale = img.width / innerWidth
      const lum = ([r, g, b]) => 0.2126 * ((r / 255) ** 2.2) + 0.7152 * ((g / 255) ** 2.2) + 0.0722 * ((b / 255) ** 2.2)
      const ratio = (f, b) => { const l1 = lum(f), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05) }
      const out = []
      // The fixed "Built with Arc Studio" label belongs to the platform and covers a corner; text under it is measured at another scroll position.
      const wm = document.querySelector('a[href="https://studio.arc.io/"]')?.getBoundingClientRect()
      for (const it of window.__ct) {
        if (it.done) continue
        const range = document.createRange()
        range.setStartBefore(it.node)
        range.setEndAfter(it.last)
        const r = range.getBoundingClientRect()
        if (r.width < 3 || r.height < 3 || r.top < 44 || r.bottom > innerHeight - 4 || r.left < 0 || r.right > innerWidth) continue
        if (wm && r.right > wm.left - 4 && r.left < wm.right + 4 && r.bottom > wm.top - 4 && r.top < wm.bottom + 4) continue
        it.done = true
        const ratios = []
        for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
          const px = Math.round((r.left + 1 + ((r.width - 2) * (i + 0.5)) / 6) * scale)
          const py = Math.round((r.top + 1 + ((r.height - 2) * (j + 0.5)) / 3) * scale)
          const d = cx.getImageData(px, py, 1, 1).data
          const a = it.fg[3]
          ratios.push(ratio([0, 1, 2].map((k) => it.fg[k] * a + d[k] * (1 - a)), [d[0], d[1], d[2]]))
        }
        ratios.sort((p, q) => p - q)
        const rr = ratios[Math.floor(ratios.length * 0.25)]
        const large = it.size >= 24 || (it.size >= 18.66 && it.bold)
        out.push({ ratio: Number(rr.toFixed(2)), need: large ? 3 : 4.5, size: it.size, text: it.text, cls: it.cls, disabled: it.disabled })
      }
      return out
    }, shot)
    for (const row of part) {
      res.checked++
      if (row.ratio >= row.need) continue
      const key = row.text + '|' + row.ratio
      if (seen.has(key)) continue
      seen.add(key)
      ;(row.disabled ? res.disabledBelow : res.fails).push(row)
    }
  }
  await style.evaluate((n) => n.remove())
  await page.evaluate(() => { window.scrollTo(0, 0); delete window.__ct })
  res.fails.sort((p, q) => p.ratio - q.ratio)
  return res
}

/** Presses Tab through the page: reached controls, a visible change on each focused control, and traps. */
async function keyboard(page, max) {
  await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0) })
  const stops = []
  const flat = []
  let trapped = false
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    const cur = await page.evaluate(() => {
      const one = (el) => { const s = getComputedStyle(el); return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.boxShadow, s.borderTopColor, s.backgroundColor, s.color, s.textDecorationLine].join('|') }
      const sig = (el) => [one(el), el.parentElement ? one(el.parentElement) : '', el.parentElement?.parentElement ? one(el.parentElement.parentElement) : ''].join('||')
      const prev = document.querySelector('[data-d13-prev]')
      let prevChanged = null
      if (prev) { prevChanged = prev.getAttribute('data-d13-prev') !== sig(prev); prev.removeAttribute('data-d13-prev') }
      const el = document.activeElement
      if (!el || el === document.body) return { none: true, prevChanged }
      el.setAttribute('data-d13-prev', sig(el))
      const r = el.getBoundingClientRect()
      return { prevChanged, id: `${el.tagName.toLowerCase()}|${(el.getAttribute('aria-label') || el.innerText || el.id || '').replace(/\s+/g, ' ').trim().slice(0, 28)}|${Math.round(r.top + scrollY)}|${Math.round(r.left)}`, inView: r.bottom > 0 && r.top < innerHeight && r.width > 0, native: el.tagName === 'INPUT' && ['time', 'date', 'datetime-local', 'month', 'week', 'file'].includes(el.type) }
    })
    if (cur.prevChanged === false && stops.length) flat.push(stops[stops.length - 1].id)
    if (cur.none) break
    if (stops.length && stops[stops.length - 1].id === cur.id) { if (cur.native) { stops.push({ ...cur, id: cur.id + '#' + i }); continue } trapped = true; break }
    stops.push(cur)
  }
  await page.evaluate(() => document.querySelector('[data-d13-prev]')?.removeAttribute('data-d13-prev'))
  return { stops: stops.length, distinct: new Set(stops.map((s) => s.id)).size, trapped, noVisibleFocus: flat.length, noVisibleFocusSamples: flat.slice(0, 4), offscreen: stops.filter((s) => !s.inView).length }
}

const rows = []
for (const lang of list('LANGS', 'en,vi')) for (const theme of list('THEMES', 'dark,light')) {
  const { context, page } = await open(lang, { size: process.env.SIZE ?? '1440x900', theme })
  for (const key of list('PAGES', PAGES.join(','))) {
    await goTo(page, lang, key)
    await page.waitForTimeout(2500)
    const a = await page.evaluate(scan)
    const c = await contrastPixels(page)
    const k = await keyboard(page, Number(process.env.TABS ?? 70))
    const row = { lang, theme, page: key, ...a, contrast: { checked: c.checked, failN: c.fails.length, worst: c.fails.slice(0, 8), disabledBelow: c.disabledBelow.slice(0, 4) }, keyboard: k, langOk: a.htmlLang.startsWith(lang) }
    rows.push(row)
    console.log(`${lang} ${theme} ${key}: controls=${a.interactive} unnamed=${a.unnamedN} inputsNoLabel=${a.inputsNoLabelN} noAlt=${a.imgsNoAlt} dupIds=${a.dupIds.length} h1=${a.h1} jumps=${a.headingJumps} htmlLang=${a.htmlLang || '-'} | contrast: ${c.checked} measured, ${c.fails.length} below WCAG AA (+${c.disabledBelow.length} disabled) | keys: ${k.stops} stops, ${k.noVisibleFocus} no visible focus, trap=${k.trapped}`)
  }
  await context.close()
}
writeFileSync(`${OUT}/results.json`, JSON.stringify(rows, null, 1))
console.log('A11Y-DONE rows=' + rows.length)
await browser.close()
