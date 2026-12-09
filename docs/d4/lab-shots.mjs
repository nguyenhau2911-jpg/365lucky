// Takes pictures of the D4 lab (docs/d4/lab) for each made-up case, both themes, at the widths given.
// Usage: BASE_URL=http://localhost:5173 WIDTHS=1054,700 bun docs/d4/lab-shots.mjs
import { mkdirSync } from 'node:fs'
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:5173'
const OUT = process.env.OUT ?? 'docs/d4/lab-shots'
const STATES = (process.env.STATES ?? 'busy,sparse,fresh,single,completed').split(',')
const WIDTHS = (process.env.WIDTHS ?? '1054,700').split(',').map(Number)
const THEMES = (process.env.THEMES ?? 'dark,light').split(',')
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch()
for (const state of STATES) for (const width of WIDTHS) for (const theme of THEMES) {
  const page = await browser.newPage({ viewport: { width: Math.max(width + 48, 1100), height: 1000 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)))
  await page.goto(`${BASE}/docs/d4/lab/index.html?state=${state}&theme=${theme}&lang=vi&width=${width}`)
  await page.waitForSelector('#lab-row figure, #lab-row .ach-item', { timeout: 30000 }).catch(() => {})
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(900)
  await page.locator('#lab-row').screenshot({ path: `${OUT}/${state}-${width}-${theme}.png` })
  const m = await page.evaluate(() => {
    const row = document.querySelector('#lab-row')
    const items = [...document.querySelectorAll('.ach-item')]
    return { h: Math.round(row.getBoundingClientRect().height), earned: items.filter((i) => i.dataset.unlocked === '1').length, badges: items.length, chart: !!row.querySelector('figure svg'), dots: row.querySelectorAll('figure svg circle').length }
  })
  console.log(`${state} ${width} ${theme}: row ${m.h}px, badges ${m.earned}/${m.badges} earned, chart ${m.chart ? 'yes' : 'no'} (${m.dots} marks)${errors.length ? ' ERRORS ' + errors.join('|') : ''}`)
  await page.close()
}
await browser.close()
