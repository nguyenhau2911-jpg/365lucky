// D13: sizes of the two small controls seen in the first matrix run: the "View wallet on explorer" link (Splurge wallet) and the
// "now" button (Leaderboard). Real browser, stand-in wallet. Usage: BASE_URL=http://localhost:4180 bun docs/d13/targets.mjs
import { open, goTo, browser } from './lib.mjs'
const rows = []
for (const lang of ['en', 'vi']) for (const size of ['1440x900', '390x844']) {
  const { context, page } = await open(lang, { size })
  const measure = async (key, pageKey, loc) => {
    await goTo(page, lang, pageKey)
    await page.waitForTimeout(3500)
    const n = await loc.count()
    if (!n) return rows.push({ lang, size, key, found: 0 })
    const info = await loc.evaluateAll((els) => {
      const e = els.find((x) => x.getBoundingClientRect().width > 0) ?? els[0]
      const visibleN = els.filter((x) => x.getBoundingClientRect().width > 0).length
      const r = e.getBoundingClientRect(), s = getComputedStyle(e)
      const sibs = [...e.parentElement.children].filter((x) => x !== e && /^(A|BUTTON)$/.test(x.tagName)).map((x) => { const q = x.getBoundingClientRect(); return { gapX: Math.max(0, Math.max(q.left - r.right, r.left - q.right)), gapY: Math.max(0, Math.max(q.top - r.bottom, r.top - q.bottom)) } })
      return { visibleN, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, font: s.fontSize, text: e.innerText.replace(/\s+/g, ' ').trim().slice(0, 40), minH: s.minHeight, inSentence: !!e.closest('p'), nearest: sibs.length ? Math.round(Math.min(...sibs.map((x) => Math.max(x.gapX, x.gapY)))) : null }
    })
    rows.push({ lang, size, key, found: n, ...info })
  }
  await measure('explorer link', 'free', page.locator('main a', { hasText: lang === 'en' ? /View wallet on explorer/ : /Xem ví trên explorer/ }))
  await measure('"now" button', 'rank', page.locator('main button', { hasText: lang === 'en' ? /^now$/i : /^bây giờ$/i }))
  await context.close()
}
for (const r of rows) console.log(JSON.stringify(r))
await browser.close()
