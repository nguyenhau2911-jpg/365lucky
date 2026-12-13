// Pictures of the deposit history lab (docs/dh/lab) for each made-up case, both themes, two widths, in Vietnamese and English.
// Usage: BASE_URL=http://localhost:5173 bun docs/dh/lab-shots.mjs
import { mkdirSync } from 'node:fs'
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:5173'
const OUT = process.env.OUT ?? 'docs/dh/lab-shots'
const STATES = (process.env.STATES ?? 'mixed,few,none,loading').split(',')
const WIDTHS = (process.env.WIDTHS ?? '1054,358').split(',').map(Number)
const THEMES = (process.env.THEMES ?? 'dark,light').split(',')
const LANGS = (process.env.LANGS ?? 'vi,en').split(',')
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch()
for (const state of STATES) for (const width of WIDTHS) for (const theme of THEMES) for (const lang of LANGS) {
  if (lang === 'en' && !(state === 'mixed')) continue
  const page = await browser.newPage({ viewport: { width: Math.max(width + 48, width > 700 ? 1100 : 420), height: 1000 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)))
  await page.goto(`${BASE}/docs/dh/lab/index.html?state=${state}&theme=${theme}&lang=${lang}&width=${width}`)
  await page.waitForSelector('#lab-row .dh-shell', { timeout: 30000 }).catch(() => {})
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(700)
  await page.locator('#lab-row').screenshot({ path: `${OUT}/${state}-${width}-${theme}-${lang}.png` })
  const m = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('li.dh-row')]
    return { rows: rows.length, status: ['success', 'pending', 'failed'].map((s) => `${s}:${rows.filter((r) => r.dataset.status === s).length}`).join(' '), overflowX: document.documentElement.scrollWidth > innerWidth + 1, links: document.querySelectorAll('a.dh-tx[href*="/tx/"]').length }
  })
  console.log(`${state} ${width} ${theme} ${lang}: rows ${m.rows} (${m.status}), explorer links ${m.links}${m.overflowX ? ' SIDEWAYS SCROLL' : ''}${errors.length ? ' ERRORS ' + errors.join('|') : ''}`)
  await page.close()
}
await browser.close()
