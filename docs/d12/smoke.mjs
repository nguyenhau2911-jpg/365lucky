// D12 smoke test: every setting on the Settings page, in a real browser. Stand-in wallet and network only;
// the wallet refuses to sign and counts the attempts. Nothing is signed or sent.
// Usage: PLAYWRIGHT_CORE=... CHROME=... BASE_URL=http://localhost:4174 bun docs/d12/smoke.mjs
import { open, snap, browser, goTo, L } from './lab.mjs'

let pass = 0
let fail = 0
const check = (ok, what) => {
  console.log(ok ? 'PASS' : 'FAIL', what)
  if (ok) pass++
  else fail++
}
const sw = (page, name) => page.getByRole('switch', { name, exact: true })
const radio = (page, name) => page.getByRole('radio', { name, exact: true })
const heading = (page) => page.evaluate(() => document.querySelector('h1')?.innerText.trim() ?? '')
const bg = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
const reload = async (page, lang) => {
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(2500)
  await goTo(page, lang, 'settings')
}

// ---- 1. Language, appearance, currency: saved, kept after a reload, and followed by the other pages
for (const lang of ['en']) {
  console.log(`\n== Language, appearance and currency (${lang})`)
  const { context, page } = await open(lang)
  const dark = await bg(page)

  await radio(page, 'Tiếng Việt').click()
  await page.waitForTimeout(500)
  let s = await snap(page)
  check(s.keys['lucky365-lang'] === 'vi' && /Cài đặt/.test(await heading(page)), 'Tiếng Việt: saved in lucky365-lang and the page switches language')
  await reload(page, 'vi')
  s = await snap(page)
  check(s.keys['lucky365-lang'] === 'vi' && /Cài đặt/.test(await heading(page)), 'after a reload the language is still Vietnamese')
  const titles = []
  for (const k of ['savings', 'free', 'send', 'rank']) {
    await goTo(page, 'vi', k)
    titles.push(await heading(page))
  }
  check(titles.every((t) => t && !/^(Savings|Splurge|Send|Leaderboard)/i.test(t)), `the other pages follow (${titles.join(' | ')})`)
  await goTo(page, 'vi', 'settings')
  await radio(page, 'English').click()
  await page.waitForTimeout(400)
  check((await snap(page)).keys['lucky365-lang'] === 'en' && /Settings/.test(await heading(page)), 'back to English: saved and applied')

  await radio(page, 'Light').click()
  await page.waitForTimeout(500)
  s = await snap(page)
  check(s.theme === 'light' && s.keys['lucky365-theme'] === 'light' && (await bg(page)) !== dark, 'Light: applied, saved in lucky365-theme, background changed')
  await reload(page, 'en')
  check((await snap(page)).theme === 'light', 'after a reload the theme is still Light')
  const themes = []
  for (const k of ['savings', 'free', 'send', 'rank']) {
    await goTo(page, 'en', k)
    themes.push((await snap(page)).theme)
  }
  check(themes.every((t) => t === 'light'), 'the other pages stay Light')
  await goTo(page, 'en', 'settings')
  await radio(page, 'Dark').click()
  await page.waitForTimeout(300)
  check((await snap(page)).theme === 'dark', 'back to Dark')

  await radio(page, 'VNĐ').click()
  await page.waitForTimeout(300)
  check((await snap(page)).keys['lucky365-amount-currency'] === 'VND', 'VNĐ: saved in lucky365-amount-currency')
  await reload(page, 'en')
  check((await radio(page, 'VNĐ').getAttribute('aria-checked')) === 'true', 'after a reload the currency is still VNĐ')
  await goTo(page, 'en', 'free')
  const vnd = await page.evaluate(() => document.querySelector('#free-amount')?.parentElement?.innerText ?? '')
  check(/VN[ĐD]/i.test(vnd), `the Splurge wallet amount field follows (shows "${vnd.replace(/\s+/g, ' ').trim()}")`)
  await goTo(page, 'en', 'settings')
  await radio(page, 'USDC').click()
  await page.waitForTimeout(300)
  check((await snap(page)).keys['lucky365-amount-currency'] === 'USDC', 'back to USDC: saved')
  check(page.errors.length === 0 && !(await snap(page)).sideways, 'no page error, no sideways scroll')
  await context.close()
}

// ---- 2. Switches, hide-balance eye, profile
{
  console.log('\n== Switches, hide balance and profile (en)')
  const { context, page } = await open('en')
  let s = await snap(page)

  await sw(page, 'Daily draw reminder').click()
  await page.waitForTimeout(500)
  s = await snap(page)
  check(s.keys['lucky365-daily-reminder'] === '1' && (await sw(page, 'Daily draw reminder').getAttribute('aria-checked')) === 'true', 'Daily draw reminder: on, saved as 1')
  await sw(page, 'Keep notifications longer').click()
  await page.waitForTimeout(300)
  check((await snap(page)).keys['lucky365-long-toasts'] === '1', 'Keep notifications longer: on, saved as 1')
  await reload(page, 'en')
  check((await sw(page, 'Daily draw reminder').getAttribute('aria-checked')) === 'true' && (await sw(page, 'Keep notifications longer').getAttribute('aria-checked')) === 'true', 'after a reload both switches are still on')
  await sw(page, 'Daily draw reminder').click()
  await sw(page, 'Keep notifications longer').click()
  await page.waitForTimeout(400)
  s = await snap(page)
  check(s.keys['lucky365-daily-reminder'] === '0' && s.keys['lucky365-long-toasts'] !== '1', 'both switched off again and saved')

  const before = (await snap(page)).sent
  await sw(page, 'Reset draw turn').click()
  await page.waitForTimeout(2500)
  s = await snap(page)
  check(s.sent === before + 1 && (await sw(page, 'Reset draw turn').getAttribute('aria-checked')) === 'false', `Reset draw turn: asks the wallet once (refused by the stand-in), stays off (signing attempts: ${s.sent})`)

  await page.getByRole('button', { name: 'Hide balances' }).last().click()
  await page.waitForTimeout(400)
  s = await snap(page)
  const walletCard = await page.evaluate(() => document.querySelector('.card-hero')?.innerText.replace(/\s+/g, ' ') ?? '')
  check(s.keys['lucky365-hide-balance'] === '1' && /•/.test(walletCard) && !/USDC\b.*\d{3},\d{4}/.test(walletCard), 'Hide balances (eye in the Wallet card): balance masked, saved as 1')
  await goTo(page, 'en', 'free')
  const hero = await page.evaluate(() => document.querySelector('.splurge-hero')?.innerText.replace(/\s+/g, ' ') ?? '')
  check(/•/.test(hero), 'the Splurge wallet balance is masked too')
  await reload(page, 'en')
  check((await snap(page)).keys['lucky365-hide-balance'] === '1', 'after a reload balances are still hidden')
  await page.getByRole('button', { name: 'Show balances' }).last().click()
  await page.waitForTimeout(300)
  check((await snap(page)).keys['lucky365-hide-balance'] !== '1', 'Show balances: balances visible again')

  await page.getByRole('button', { name: /Edit/ }).first().click()
  await page.locator('#profile-name').fill('Lucky Tester')
  await page.getByRole('button', { name: 'Save profile' }).click()
  await page.waitForTimeout(600)
  s = await snap(page)
  const pk = Object.keys(s.keys).find((k) => k.startsWith('lucky365-profile'))
  check(Boolean(pk) && /Lucky Tester/.test(s.keys[pk]), `Profile saved in ${pk ?? 'no key'}`)
  await reload(page, 'en')
  check(/Lucky Tester/.test((await snap(page)).text), 'after a reload the profile name is shown')
  await page.getByRole('button', { name: /Edit/ }).first().click()
  await page.getByRole('button', { name: 'Delete profile' }).click()
  await page.getByRole('button', { name: 'Tap again to delete the profile' }).click()
  await page.waitForTimeout(600)
  s = await snap(page)
  check(!Object.keys(s.keys).some((k) => k.startsWith('lucky365-profile') && /Lucky Tester/.test(s.keys[k])), 'Profile deleted: the stored profile is gone')
  check(page.errors.length === 0 && !s.sideways, 'no page error, no sideways scroll')
  await context.close()
}

// ---- 3. Mascot, backup, calendar reminder, guide
{
  console.log('\n== Mascot, backup, calendar reminder and guide (en)')
  const { context, page } = await open('en')
  await sw(page, 'Piggy mascot').click()
  await page.waitForTimeout(500)
  let s = await snap(page)
  const prefs = () => JSON.parse(s.keys['lucky365-mascot-prefs'] ?? '{}')
  check(prefs().enabled === true && (await page.getByRole('radiogroup', { name: 'Piggy tone' }).count()) === 1, 'Piggy mascot on: saved, tone and frequency choices appear')
  await page.getByRole('radiogroup', { name: 'Piggy tone' }).getByRole('radio').nth(1).click()
  await page.getByRole('radiogroup', { name: 'How often' }).getByRole('radio').nth(0).click()
  await page.waitForTimeout(400)
  s = await snap(page)
  check(prefs().tone !== 'fun' && Boolean(prefs().frequency), `tone and frequency saved (${JSON.stringify(prefs())})`)
  await reload(page, 'en')
  s = await snap(page)
  check(prefs().enabled === true && (await page.getByRole('radiogroup', { name: 'Piggy tone' }).count()) === 1, 'after a reload the mascot choices are kept')
  await sw(page, 'Piggy mascot').click()
  await page.waitForTimeout(400)
  s = await snap(page)
  check(prefs().enabled === false && (await page.getByRole('radiogroup', { name: 'Piggy tone' }).count()) === 0, 'Piggy mascot off: choices hidden, saved')

  await page.getByRole('button', { name: 'Export backup file' }).click()
  await page.waitForTimeout(600)
  check(/no secret code to back up/i.test((await snap(page)).text), 'Export backup with nothing to export: shows the "no secret code yet" notice')
  await page.locator('input[type=time]').fill('07:30')
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), page.getByRole('button', { name: 'Download reminder (.ics)' }).click()])
  s = await snap(page)
  check(download.suggestedFilename() === '365lucky-reminder.ics' && s.keys['lucky365-reminder-time'] === '07:30', `Calendar reminder: downloads ${download.suggestedFilename()}, time 07:30 saved`)
  await page.getByRole('button', { name: 'Replay the guide' }).click()
  await page.waitForTimeout(800)
  check((await page.getByRole('dialog').count()) >= 1, 'Replay the guide opens the guide')
  check(page.errors.length === 0 && !(await snap(page)).sideways, 'no page error, no sideways scroll')
  await context.close()
}

// ---- 4. Wallet states
{
  console.log('\n== Wallet states (en)')
  const off = await open('en', { connect: false })
  const t0 = (await snap(off.page)).text
  const dis = await off.page.getByRole('button', { name: 'Disconnect wallet' }).isDisabled()
  const ex = await off.page.getByRole('button', { name: 'Export backup file' }).isDisabled()
  check(/Not connected/.test(t0) && /Connect a wallet to make a profile/.test(t0) && dis && ex, 'not connected: Wallet card says Not connected, profile asks to connect, Disconnect and Export are disabled')
  check(!(await snap(off.page)).sideways && off.page.errors.length === 0, 'not connected: no page error, no sideways scroll')
  await off.context.close()

  const on = await open('en')
  const t1 = (await snap(on.page)).text
  check(/0xe9Df\.\.\.525a/.test(t1) && !(await on.page.getByRole('button', { name: 'Disconnect wallet' }).isDisabled()), 'connected: address shown, Disconnect enabled')
  await on.page.getByRole('button', { name: 'Disconnect wallet' }).click()
  await on.page.waitForTimeout(1500)
  const t2 = (await snap(on.page)).text
  check(/Not connected/.test(t2) && (await on.page.getByRole('button', { name: 'Disconnect wallet' }).isDisabled()), 'Disconnect wallet: the page goes back to Not connected')
  check((await snap(on.page)).sent === 0, 'signing attempts for the whole wallet test: 0')
  await on.context.close()
}

console.log(`\nSummary: ${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
