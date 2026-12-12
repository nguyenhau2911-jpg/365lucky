// D13: is there a visible change when a control gets keyboard focus? For every Tab stop, a small picture around the control is taken
// with focus and again after the focus is removed; if the two pictures are identical, the focus is not visible.
// Usage: BASE_URL=http://localhost:4180 PAGES=send,group,settings THEMES=dark,light LANGS=en bun docs/d13/focus.mjs
import { writeFileSync, mkdirSync } from 'node:fs'
import { open, goTo, PAGES, browser } from './lib.mjs'
const list = (k, d) => (process.env[k] ?? d).split(',').filter(Boolean)
const OUT = process.env.OUT ?? 'docs/d13/focus'
mkdirSync(OUT, { recursive: true })
const rows = []
for (const lang of list('LANGS', 'en')) for (const theme of list('THEMES', 'dark,light')) {
  const { context, page } = await open(lang, { size: process.env.SIZE ?? '1440x900', theme })
  for (const key of list('PAGES', PAGES.join(','))) {
    await goTo(page, lang, key)
    await page.waitForTimeout(2000)
    await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0) })
    const stops = []
    const seen = new Set()
    for (let i = 0; i < Number(process.env.TABS ?? 70); i++) {
      await page.keyboard.press('Tab')
      const info = await page.evaluate(() => {
        const el = document.activeElement
        if (!el || el === document.body) return null
        el.scrollIntoView({ block: 'center' })
        const r = el.getBoundingClientRect()
        return { tag: el.tagName.toLowerCase(), type: el.getAttribute('type') || '', name: (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || el.id || '').replace(/\s+/g, ' ').trim().slice(0, 30), x: r.x, y: r.y, w: r.width, h: r.height, cls: String(el.className).slice(0, 30) }
      })
      if (!info) break
      const id = `${info.tag}|${info.name}|${Math.round(info.x)}|${Math.round(info.y)}`
      if (seen.has(id)) break
      seen.add(id)
      const pad = 10
      const clip = { x: Math.max(0, info.x - pad), y: Math.max(0, info.y - pad), width: Math.min(1440, info.w + 2 * pad), height: info.h + 2 * pad }
      if (clip.width < 4 || clip.height < 4 || clip.y > 880) { stops.push({ ...info, visible: null }); continue }
      await page.waitForTimeout(60)
      const withFocus = await page.screenshot({ clip })
      await page.evaluate(() => document.activeElement?.blur())
      await page.waitForTimeout(60)
      const without = await page.screenshot({ clip })
      stops.push({ ...info, visible: !withFocus.equals(without) })
      // put the focus back on the same control for the next Tab
      await page.keyboard.press('Shift+Tab').catch(() => {})
      await page.keyboard.press('Tab').catch(() => {})
    }
    const none = stops.filter((s) => s.visible === false)
    rows.push({ lang, theme, page: key, stops: stops.length, notVisible: none.map((s) => `${s.tag}${s.type ? '[' + s.type + ']' : ''}|${s.name}`), unknown: stops.filter((s) => s.visible === null).length })
    console.log(`${lang} ${theme} ${key}: ${stops.length} stops, ${none.length} without a visible focus change${none.length ? ': ' + none.slice(0, 5).map((s) => `${s.tag}${s.type ? '[' + s.type + ']' : ''}"${s.name}"`).join(', ') : ''}`)
  }
  await context.close()
}
writeFileSync(`${OUT}/results.json`, JSON.stringify(rows, null, 1))
console.log('FOCUS-DONE rows=' + rows.length)
await browser.close()
