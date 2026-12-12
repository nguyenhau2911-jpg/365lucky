// D13 wallet, transaction, network and storage safety checks. Real browser, stand-in wallet and network. Nothing is signed or sent:
// the wallet refuses, rejects, hangs, or returns a made-up hash that never reaches the chain; every signing request is counted.
// Usage: PLAYWRIGHT_CORE=... CHROME=... BASE_URL=http://127.0.0.1:4180 bun docs/d13/safety.mjs     Options: ONLY=a,b (section names)
import { execSync } from 'node:child_process'
import { open, goTo, snap, PAGES, ACCOUNT, EMPTY_ACCOUNT, browser } from './lib.mjs'

let pass = 0
let fail = 0
const check = (ok, what) => {
  console.log(ok ? 'PASS' : 'FAIL', what)
  if (ok) pass++
  else fail++
}
const only = (process.env.ONLY ?? '').split(',').filter(Boolean)
const run = (name) => only.length === 0 || only.includes(name)
// Errors that are expected when the stand-in network is cut off or the wallet refuses.
const real = (page) => page.errors.filter((e) => !/Failed to load resource|ERR_|net::|Failed to fetch|rejected|never signs|NetworkError/i.test(e))
const setMode = (page, mode) => page.evaluate((m) => { window.__mode = m; window.__delay = m === 'reject' ? 900 : 0 }, mode)
const primary = (page) => page.locator('.splurge-action button.btn-primary:visible').last()
const RECIPIENT = '0x1111111111111111111111111111111111111111'

/** Walks all 7 pages and reports pages that failed to show anything or threw. */
async function walk(page, lang) {
  const bad = []
  for (const key of PAGES) {
    await goTo(page, lang, key)
    await page.waitForTimeout(2500)
    const s = await snap(page)
    if (s.text.length < 120 || /\bundefined\b|\bNaN\b|\[object/.test(s.text)) bad.push(`${key}(${s.text.length} chars)`)
  }
  return bad
}

if (run('wallet')) {
  console.log('\n== No wallet, empty wallet')
  let o = await open('en', { connect: false })
  let bad = await walk(o.page, 'en')
  check(bad.length === 0 && real(o.page).length === 0, `not connected: all 7 pages show content and nothing throws ${bad.join(',')} ${real(o.page).join(' | ').slice(0, 120)}`)
  await o.context.close()
  o = await open('en', { account: EMPTY_ACCOUNT })
  bad = await walk(o.page, 'en')
  check(bad.length === 0 && real(o.page).length === 0, `a wallet with no history: all 7 pages show content and nothing throws ${bad.join(',')} ${real(o.page).join(' | ').slice(0, 120)}`)
  await o.context.close()
}

/** Fills the Send form, goes to the review step and returns the sign button. */
async function sendToReview(page) {
  await goTo(page, 'en', 'send')
  await page.waitForTimeout(2500)
  await page.locator('#send-to').fill(RECIPIENT)
  await page.locator('#send-amount').fill('0.5')
  await page.waitForTimeout(500)
  await primary(page).click()
  await page.waitForTimeout(2500)
  return primary(page)
}

if (run('tx')) {
  console.log('\n== Send money: pressing the button more than once, and wallet answers')
  for (const mode of ['hang', 'reject', 'ok']) {
    const { context, page } = await open('en', {})
    await setMode(page, mode)
    const sign = await sendToReview(page)
    const label = (await sign.innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 30)
    await sign.dblclick({ delay: 20 }).catch(() => {})
    await sign.click({ timeout: 800 }).catch(() => {})
    await page.waitForTimeout(2500)
    let s = await snap(page)
    const stillEnabled = await primary(page).isEnabled().catch(() => false)
    if (mode === 'hang') check(s.sent === 1, `send, wallet never answers: 3 quick presses gave ${s.sent} signing request (button "${label}"); the button is ${stillEnabled ? 'enabled' : 'disabled while waiting'}`)
    if (mode === 'ok') check(s.sent === 1, `send, wallet returns a hash that never confirms: 3 quick presses gave ${s.sent} signing request; the button is ${stillEnabled ? 'enabled' : 'disabled while processing'}`)
    if (mode === 'reject') {
      check(s.sent === 1 && stillEnabled, `send, wallet rejects: ${s.sent} signing request, the button is enabled again (${stillEnabled})`)
      // After a rejection the page goes back to the form step ("Review transfer"); the person reviews again, then signs again.
      const back = (await primary(page).innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
      await primary(page).click().catch(() => {})
      await page.waitForTimeout(1500)
      const mid = (await snap(page)).sent
      const again = (await primary(page).innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
      await primary(page).click().catch(() => {})
      await page.waitForTimeout(1800)
      check(mid === 1 && (await snap(page)).sent === 2, `send, after a rejection: the page returns to "${back}" and sends nothing by itself (${mid} request); reviewing again and pressing "${again}" asks the wallet once more (2 requests in all)`)
    }
    check(real(page).length === 0, `send (${mode}): no page error ${real(page).join(' | ').slice(0, 120)}`)
    await context.close()
  }
  console.log('\n== Splurge wallet: pressing the button more than once, and wallet answers')
  for (const mode of ['hang', 'reject']) {
    const { context, page } = await open('en', {})
    await setMode(page, mode)
    await goTo(page, 'en', 'free')
    await page.waitForTimeout(2500)
    await page.locator('#free-amount').fill('1')
    await page.waitForTimeout(1500)
    const btn = primary(page)
    const label = (await btn.innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 40)
    await btn.dblclick({ delay: 20 }).catch(() => {})
    await btn.click({ timeout: 800 }).catch(() => {})
    await page.waitForTimeout(2500)
    const s = await snap(page)
    const enabled = await primary(page).isEnabled().catch(() => false)
    if (mode === 'hang') check(s.sent === 1, `splurge deposit, wallet never answers: 3 quick presses on "${label}" gave ${s.sent} signing request; button ${enabled ? 'enabled' : 'disabled'}`)
    else check(s.sent === 1 && enabled, `splurge deposit, wallet rejects: ${s.sent} request, button enabled again (${enabled}), "${/rejected|declined|cancel|stopped in your wallet|you stopped/i.test(s.text) ? 'a rejected notice is shown' : 'no rejected notice found'}"`)
    check(real(context.pages()[0]).length === 0, `splurge (${mode}): no page error`)
    await context.close()
  }
}

if (run('network')) {
  console.log('\n== Network cut off and network slow')
  let o = await open('en', { rpc: 'abort' })
  let bad = await walk(o.page, 'en')
  check(bad.length === 0 && real(o.page).length === 0, `network cut off: all 7 pages still show content and nothing throws ${bad.join(',')} ${real(o.page).join(' | ').slice(0, 160)}`)
  await o.context.close()
  o = await open('en', { rpc: 5000 })
  const t0 = Date.now()
  await goTo(o.page, 'en', 'savings')
  const early = await snap(o.page)
  check(early.text.length > 120, `slow network (5 s per answer): the Savings page shows content straight away (${early.text.length} characters after ${Date.now() - t0} ms)`)
  bad = await walk(o.page, 'en')
  check(bad.length === 0 && real(o.page).length === 0, `slow network: all 7 pages show content and nothing throws ${bad.join(',')}`)
  await o.context.close()
}

if (run('storage')) {
  console.log('\n== Broken data in browser storage')
  const keys = [...new Set(execSync("grep -rhoE \"lucky365-[a-z0-9-]+\" src | sort -u", { encoding: 'utf8' }).split('\n').filter(Boolean))].filter((k) => !/^lucky365-(lang|theme|tour-seen)$/.test(k))
  console.log(`   ${keys.length} storage keys found in the code`)
  const variants = { 'not json {{{': 'text that is not JSON', '{"v":999,"draws":"x","goals":7}': 'JSON of the wrong shape', '[1,"a",null]': 'an array of junk', 'null': 'null', ['9'.repeat(40)]: 'a huge number' }
  for (const [value, what] of Object.entries(variants)) {
    const seed = {}
    for (const k of keys) { seed[k] = value; seed[`${k}:${ACCOUNT}`] = value; seed[`${k}:${ACCOUNT.toLowerCase()}`] = value }
    const o = await open('en', { seed })
    const bad = await walk(o.page, 'en')
    check(bad.length === 0 && real(o.page).length === 0, `storage holds ${what}: all 7 pages open and nothing throws ${bad.join(',')} ${real(o.page).join(' | ').slice(0, 160)}`)
    await o.context.close()
  }
  const o = await open('en', { seed: { 'lucky365-lang': 'xx', 'lucky365-theme': 'purple' } })
  const s = await snap(o.page)
  check(['dark', 'light'].includes(s.theme) && /Savings|Send/.test(s.text), `an unknown language ("xx") and theme ("purple") fall back to a valid language and theme (theme ${s.theme})`)
  await o.context.close()
}

if (run('sync')) {
  console.log('\n== Settings follow you across all pages')
  const o = await open('vi', { theme: 'light', seed: { 'lucky365-amount-currency': 'VND', 'lucky365-hide-balance': '1' } })
  const rows = []
  for (const key of PAGES) {
    await goTo(o.page, 'vi', key)
    await o.page.waitForTimeout(2200)
    const s = await snap(o.page)
    rows.push({ key, theme: s.theme, masked: /\u2022{3,}/.test(s.text), vnd: /VN[DĐ]/.test(s.text) })
  }
  check(rows.every((r) => r.theme === 'light'), 'light theme on all 7 pages')
  check(rows.filter((r) => ['savings', 'free', 'send', 'settings'].includes(r.key)).every((r) => r.masked), `hidden balances are masked on Savings, Splurge, Send and Settings (${rows.map((r) => r.key + ':' + (r.masked ? 'masked' : 'shown')).join(' ')})`)
  check(rows.find((r) => r.key === 'free').vnd, 'VND currency shows on the Splurge wallet page')
  await o.page.reload()
  await o.page.waitForTimeout(2500)
  await goTo(o.page, 'vi', 'free')
  const s2 = await snap(o.page)
  check(s2.theme === 'light' && s2.keys['lucky365-hide-balance'] === '1' && s2.keys['lucky365-amount-currency'] === 'VND', 'after a reload the theme, currency and hide-balance setting are still there')
  check(real(o.page).length === 0, `no page error ${real(o.page).join(' | ').slice(0, 120)}`)
  await o.context.close()
}

console.log(`\nSummary: ${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
