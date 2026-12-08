// Takes pictures of the real DrawCard and ProgressCard in every state (see lab/main.tsx) and measures them.
//   PLAYWRIGHT_CORE=... CHROME=... BASE_URL=http://localhost:5173 OUT=docs/d2/shots bun docs/d2/lab-shots.mjs
// Env: VERSIONS=before,after  THEMES=dark,light  WIDTHS=517,600,730  STATES=ready,noplan  LANG_ID=vi
import { mkdirSync, writeFileSync } from 'node:fs'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:5173'
const OUT = process.env.OUT ?? 'docs/d2/shots'
const list = (name, fallback) => (process.env[name] ?? fallback).split(',').filter(Boolean)
const VERSIONS = list('VERSIONS', 'before,after')
const THEMES = list('THEMES', 'dark,light')
const WIDTHS = list('WIDTHS', '600').map(Number)
const DRAW = ['disconnected', 'wrongchain', 'loading', 'noplan', 'ready', 'spinning', 'preparing', 'recover', 'due-approve', 'due-approved', 'due-lowbalance', 'done', 'completed']
const PROGRESS = ['p-live', 'p-none', 'p-completed', 'p-blocked']
const STATES = list('STATES', [...DRAW, ...PROGRESS].join(','))
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
const results = []
for (const version of VERSIONS) {
  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      const context = await browser.newContext({ viewport: { width: Math.max(width + 48, 1100), height: 900 }, deviceScaleFactor: 1, locale: 'vi-VN' })
      for (const state of STATES) {
        const page = await context.newPage()
        const problems = []
        page.on('pageerror', (e) => problems.push(e.message.slice(0, 160)))
        const url = `${BASE}/docs/d2/lab/index.html?state=${state}&version=${version}&theme=${theme}&width=${width}&lang=${process.env.LANG_ID ?? 'vi'}`
        await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch((e) => problems.push(`goto ${e.message.slice(0, 80)}`))
        await page.waitForSelector('#lab-card section', { timeout: 20000 }).catch(() => problems.push('no card'))
        await page.waitForTimeout(state === 'ready' || state === 'spinning' ? 900 : 500)
        await page.evaluate(() => document.fonts.ready)
        if (state === 'spinning') {
          await page.locator('#draw-card .btn-primary').first().click().catch(() => problems.push('no roll button'))
          await page.waitForTimeout(400)
        }
        if (state === 'p-live' && process.env.CONFIRM) {
          await page.getByRole('button', { name: /Rút tiền/ }).first().click().catch(() => problems.push('no withdraw button'))
          await page.waitForTimeout(300)
        }
        const metrics = await page.evaluate(() => {
          const card = document.getElementById('lab-card')
          const section = card?.querySelector('section')
          const r = section?.getBoundingClientRect()
          const primary = [...(card?.querySelectorAll('.btn-primary') ?? [])].find((b) => b.getBoundingClientRect().height > 0)
          const pr = primary?.getBoundingClientRect()
          const small = []
          const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT)
          let node
          while ((node = walker.nextNode())) {
            const text = node.textContent?.trim()
            if (!text || !node.parentElement) continue
            const size = parseFloat(getComputedStyle(node.parentElement).fontSize)
            if (size < 12) small.push(`${size}px "${text.slice(0, 20)}"`)
          }
          const tiny = []
          for (const el of card?.querySelectorAll('button, a[href], input') ?? []) {
            const b = el.getBoundingClientRect()
            if (b.width > 0 && (b.width < 44 || b.height < 44)) tiny.push(`${Math.round(b.width)}x${Math.round(b.height)} ${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 18)}`)
          }
          return {
            cardHeight: r ? Math.round(r.height) : null,
            primaryBottom: pr && r ? Math.round(pr.bottom - r.top) : null,
            primaryHeight: pr ? Math.round(pr.height) : null,
            overflowX: section ? section.scrollWidth > section.clientWidth + 1 : null,
            textUnder12px: small.slice(0, 6),
            targetsUnder44px: tiny.slice(0, 6),
          }
        })
        const name = `${version}-${state}-${width}-${theme}`
        await page.locator('#lab-card').screenshot({ path: `${OUT}/${name}.png` })
        results.push({ version, state, width, theme, problems, ...metrics })
        console.log('shot', name, 'h=' + metrics.cardHeight, 'btnBottom=' + metrics.primaryBottom, problems.length ? 'PROBLEMS ' + problems.join('; ') : '')
        await page.close()
      }
      await context.close()
    }
  }
}
await browser.close()
writeFileSync(`${OUT}/${process.env.METRICS ?? "metrics"}.json`, JSON.stringify(results, null, 2))
console.log('SHOTS_DONE')
