// D13: storage values the main safety script does not cover on their own: an unknown language alone, an unknown theme alone,
// an empty string, and a very large number for every setting key. All 7 pages must open and nothing may throw.
// Usage: BASE_URL=http://localhost:4180 bun docs/d13/storage-extra.mjs
import { execSync } from 'node:child_process'
import { open, goTo, snap, PAGES, ACCOUNT, browser } from './lib.mjs'
let pass = 0, fail = 0
const check = (ok, what) => { console.log(ok ? 'PASS' : 'FAIL', what)
  if (ok) pass++
  else fail++
}
const real = (page) => page.errors.filter((e) => !/Failed to load resource|ERR_|net::|Failed to fetch/i.test(e))
const keys = [...new Set(execSync("grep -rhoE \"lucky365-[a-z0-9-]+\" src | sort -u", { encoding: 'utf8' }).split('\n').filter(Boolean))].filter((k) => !/^lucky365-(lang|theme|tour-seen)$/.test(k))
async function walk(page, lang) {
  const bad = []
  for (const key of PAGES) {
    try { await goTo(page, lang, key) } catch { bad.push(`${key}(menu missing)`); break }
    await page.waitForTimeout(2200)
    const s = await snap(page)
    if (s.text.length < 120 || /\bundefined\b|\bNaN\b|\[object/.test(s.text)) bad.push(`${key}(${s.text.length} chars)`)
  }
  return bad
}
const cases = [
  ['an unknown language ("xx") alone', { 'lucky365-lang': 'xx' }, (s) => /Savings|Send|Ví|Chuyển/.test(s.text) && ['dark', 'light'].includes(s.theme)],
  ['an unknown theme ("purple") alone', { 'lucky365-theme': 'purple' }, (s) => ['dark', 'light'].includes(s.theme)],
  ['an empty language and theme', { 'lucky365-lang': '', 'lucky365-theme': '' }, (s) => ['dark', 'light'].includes(s.theme)],
  ['a language written as JSON ("{}") and a number as theme', { 'lucky365-lang': '{}', 'lucky365-theme': '12345678901234567890123456789012345678901234567890' }, (s) => ['dark', 'light'].includes(s.theme)],
  ['an unknown currency ("EUR") and hide-balance "maybe"', { 'lucky365-amount-currency': 'EUR', 'lucky365-hide-balance': 'maybe' }, () => true],
]
for (const [what, seed, ok] of cases) {
  const o = await open('en', { seed })
  const s = await snap(o.page)
  const bad = await walk(o.page, 'en')
  check(ok(s) && bad.length === 0 && real(o.page).length === 0, `${what}: all 7 pages open, valid theme "${s.theme}", nothing throws ${bad.join(',')} ${real(o.page).join(' | ').slice(0, 120)}`)
  await o.context.close()
}
// A very large number written into every setting key (a huge value in the wallet-specific keys too).
const big = '9'.repeat(400)
const seed = {}
for (const k of keys) { seed[k] = big; seed[`${k}:${ACCOUNT}`] = big }
const o = await open('en', { seed })
const bad = await walk(o.page, 'en')
check(bad.length === 0 && real(o.page).length === 0, `a 400-digit number in all ${keys.length} keys: all 7 pages open and nothing throws ${bad.join(',')} ${real(o.page).join(' | ').slice(0, 120)}`)
await o.context.close()
console.log(`\nSummary: ${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
