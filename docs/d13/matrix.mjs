// D13 UI matrix: all 7 pages x 5 window sizes x (Vietnamese, English) x (dark, light), in a real browser with a stand-in wallet.
// Per page it measures sideways scroll, anything poking out of the window, clipped text, overlapping controls, tiny controls and
// broken-looking text (undefined, NaN, {placeholder}), and saves a full-page screenshot.
// Usage: PLAYWRIGHT_CORE=... CHROME=... BASE_URL=http://localhost:4174 OUT=docs/d13/matrix bun docs/d13/matrix.mjs
// Options: PAGES=a,b  SIZES=1440x900  THEMES=dark  LANGS=vi  NO_SHOT=1
import { mkdirSync, writeFileSync } from 'node:fs'
import { open, goTo, snap, PAGES, SIZES, browser } from './lib.mjs'

const list = (k, d) => (process.env[k] ?? d).split(',').filter(Boolean)
const OUT = process.env.OUT ?? 'docs/d13/matrix'
mkdirSync(OUT, { recursive: true })

/** Runs inside the page. */
const audit = () => {
  const vis = (e) => {
    const r = e.getBoundingClientRect()
    const s = getComputedStyle(e)
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0
  }
  const label = (e) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}.${String(e.className).split(' ')[0].slice(0, 30)}|${(e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 28)}`
  const all = [...document.querySelectorAll('body *')].filter((e) => vis(e) && !e.closest('.sr-only'))
  const clipped = all.filter((e) => {
    const s = getComputedStyle(e)
    return /(hidden|clip)/.test(s.overflowX) && s.textOverflow !== 'ellipsis' && e.scrollWidth > e.clientWidth + 2 && (e.innerText || '').trim().length > 0 && e.children.length < 4
  })
  const ellipsis = all.filter((e) => getComputedStyle(e).textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1)
  const ui = all.filter((e) => e.matches('button, a[href], input, select, textarea, [role=switch], [role=radio], [role=tab]') && !e.closest('[aria-hidden=true]'))
  const rect = (e) => e.getBoundingClientRect()
  const overlaps = []
  for (let i = 0; i < ui.length && overlaps.length < 6; i++) {
    for (let j = i + 1; j < ui.length; j++) {
      const a = ui[i], b = ui[j]
      if (a.contains(b) || b.contains(a)) continue
      const ra = rect(a), rb = rect(b)
      const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left)
      const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top)
      if (w > 4 && h > 4 && getComputedStyle(a).position !== 'fixed' && getComputedStyle(b).position !== 'fixed') overlaps.push(`${label(a)} x ${label(b)}`)
    }
  }
  const tiny = ui.filter((e) => { const r = rect(e); return (r.height < 24 || r.width < 24) && !e.closest('p, li > span') })
  const text = document.body.innerText
  const broken = [...text.matchAll(/\bundefined\b|\bNaN\b|\[object|\bInfinity\b|\{[a-zA-Z]+\}|\bnull\b/g)].map((m) => m[0])
  return {
    clipped: clipped.slice(0, 4).map(label),
    clippedN: clipped.length,
    ellipsisN: ellipsis.length,
    overlaps,
    tinyN: tiny.length,
    tiny: tiny.slice(0, 3).map(label),
    broken: [...new Set(broken)],
    textLen: text.trim().length,
  }
}

const rows = []
let problems = 0
for (const lang of list('LANGS', 'vi,en')) for (const theme of list('THEMES', 'dark,light')) for (const size of list('SIZES', '1920x1080,1440x900,1366x768,768x1024,390x844')) {
  const { context, page } = await open(lang, { size, theme })
  for (const key of list('PAGES', PAGES.join(','))) {
    try {
      await goTo(page, lang, key)
      await page.waitForTimeout(3500)
      await page.evaluate(() => window.scrollTo(0, 0))
      const s = await snap(page)
      const a = await page.evaluate(audit)
      const row = { lang, theme, size, page: key, sideways: s.sideways, over: s.over, errors: page.errors.length, theme_ok: s.theme === theme, sent: s.sent, ...a }
      delete row.textLen
      rows.push({ ...row, textLen: a.textLen })
      const bad = s.sideways || s.over.length || a.clippedN || a.overlaps.length || a.broken.length || page.errors.length || s.theme !== theme || a.textLen < 150
      if (bad) problems++
      console.log(`${bad ? 'CHECK' : 'ok   '} ${lang} ${theme} ${size} ${key}: sideways=${s.sideways} over=${s.over.length} clipped=${a.clippedN} overlaps=${a.overlaps.length} tiny=${a.tinyN} broken=${a.broken.join('|') || '-'} errors=${page.errors.length} text=${a.textLen}`)
      if (!process.env.NO_SHOT) await page.screenshot({ path: `${OUT}/${key}-${size}-${theme}-${lang}.png`, fullPage: true, timeout: 30000 }).catch((e) => console.log('   screenshot failed:', String(e).slice(0, 80)))
    } catch (e) {
      problems++
      console.log(`FAIL  ${lang} ${theme} ${size} ${key}: ${String(e).slice(0, 140)}`)
    }
  }
  await context.close()
}
writeFileSync(`${OUT}/results.json`, JSON.stringify(rows, null, 1))
console.log(`MATRIX-DONE rows=${rows.length} flagged=${problems}`)
await browser.close()
