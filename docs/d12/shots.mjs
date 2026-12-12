// D12: screenshots and measurements of the Settings page in a real browser (stand-in wallet, nothing signed or sent).
// Usage: PLAYWRIGHT_CORE=... CHROME=... [OUT=docs/d12/states] [SCEN=a,b] [SIZES=1440x900,390x844] [THEMES=dark,light] [LANGS=vi,en] [NO_SHOT=1] bun docs/d12/shots.mjs
import { mkdirSync } from 'node:fs'
import { open, snap, browser } from './lab.mjs'

const OUT = process.env.OUT ?? 'docs/d12/states'
mkdirSync(OUT, { recursive: true })
const list = (v, d) => (process.env[v] ?? d).split(',').filter(Boolean)
const only = list('SCEN', '')
const sizes = list('SIZES', '1440x900,390x844')
const themes = list('THEMES', 'dark')
const langs = list('LANGS', 'vi')

const SCENARIOS = {
  connected: {},
  disconnected: { connect: false },
  'profile-open': { click: /Edit|Chỉnh sửa/ },
  'mascot-on': { seed: { 'lucky365-mascot-prefs': JSON.stringify({ enabled: true, tone: 'fun', frequency: 'rare' }) } },
  'hidden-balance': { seed: { 'lucky365-hide-balance': '1' } },
  vnd: { seed: { 'lucky365-amount-currency': 'VND' } },
  'reminder-on': { seed: { 'lucky365-daily-reminder': '1', 'lucky365-long-toasts': '1' } },
  'wallet-loading': { delay: 9000, settle: 300 },
}

let problems = 0
for (const [name, sc] of Object.entries(SCENARIOS)) {
  if (only.length && !only.includes(name)) continue
  for (const lang of langs) for (const theme of themes) for (const size of sizes) {
    const { context, page } = await open(lang, { size, theme, ...sc })
    if (sc.click) {
      await page.getByRole('button', { name: sc.click }).first().click()
      await page.waitForTimeout(500)
    }
    await page.evaluate(() => window.scrollTo(0, 0))
    const s = await snap(page)
    const bad = s.sideways || s.over.length || page.errors.length
    if (bad) problems++
    console.log(`${name} ${size} ${theme} ${lang}: sideways=${s.sideways} over=${JSON.stringify(s.over)} errors=${page.errors.length} sent=${s.sent}`)
    if (!process.env.NO_SHOT) await page.screenshot({ path: `${OUT}/${name}-${size}-${theme}-${lang}.png`, fullPage: true })
    await context.close()
  }
}
console.log(`SHOTS-DONE problems=${problems}`)
await browser.close()
process.exit(problems ? 1 : 0)
