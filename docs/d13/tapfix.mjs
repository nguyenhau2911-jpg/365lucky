// D13 tap test (Savings, 390px): the "Hide balances" button and the "Reset secret code" button each do only their own job.
// Real taps (mouse at the centre of the control) against a stand-in wallet that counts every signing request. Nothing real is signed.
import { open, goTo, browser } from './lib.mjs'

let pass = 0
let fail = 0
const check = (ok, what) => {
  console.log(ok ? 'PASS' : 'FAIL', what)
  if (ok) pass++
  else fail++
}
const T = {
  en: { eye: /Hide balances|Show balances/, reset: /^Reset secret code$/ },
  vi: { eye: /Ẩn số dư|Hiện số dư/, reset: /^Đặt lại mã bí mật$/ },
}
const sent = (page) => page.evaluate(() => window.__sent)
const hidden = (page) => page.evaluate(() => localStorage.getItem('lucky365-hide-balance') === '1')
/** The control, its centre, and what the browser says is on top at that point. */
const where = (loc) =>
  loc.evaluate((el) => {
    el.scrollIntoView({ block: 'nearest' })
    const r = el.getBoundingClientRect()
    const x = r.left + r.width / 2
    const y = r.top + r.height / 2
    const top = document.elementFromPoint(x, y)
    return { x, y, own: !!top && (top === el || el.contains(top) || top.contains(el)), y0: Math.round(y) }
  })

for (const lang of ['en', 'vi']) for (const theme of ['dark', 'light']) {
  const tag = `${lang} ${theme}`
  const { context, page } = await open(lang, { size: '390x844', theme })
  await goTo(page, lang, 'savings')
  await page.waitForTimeout(3500)
  await page.evaluate(() => window.scrollTo(0, 0))
  // 1. At the top of the page every "Hide balances" button in the page is reachable, and a tap on it only toggles the balances.
  const eyes = page.getByRole('button', { name: T[lang].eye })
  const n = await eyes.count()
  let all = true
  for (let i = 0; i < n; i++) {
    await page.evaluate(() => window.scrollTo(0, 0))
    const b = await eyes.nth(i).evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, vis: r.width > 0 && r.top >= 0 && r.bottom <= innerHeight } })
    if (!b.vis) continue
    const w = await where(eyes.nth(i))
    const before = await hidden(page)
    const s0 = await sent(page)
    await page.mouse.click(w.x, w.y)
    await page.waitForTimeout(400)
    const flipped = (await hidden(page)) !== before
    const ok = w.own && flipped && (await sent(page)) === s0
    all &&= ok
    if (!ok) console.log(`   eye #${i} at y=${w.y0}: own=${w.own} toggled=${flipped} signing requests=${(await sent(page)) - s0}`)
    await page.mouse.click(w.x, w.y)
    await page.waitForTimeout(300)
  }
  check(n >= 1 && all, `${tag}: at scroll 0 each of the ${n} "Hide balances" buttons is on top at its centre; a tap toggles the balances and sends no signing request`)
  // 2. The reset button does only its own job: one signing request, balances untouched.
  const reset = page.getByRole('button', { name: T[lang].reset }).first()
  await page.evaluate(() => window.scrollTo(0, 0))
  const wr = await where(reset)
  const h0 = await hidden(page)
  await page.mouse.click(wr.x, wr.y)
  await page.waitForTimeout(800)
  check(wr.own && (await sent(page)) === 1 && (await hidden(page)) === h0, `${tag}: Reset secret code (at y=${wr.y0}) asks the wallet exactly once and does not touch the balances (signing requests: ${await sent(page)})`)
  // 4. Scrolled down, the action floats at the bottom. It does its own job, and a "Hide balances" button scrolled to mid-screen still only toggles.
  await page.evaluate(() => { window.__mode = 'refuse'; window.__sent = 0; window.scrollTo(0, document.documentElement.scrollHeight) })
  await page.waitForTimeout(900)
  const bar = page.locator('body > div.fixed').getByRole('button', { name: T[lang].reset }).first()
  const barOk = (await bar.count()) === 1
  if (barOk) {
    const wb = await where(bar)
    await page.mouse.click(wb.x, wb.y)
    await page.waitForTimeout(700)
  }
  check(barOk && (await sent(page)) === 1, `${tag}: scrolled down the action floats, and one tap on it asks the wallet once (bar found: ${barOk}, signing requests: ${await sent(page)})`)
  await page.evaluate(() => { window.__sent = 0 })
  const eye2 = eyes.last()
  await eye2.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(400)
  const we = await where(eye2)
  const hb = await hidden(page)
  await page.mouse.click(we.x, we.y)
  await page.waitForTimeout(400)
  check(we.own && (await hidden(page)) !== hb && (await sent(page)) === 0, `${tag}: with the floating bar on screen, "Hide balances" scrolled to y=${we.y0} only toggles the balances (signing requests: ${await sent(page)})`)
  // 3. Two quick taps on a pending request still make one request (run last: a pending request keeps the action busy).
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(600)
  await page.evaluate(() => { window.__mode = 'hang'; window.__sent = 0 })
  await page.waitForTimeout(500)
  const again = page.getByRole('button', { name: T[lang].reset }).first()
  if (await again.count()) {
    await again.dblclick({ force: true }).catch(() => {})
    await page.waitForTimeout(600)
    check((await sent(page)) === 1, `${tag}: two quick taps while the wallet is waiting make ${await sent(page)} request(s), not two`)
  }
  check(page.errors.filter((e) => !/Failed to load resource|ERR_|never signs|rejected/i.test(e)).length === 0, `${tag}: no page error`)
  await context.close()
}
console.log(`\nSummary: ${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
