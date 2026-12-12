// D13 hit test: at several scroll positions, is the control you can see the control a tap reaches?
// For every visible button, link and input the test asks the browser which element sits on top at the centre of it.
// Stand-in wallet only; the test taps nothing.
import { open, goTo, PAGES, browser } from './lib.mjs'

const list = (k, d) => (process.env[k] ?? d).split(',')
const probe = () => {
  const bad = []
  let checked = 0
  for (const el of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=switch], [role=radio], [role=tab]')) {
    if (el.getAttribute('aria-hidden') === 'true' || el.disabled) continue
    const r = el.getBoundingClientRect()
    if (r.width < 2 || r.height < 2) continue
    const x = r.left + r.width / 2
    const y = r.top + r.height / 2
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue
    checked++
    const top = document.elementFromPoint(x, y)
    if (top && top !== el && !el.contains(top) && !top.contains(el)) {
      const d = (e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : ''}|${(e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 28)}`
      bad.push({ control: d(el), coveredBy: d(top), at: `${Math.round(x)},${Math.round(y)}` })
    }
  }
  return { checked, bad }
}

let total = 0
let covered = 0
for (const lang of list('LANGS', 'en,vi')) for (const theme of list('THEMES', 'dark,light')) for (const size of list('SIZES', '390x844')) {
  const { context, page } = await open(lang, { size, theme })
  for (const key of list('PAGES', PAGES.join(','))) {
    await goTo(page, lang, key)
    await page.waitForTimeout(3500)
    const height = await page.evaluate(() => document.documentElement.scrollHeight)
    const vh = page.viewportSize().height
    const stops = [0]
    for (let y = Math.round(vh * 0.6); y < height - vh + vh * 0.6; y += Math.round(vh * 0.6)) stops.push(y)
    stops.push(Math.max(0, height - vh))
    const seen = new Set()
    for (const y of stops) {
      await page.evaluate((yy) => window.scrollTo(0, yy), y)
      await page.waitForTimeout(250)
      const r = await page.evaluate(probe)
      total += r.checked
      for (const b of r.bad) {
        const k = `${b.control}>${b.coveredBy}`
        if (seen.has(k)) continue
        seen.add(k)
        covered++
        console.log(`COVERED ${lang} ${theme} ${size} ${key} scroll=${y}: ${b.control.replace(/\s+/g, ' ')} is under ${b.coveredBy.replace(/\s+/g, ' ')} at ${b.at}`)
      }
    }
    console.log(`done  ${lang} ${theme} ${size} ${key}: ${stops.length} scroll positions`)
  }
  await context.close()
}
console.log(`HIT-DONE controls checked ${total}, covered ${covered}`)
await browser.close()
process.exit(0)
