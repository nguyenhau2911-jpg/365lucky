// D13: the Savings page at 390 wide: does the fixed "Reset secret code" bar get in the way of the "Hide balances" button?
// At many scroll positions the script reads the position of both controls and asks the browser which element is really on top at the
// middle of the "Hide balances" button (the element that would receive a tap). It also checks the bottom of the page: can the last
// content be scrolled clear of the bar?
// Usage: BASE_URL=http://localhost:4180 bun docs/d13/overlap.mjs
import { open, goTo, browser } from './lib.mjs'

for (const lang of ['en', 'vi']) for (const theme of ['dark', 'light']) {
  const { context, page } = await open(lang, { size: '390x844', theme })
  await goTo(page, lang, 'savings')
  await page.waitForTimeout(4000)
  const names = lang === 'en' ? { hide: 'Hide balances', bar: 'Reset secret code' } : { hide: 'Ẩn số dư', bar: 'Đặt lại mã bí mật' }
  const rows = []
  const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
  for (let y = 0; y <= max + 200; y += 150) {
    await page.evaluate((yy) => window.scrollTo(0, yy), Math.min(y, max))
    await page.waitForTimeout(150)
    const r = await page.evaluate((names) => {
      const find = (n) => [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || b.innerText).includes(n))
      const hide = find(names.hide), bar = find(names.bar)
      if (!hide || !bar) return { missing: true }
      const h = hide.getBoundingClientRect(), b = bar.getBoundingClientRect()
      const overlapW = Math.max(0, Math.min(h.right, b.right) - Math.max(h.left, b.left)), overlapH = Math.max(0, Math.min(h.bottom, b.bottom) - Math.max(h.top, b.top))
      const cx = h.left + h.width / 2, cy = h.top + h.height / 2
      const onTop = cy >= 0 && cy <= innerHeight ? document.elementFromPoint(cx, cy) : null
      return { scrollY: Math.round(scrollY), hideTop: Math.round(h.top), barTop: Math.round(b.top), barBottom: Math.round(b.bottom), overlapPx: Math.round(overlapW * overlapH), hideInView: h.bottom > 0 && h.top < innerHeight, topIsHide: onTop ? hide.contains(onTop) : null, topIsBar: onTop ? bar.contains(onTop) : null }
    }, names)
    rows.push(r)
    if (Math.min(y, max) === max) break
  }
  const overlapping = rows.filter((r) => r.overlapPx > 0)
  const covered = rows.filter((r) => r.hideInView && r.topIsBar)
  // The bottom of the page: is the last piece of content clear of the bar?
  const end = await page.evaluate((names) => {
    const bar = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || b.innerText).includes(names.bar))
    const b = bar.getBoundingClientRect()
    const pad = parseFloat(getComputedStyle(document.querySelector('main') ?? document.body).paddingBottom)
    const els = [...document.querySelectorAll('main *')].filter((e) => !bar.contains(e) && !e.contains(bar) && e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().bottom > 0 && e.children.length === 0 && e.innerText?.trim())
    const lastBottom = Math.max(...els.map((e) => e.getBoundingClientRect().bottom))
    return { barTop: Math.round(b.top), barBottom: Math.round(b.bottom), lastContentBottom: Math.round(lastBottom), viewport: innerHeight, mainPaddingBottom: pad }
  }, names)
  console.log(`${lang} ${theme}: ${rows.length} scroll positions; "${names.hide}" overlaps the bar at ${overlapping.length}; its tap point is covered by the bar at ${covered.length}` + (overlapping.length ? ` (scrollY ${overlapping.map((r) => r.scrollY).join(',')}; hide top ${overlapping.map((r) => r.hideTop).join(',')} bar ${overlapping[0].barTop}-${overlapping[0].barBottom})` : '') + ` | page end: ${JSON.stringify(end)}`)
  await context.close()
}
await browser.close()
process.exit(0)
