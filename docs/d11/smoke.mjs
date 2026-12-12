// D11 final smoke test: the Leaderboard buttons and the "Your rank" card, in a real browser.
// Stand-in wallet and stand-in network only. The wallet refuses to sign and counts the attempts (window.__sent);
// the network answers the block number and the event logs from the lab settings in `ctl`. Board data is lab data
// written into this browser's storage. Nothing real is signed or sent.
// Usage: PLAYWRIGHT_CORE=... CHROME=... BASE_URL=http://localhost:4174 bun docs/d11/smoke.mjs
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:4174'
const ACCOUNT = '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const SAVINGS = '0x9d76a8e714eaab0cb5eb2bd75c398cc0ebc5a206'
const HEAD = 1_000_000
const DAY = 86_400
const L = {
  en: { rank: 'Leaderboard', menu: 'Main menu', refresh: 'Refresh', retry: 'Try again', hide: 'Hide me from the leaderboard', cta: "Draw today's number", savings: '365 savings wallet' },
  vi: { rank: 'Xếp hạng', menu: 'Menu chính', refresh: 'Làm mới', retry: 'Thử lại', hide: 'Ẩn tôi khỏi bảng xếp hạng', cta: 'Quay số hôm nay', savings: 'Ví tiết kiệm 365' },
}
const addr = (i) => '0x' + (i + 1).toString(16).padStart(40, 'a')
const STREAKS = [41, 33, 33, 28, 21, 21, 21, 17, 12, 9, 6, 4, 2, 1]
const people = (me) => STREAKS.map((n, i) => ({ addr: addr(i), n })).concat(me === null ? [] : [{ addr: ACCOUNT, n: me }])
function draws(list) {
  const now = Math.floor(Date.now() / 1000)
  return list.flatMap((p) => Array.from({ length: p.n }, (_, k) => ({ u: p.addr, p: 1, i: k, b: HEAD - 100 - k, t: now - k * DAY - 60 })))
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const real = (body) => fetch('https://rpc.testnet.arc.io', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json())

let pass = 0
let fail = 0
const check = (ok, what) => {
  console.log(ok ? 'PASS' : 'FAIL', what)
  if (ok) pass++
  else fail++
}

/** Lab settings for the stand-in network; the tests change them while the page is open. */
const newCtl = () => ({ head: HEAD, logs: 'ok', logDelay: 0, blockDelay: 0, logCalls: 0, blockCalls: 0 })

const provider = ({ account }) => {
  window.__sent = 0
  window.ethereum = {
    isMetaMask: true,
    request: async ({ method, params }) => {
      if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [account]
      if (method === 'eth_chainId') return '0x4cef52'
      if (method === 'wallet_switchEthereumChain') return null
      if (method === 'eth_sendTransaction') {
        window.__sent++
        throw new Error('stand-in wallet: never signs')
      }
      if (method.startsWith('personal_sign') || method.startsWith('eth_sign')) throw new Error('never signs')
      const res = await fetch('https://rpc.testnet.arc.io', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params ?? [] }) })
      const json = await res.json()
      if (json.error) throw new Error(json.error.message)
      return json.result
    },
    on() {},
    removeListener() {},
  }
}

const handle = (ctl) => async (route) => {
  let body
  try {
    body = JSON.parse(route.request().postData() ?? '')
  } catch {
    return route.continue()
  }
  const items = Array.isArray(body) ? body : [body]
  const out = await Promise.all(
    items.map(async (item) => {
      if (item.method === 'eth_blockNumber') {
        ctl.blockCalls++
        if (ctl.blockDelay) await sleep(ctl.blockDelay)
        return { jsonrpc: '2.0', id: item.id, result: '0x' + ctl.head.toString(16) }
      }
      if (item.method === 'eth_getLogs') {
        ctl.logCalls++
        if (ctl.logDelay) await sleep(ctl.logDelay)
        if (ctl.logs === 'error') return { jsonrpc: '2.0', id: item.id, error: { code: -32000, message: 'lab: the node is not answering' } }
        return { jsonrpc: '2.0', id: item.id, result: [] }
      }
      return null
    }),
  )
  if (out.every((o) => o === null)) return route.continue()
  const rest = items.filter((_, i) => out[i] === null)
  const res = rest.length ? await real(rest.length === 1 && !Array.isArray(body) ? rest[0] : rest) : []
  const arr = Array.isArray(res) ? res : [res]
  let k = 0
  const merged = items.map((_, i) => out[i] ?? arr[k++])
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Array.isArray(body) ? merged : merged[0]) })
}

const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
const sizeOf = { desktop: [1440, 900], phone: [390, 844] }

/** Opens the Leaderboard with a stand-in wallet (or none) and lab board data. */
async function open(lang, o = {}) {
  const [w, h] = sizeOf[o.size ?? 'desktop']
  const ctl = { ...newCtl(), ...(o.ctl ?? {}) }
  const context = await browser.newContext({ viewport: { width: w, height: h }, locale: lang === 'vi' ? 'vi-VN' : 'en-US' })
  await context.addInitScript(provider, { account: ACCOUNT })
  const cache = o.people ? { v: 1, lastBlock: HEAD - (o.behind ?? 0), updatedAt: Date.now() - 600_000, draws: draws(o.people) } : null
  await context.addInitScript(({ lang, cache, hide, hideBalance, account, saved }) => {
    if (sessionStorage.getItem('smoke-init')) return
    sessionStorage.setItem('smoke-init', '1')
    localStorage.setItem('lucky365-lang', lang)
    localStorage.setItem('lucky365-theme', 'dark')
    localStorage.setItem('lucky365-tour-seen', '1')
    localStorage.setItem('lucky365-mascot-prefs', JSON.stringify({ enabled: false, tone: 'fun', frequency: 'rare' }))
    if (cache) localStorage.setItem(`lucky365-board:${saved}`, JSON.stringify(cache))
    if (hide) localStorage.setItem(`lucky365-hide-board:${account}`, '1')
    if (hideBalance) localStorage.setItem('lucky365-hide-balance', '1')
  }, { lang, cache, hide: o.hide, hideBalance: o.hideBalance, account: ACCOUNT, saved: SAVINGS })
  await context.route('https://rpc.testnet.arc.io/**', handle(ctl))
  await context.route('https://rpc.testnet.arc.io', handle(ctl))
  const page = await context.newPage()
  page.errors = []
  page.on('pageerror', (e) => page.errors.push(String(e).slice(0, 160)))
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(1500)
  if (o.connect !== false) {
    await page.getByRole('button', { name: /Connect Wallet/i }).first().click({ timeout: 20000 })
    await page.getByText('Browser Wallet').click({ timeout: 20000 })
    await page.waitForTimeout(2000)
  }
  await goTo(page, lang, 'rank')
  await page.waitForTimeout(o.settle ?? 1200)
  return { context, page, ctl }
}

async function goTo(page, lang, key) {
  if (page.viewportSize().width < 640) await page.getByRole('button', { name: L[lang].menu }).first().click()
  await page.getByRole('button', { name: L[lang][key] }).first().click()
  await page.waitForTimeout(800)
}

/** What the page shows right now. */
const snap = (page) =>
  page.evaluate(() => {
    const hero = document.querySelector('.splurge-hero')
    const rows = [...document.querySelectorAll('ol[aria-label] > li')]
    return {
      rows: rows.length,
      mine: rows.filter((li) => li.querySelector('.chip-mint')).length,
      hero: hero?.innerText.replace(/\s+/g, ' ').trim() ?? '',
      // The page also has an empty, always-present live region for toasts; only a notice with text counts.
      status: [...document.querySelectorAll('[role=status]')].map((e) => e.innerText.replace(/\s+/g, ' ').trim()).find(Boolean) ?? null,
      alert: document.querySelector('[role=alert]')?.innerText.replace(/\s+/g, ' ').trim() ?? null,
      sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
      sent: window.__sent ?? 0,
    }
  })

// ---- 1. Refresh and Try again --------------------------------------------------------------------------------
for (const lang of ['en', 'vi']) {
  console.log(`\n== Refresh (${lang}, desktop)`)
  const { context, page, ctl } = await open(lang, { people: people(21) })
  const before = await snap(page)
  check(before.rows === 15 && before.mine === 1, `board shows 15 people and your row once (${before.rows} rows, ${before.mine} mine)`)
  const btn = page.getByRole('button', { name: L[lang].refresh })
  const calls0 = ctl.logCalls
  ctl.head = HEAD + 3000
  ctl.logDelay = 1500
  await btn.click()
  await page.waitForTimeout(500)
  const during = await snap(page)
  check(await btn.isDisabled(), 'Refresh is disabled while the board is being read')
  check(during.status !== null, `a progress notice is shown while reading ("${(during.status ?? '').slice(0, 50)}")`)
  await page.waitForTimeout(3000)
  const after = await snap(page)
  check(!(await btn.isDisabled()) && after.status === null, 'Refresh is enabled again and the notice is gone when the read ends')
  check(ctl.logCalls > calls0, `the event log was read again (${ctl.logCalls - calls0} new request(s))`)
  check(after.rows === 15 && after.mine === 1 && after.hero === before.hero && !after.alert, 'same 15 rows, same Your rank card, no error')
  check(page.errors.length === 0 && !after.sideways, 'no page error, no sideways scroll')
  await context.close()
}

for (const lang of ['en', 'vi']) {
  console.log(`\n== Try again (${lang}, desktop) and the draw button on the empty board`)
  const { context, page, ctl } = await open(lang, { ctl: { logs: 'error' }, settle: 2500 })
  let s = await snap(page)
  check(s.alert !== null && s.rows === 0, 'the network fails: the error notice shows and no rows')
  const retry = page.getByRole('button', { name: L[lang].retry })
  let calls = ctl.logCalls
  await retry.click()
  await page.waitForTimeout(2500)
  s = await snap(page)
  check(ctl.logCalls > calls && s.alert !== null, `Try again reads again and, with the network still failing, shows the error again (+${ctl.logCalls - calls} request(s))`)
  ctl.logs = 'ok'
  calls = ctl.logCalls
  await page.getByRole('button', { name: L[lang].retry }).click()
  await page.waitForTimeout(2500)
  s = await snap(page)
  check(ctl.logCalls > calls && s.alert === null, 'once the network answers, Try again clears the error')
  const cta = page.getByRole('button', { name: L[lang].cta })
  check((await cta.count()) === 1, 'the empty board offers the draw button')
  await cta.click()
  await page.waitForTimeout(1500)
  const h1 = await page.locator('main h1').first().innerText()
  s = await snap(page)
  check(h1.includes(L[lang].savings) && s.sent === 0, `the draw button opens the savings page ("${h1.trim()}"); signing attempts: ${s.sent}`)
  await context.close()
}

// ---- 2. The draw button, followed through on the savings page (the wallet refuses every signature) ---------------
{
  console.log('\n== Savings draw flow with the refusing wallet (en)')
  const { context, page } = await open('en', { people: [], settle: 1500 })
  await page.getByRole('button', { name: L.en.cta }).click()
  await page.waitForTimeout(3500)
  const names = async () => (await page.locator('main button:visible').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean)
  console.log('   buttons on the savings page:', JSON.stringify((await names()).slice(0, 10)))
  const spin = page.locator('main button:visible', { hasText: /^\s*(Draw|Start|Quay)/i }).first()
  if ((await spin.count()) === 0) {
    console.log('   NOTE this test wallet has no draw available right now (plan state), so there is no spin button to press.')
  } else {
    await spin.click()
    await page.waitForTimeout(1500)
    console.log('   after pressing it:', JSON.stringify((await names()).slice(0, 10)))
    const stop = page.locator('main button:visible', { hasText: /^\s*(Stop|Dừng)/i }).first()
    if ((await stop.count()) > 0) {
      await stop.click()
      await page.waitForTimeout(3000)
      const s = await snap(page)
      check(s.sent >= 1, `Stop asked the wallet to sign (${s.sent} attempt) and the stand-in wallet refused, so nothing was sent`)
    }
  }
  check(page.errors.length === 0, 'no page error on the savings page')
  await context.close()
}

// ---- 3. The hide switch ----------------------------------------------------------------------------------------
for (const [lang, size] of [['en', 'desktop'], ['vi', 'desktop'], ['en', 'phone']]) {
  console.log(`\n== Hide-me switch (${lang}, ${size})`)
  const { context, page } = await open(lang, { people: people(21), size })
  const key = (p) => p.evaluate((a) => localStorage.getItem(`lucky365-hide-board:${a}`), ACCOUNT)
  const sw = page.getByRole('switch', { name: L[lang].hide })
  let s = await snap(page)
  check(s.rows === 15 && s.mine === 1 && (await sw.getAttribute('aria-checked')) === 'false' && (await key(page)) === null, 'before: 15 rows, you are listed, switch off, nothing stored')
  await sw.click()
  await page.waitForTimeout(600)
  s = await snap(page)
  check(s.rows === 14 && s.mine === 0 && (await sw.getAttribute('aria-checked')) === 'true' && (await key(page)) === '1', 'on: you leave the list (14 rows), the switch is on, the setting is stored')
  check(/hidden from the board|ẩn khỏi bảng/i.test(s.hero) && !/#\d/.test(s.hero), `the Your rank card shows the hidden notice and no rank ("${s.hero.slice(0, 90)}")`)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(2500)
  await goTo(page, lang, 'rank')
  await page.waitForTimeout(1000)
  s = await snap(page)
  check(s.rows === 14 && (await key(page)) === '1', 'after a reload the setting is kept (still 14 rows)')
  await page.getByRole('switch', { name: L[lang].hide }).click()
  await page.waitForTimeout(600)
  s = await snap(page)
  check(s.rows === 15 && s.mine === 1 && (await key(page)) === null, 'off again: you are back (15 rows) and the stored setting is removed')
  check(page.errors.length === 0 && !s.sideways, 'no page error, no sideways scroll')
  await context.close()
}

// ---- 4. The Your rank card in every state --------------------------------------------------------------------
const HIDDEN = { en: /hidden from the board/i, vi: /ẩn khỏi bảng/i }
const NOT_LISTED = { en: /not on the board/i, vi: /chưa có trong bảng/i }
const CONNECT = { en: /Connect a wallet/i, vi: /Kết nối ví/i }
for (const lang of ['en', 'vi']) {
  console.log(`\n== Your rank card (${lang})`)
  let r = await open(lang, { people: people(21) })
  let s = await snap(r.page)
  check(/#5\b/.test(s.hero) && /21/.test(s.hero), `ranked user: #5 with 21 days ("${s.hero.slice(0, 70)}")`)
  await r.context.close()

  r = await open(lang, { people: people(null) })
  s = await snap(r.page)
  check(/\u2014/.test(s.hero) && NOT_LISTED[lang].test(s.hero) && !/#\d/.test(s.hero), `unranked user: dash and the "not on the board" notice ("${s.hero.slice(0, 70)}")`)
  await r.context.close()

  r = await open(lang, { people: people(null).slice(0, 0) })
  s = await snap(r.page)
  check(/\u2014/.test(s.hero) && s.rows === 0 && !/#\d/.test(s.hero), `empty board: dash and no rank ("${s.hero.slice(0, 70)}")`)
  await r.context.close()

  r = await open(lang, { ctl: { blockDelay: 30000 }, settle: 1500 })
  s = await snap(r.page)
  check(/\u2026/.test(s.hero) && !/#\d/.test(s.hero), `loading: placeholders instead of numbers ("${s.hero.slice(0, 70)}")`)
  await r.context.close()

  r = await open(lang, { ctl: { logs: 'error' }, settle: 2500 })
  s = await snap(r.page)
  check(/\u2014/.test(s.hero) && s.alert !== null && !/#\d/.test(s.hero), `error: dash in the card and the error notice in the list ("${s.hero.slice(0, 50)}")`)
  await r.context.close()

  r = await open(lang, { people: people(21), hide: true })
  s = await snap(r.page)
  check(HIDDEN[lang].test(s.hero) && !/#\d/.test(s.hero) && s.mine === 0, `hidden: the card explains you are hidden and shows no rank ("${s.hero.slice(0, 70)}")`)
  await r.context.close()

  r = await open(lang, { people: people(null), connect: false })
  s = await snap(r.page)
  check(CONNECT[lang].test(s.hero), `no wallet: the card asks you to connect ("${s.hero.slice(0, 70)}")`)
  await r.context.close()

  r = await open(lang, { people: people(21), hideBalance: true })
  s = await snap(r.page)
  check(/#5\b/.test(s.hero) && !/\u2022/.test(s.hero), 'the global hide-balance setting on: the rank card is not masked (it shows days, not money)')
  await r.context.close()
}

await browser.close()
console.log(`\nSummary: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
