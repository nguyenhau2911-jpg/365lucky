// Takes pictures of the D3 lab (docs/d3/lab) for each made-up case, both themes, at the widths given.
// Usage: BASE_URL=http://localhost:5173 WIDTHS=1054,700 bun docs/d3/lab-shots.mjs
import { mkdirSync } from 'node:fs'
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:5173'
const OUT = process.env.OUT ?? 'docs/d3/lab-shots'
const STATES = (process.env.STATES ?? 'busy,sparse,fresh,completed').split(',')
const WIDTHS = (process.env.WIDTHS ?? '1054,700').split(',').map(Number)
const THEMES = (process.env.THEMES ?? 'dark,light').split(',')
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch()
for (const state of STATES) for (const width of WIDTHS) for (const theme of THEMES) {
  const page = await browser.newPage({ viewport: { width: Math.max(width + 48, 1100), height: 1000 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)))
  await page.goto(`${BASE}/docs/d3/lab/index.html?state=${state}&theme=${theme}&lang=vi&width=${width}`)
  await page.waitForSelector('#lab-row .timeline, #lab-row .board-zone', { timeout: 30000 }).catch(() => {})
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(900)
  await page.locator('#lab-row').screenshot({ path: `${OUT}/${state}-${width}-${theme}.png` })
  const m = await page.evaluate(() => {
    const row = document.querySelector('#lab-row')
    const cells = [...document.querySelectorAll('.board-cell')]
    return { h: Math.round(row.getBoundingClientRect().height), cells: cells.length, states: ['paid', 'pending', 'free'].map((s) => `${s}:${cells.filter((c) => c.dataset.state === s).length}`).join(' '), runs: document.querySelectorAll('li[data-run]').length }
  })
  console.log(`${state} ${width} ${theme}: row ${m.h}px, cells on screen ${m.cells} (${m.states}), folded runs ${m.runs}${errors.length ? ' ERRORS ' + errors.join('|') : ''}`)
  await page.close()
}
await browser.close()
