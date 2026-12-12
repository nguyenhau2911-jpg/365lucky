// D13: Savings page, working and error states, in a real browser with a stand-in wallet and a stand-in network.
// Nothing real is signed or sent: the wallet refuses, rejects, hangs or returns a made-up hash, and every signing request is counted.
// Usage: PLAYWRIGHT_CORE=... CHROME=... BASE_URL=http://localhost:4180 bun docs/d13/savings.mjs
import { open, goTo, snap, EMPTY_ACCOUNT, browser } from './lib.mjs'

let pass = 0
let fail = 0
const check = (ok, what) => {
  console.log(ok ? 'PASS' : 'FAIL', what)
  if (ok) pass++
  else fail++
}
const real = (page) => page.errors.filter((e) => !/Failed to load resource|ERR_|net::|Failed to fetch|rejected|never signs|NetworkError/i.test(e))
const setMode = (page, mode) => page.evaluate((m) => { window.__mode = m; window.__delay = m === 'reject' ? 900 : 0 }, mode)
const T = { en: { start: /^Start 365-day plan$/i, notStarted: 'Not started', none: 'No history yet', err: 'Could not reach the Arc Testnet network.' }, vi: { start: /^Bắt đầu kế hoạch 365 ngày$/i, notStarted: 'Chưa bắt đầu', none: 'Chưa có lịch sử', err: 'Không kết nối được tới mạng Arc Testnet.' } }

for (const lang of ['en', 'vi']) {
  const t = T[lang]
  console.log(`\n== ${lang}: a wallet that has a plan`)
  let o = await open(lang, { size: '1440x900' })
  await goTo(o.page, lang, 'savings')
  await o.page.waitForTimeout(4000)
  let s = await snap(o.page)
  check(!s.text.includes(t.notStarted) && !s.text.includes(t.err), `${lang}: a wallet with a plan shows no "Not started" chip and no network error`)
  check(s.text.length > 400 && !/\bundefined\b|\bNaN\b|\[object/.test(s.text), `${lang}: the page shows content with no broken text (${s.text.length} characters)`)
  const toggles = o.page.locator('main button[aria-expanded]:not(:has(svg.lucide-wallet))')
  const n = await toggles.count()
  let toggled = 0
  const notToggled = []
  for (let i = 0; i < n; i++) {
    const b = toggles.nth(i)
    const before = await b.getAttribute('aria-expanded')
    await b.click({ timeout: 4000 }).catch(() => {})
    await o.page.waitForTimeout(250)
    const mid = await b.getAttribute('aria-expanded')
    await b.click({ timeout: 4000 }).catch(() => {})
    await o.page.waitForTimeout(250)
    if (before !== mid && (await b.getAttribute('aria-expanded')) === before) toggled++
    else notToggled.push(`#${i} "${((await b.innerText().catch(() => '(gone)')) || (await b.getAttribute('aria-label').catch(() => '')) || '').replace(/\s+/g, ' ').slice(0, 40)}" before=${before} mid=${mid} after=${await b.getAttribute('aria-expanded').catch(() => 'gone')}`)
  }
  if (notToggled.length) console.log('   not toggled: ' + notToggled.join(' ; '))
  check(n >= 3 && toggled === n, `${lang}: ${toggled} of ${n} expandable sections open and close again`)
  // Withdraw opens a confirmation panel with its own "No" button (it is not an open-and-close toggle). Cancel it; never confirm.
  const wd = o.page.locator('main button[aria-expanded]:has(svg.lucide-wallet)').first()
  if ((await wd.count()) && (await wd.isEnabled())) {
    await wd.click()
    await o.page.waitForTimeout(400)
    const panel = o.page.locator('main .inner:has(button.btn-primary)').filter({ has: o.page.locator('button.btn-ghost') }).last()
    const opened = (await wd.getAttribute('aria-expanded')) === 'true' && (await panel.locator('button').count()) === 2
    await panel.locator('button.btn-ghost').click()
    await o.page.waitForTimeout(400)
    check(opened && (await wd.getAttribute('aria-expanded')) === 'false', `${lang}: Withdraw opens a confirmation with two buttons, and "No" closes it again without a signing request`)
  } else check(false, `${lang}: Withdraw button not found or disabled for this wallet`)
  check((await snap(o.page)).sent === 0 && real(o.page).length === 0, `${lang}: no signing request was made and nothing threw ${real(o.page).join(' | ').slice(0, 100)}`)
  await o.context.close()

  console.log(`\n== ${lang}: a wallet with no plan (Start 365-day plan, repeated presses and wallet answers)`)
  for (const mode of ['hang', 'reject', 'ok']) {
    o = await open(lang, { size: '1440x900', account: EMPTY_ACCOUNT })
    await setMode(o.page, mode)
    await goTo(o.page, lang, 'savings')
    await o.page.waitForTimeout(3500)
    s = await snap(o.page)
    const start = o.page.getByRole('button', { name: t.start }).first()
    const has = (await start.count()) > 0
    check(has && s.text.includes(t.notStarted) && !s.text.includes(t.err), `${lang} (${mode}): empty wallet shows "${t.notStarted}" and a Start 365-day plan button, no network error`)
    if (has) {
      await start.dblclick({ delay: 20 }).catch(() => {})
      await start.click({ timeout: 800 }).catch(() => {})
      await o.page.waitForTimeout(2500)
      s = await snap(o.page)
      const enabled = await o.page.getByRole('button', { name: t.start }).first().isEnabled().catch(() => null)
      if (mode === 'reject') check(s.sent === 1, `${lang} (reject): 3 quick presses gave ${s.sent} signing request; the button is ${enabled === null ? 'gone' : enabled ? 'enabled again' : 'disabled'}`)
      else check(s.sent === 1, `${lang} (${mode}): 3 quick presses gave ${s.sent} signing request`)
    }
    check(real(o.page).length === 0, `${lang} (${mode}): no page error ${real(o.page).join(' | ').slice(0, 100)}`)
    await o.context.close()
  }
}

console.log(`\nSummary: ${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
