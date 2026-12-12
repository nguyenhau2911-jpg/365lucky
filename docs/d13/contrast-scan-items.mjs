// D13 direct contrast measurement: the text of one control is hidden, the picture under it is taken, and the real colour of the text
// (with its opacity) is compared with the pixels it sits on. The 25th percentile of the samples is reported.
import { open, goTo, browser } from './lib.mjs'

const measure = async (page, loc) => {
  const box = await loc.boundingBox()
  if (!box) return null
  const fg = await loc.evaluate((e) => {
    let o = 1
    for (let p = e; p; p = p.parentElement) o *= Number(getComputedStyle(p).opacity)
    return { color: getComputedStyle(e).color, o }
  })
  const style = await page.addStyleTag({ content: '*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; }' })
  await page.waitForTimeout(80)
  const shot = (await page.screenshot({ clip: { x: box.x, y: box.y, width: Math.max(2, box.width), height: Math.max(2, box.height) } })).toString('base64')
  await style.evaluate((n) => n.remove())
  return page.evaluate(async ({ shot, fg }) => {
    const img = new Image()
    await new Promise((r) => { img.onload = r; img.src = 'data:image/png;base64,' + shot })
    const cv = document.createElement('canvas')
    cv.width = img.width
    cv.height = img.height
    const cx = cv.getContext('2d', { willReadFrequently: true })
    cx.drawImage(img, 0, 0)
    const f = fg.color.match(/[\d.]+/g).map(Number)
    const a = (f[3] ?? 1) * fg.o
    const lum = ([r, g, b]) => 0.2126 * (r / 255) ** 2.2 + 0.7152 * (g / 255) ** 2.2 + 0.0722 * (b / 255) ** 2.2
    const rs = []
    for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) {
      const d = cx.getImageData(Math.floor(((img.width - 1) * (i + 0.5)) / 8), Math.floor(((img.height - 1) * (j + 0.5)) / 3), 1, 1).data
      const l1 = lum([0, 1, 2].map((k) => f[k] * a + d[k] * (1 - a)))
      const l2 = lum([d[0], d[1], d[2]])
      rs.push((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05))
    }
    rs.sort((p, q) => p - q)
    return Number(rs[Math.floor(rs.length * 0.25)].toFixed(2))
  }, { shot, fg })
}


const JOBS = [
  ['savings', '.hist-chip-label', 'Savings history chip (Paid / Missed)'],
  ['savings', 'main .display', 'Savings big numbers (the "94" and "273" of the scan)'],
  ['free', 'main span.inline-flex', 'Splurge history chip (Success / Withdrawal / Deposit)'],
]
for (const lang of ['en', 'vi']) for (const theme of ['dark', 'light']) {
  const { context, page } = await open(lang, { size: '1440x900', theme })
  for (const [key, sel, name] of JOBS) {
    await goTo(page, lang, key)
    await page.waitForTimeout(4000)
    const loc = page.locator(sel)
    const n = Math.min(await loc.count(), 16)
    const vals = []
    for (let i = 0; i < n; i++) {
      const t = (await loc.nth(i).innerText().catch(() => '')).trim().replace(/\s+/g, ' ')
      if (!t || t.length > 22) continue
      await loc.nth(i).scrollIntoViewIfNeeded().catch(() => {})
      await page.waitForTimeout(100)
      const r = await measure(page, loc.nth(i)).catch(() => null)
      if (r !== null) vals.push(`${t.slice(0, 14)} ${r}`)
    }
    console.log(`${lang} ${theme} | ${name}: ${vals.length ? vals.join('; ') : 'none on screen'}`)
  }
  await context.close()
}
await browser.close()
process.exit(0)
