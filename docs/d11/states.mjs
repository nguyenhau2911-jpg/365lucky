// D11: the Leaderboard page in each state, in a real browser, with a stand-in wallet and a stand-in network.
// Nothing real is signed or sent. The board's data is LAB data: made-up draws written into this browser's storage (the same
// place the app keeps what it has read), with the network's block number pinned so the app does not scan the chain.
// The "real" scenario uses no stand-in data and reads the real Arc Testnet logs.
// Usage: PLAYWRIGHT_CORE=... CHROME=... BASE_URL=http://localhost:4174 OUT=docs/d11/states bun docs/d11/states.mjs
// Options: SCEN=a,b  SIZES=1440x900,390x844  THEMES=dark  LANGS=vi  NO_SHOT=1  FULL=1
import { mkdirSync } from 'node:fs'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:4174'
const OUT = process.env.OUT ?? 'docs/d11/states'
const ACCOUNT = '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const SAVINGS = '0x9d76a8e714eaab0cb5eb2bd75c398cc0ebc5a206'
const SIZES = (process.env.SIZES ?? '1440x900,390x844').split(',').map((s) => s.split('x').map(Number))
const THEMES = (process.env.THEMES ?? 'dark').split(',')
const LANGS = (process.env.LANGS ?? 'vi').split(',')
const NAV = { vi: { rank: 'Xếp hạng', menu: 'Menu chính' }, en: { rank: 'Leaderboard', menu: 'Main menu' } }
const HEAD = 1_000_000
const DAY = 86_400

const addr = (i) => '0x' + (i + 1).toString(16).padStart(40, 'a')
/** Lab draws: each person drew once a day for the last n days (so the streak is n and the plan progress n/365). */
function makeDraws(people) {
  const nowSec = Math.floor(Date.now() / 1000)
  const draws = []
  for (const p of people) for (let k = 0; k < p.n; k++) draws.push({ u: p.addr, p: 1, i: k, b: HEAD - 100 - k, t: nowSec - k * DAY - 60 })
  return draws
}
const STREAKS = [41, 33, 33, 28, 21, 21, 21, 17, 12, 9, 6, 4, 2, 1]
const seededPeople = (me) => STREAKS.map((n, i) => ({ addr: addr(i), n })).concat(me === null ? [] : [{ addr: ACCOUNT, n: me }])
const manyPeople = () => Array.from({ length: 60 }, (_, i) => ({ addr: addr(i), n: 60 - i })).concat([{ addr: ACCOUNT, n: 3 }])

const SCENARIOS = {
  disconnected: { connect: false, people: seededPeople(null) },
  seeded: { people: seededPeople(21) },
  'me-top': { people: seededPeople(60) },
  'me-below': { people: manyPeople() },
  'not-listed': { people: seededPeople(null) },
  'metric-progress': { people: seededPeople(21), tab: 1 },
  'metric-days': { people: seededPeople(21), tab: 2 },
  'window-week': { people: seededPeople(21), win: 0 },
  hidden: { people: seededPeople(21), hide: true },
  empty: { people: [] },
  loading: { nocache: true, blockDelay: 30000, wait: 1500 },
  'loading-progress': { nocache: true, logs: 'slow', wait: 2500 },
  refreshing: { people: seededPeople(21), behind: 25000, logs: 'slow', wait: 2500 },
  error: { nocache: true, logs: 'error', wait: 2500 },
  'error-with-data': { people: seededPeople(21), behind: 25000, logs: 'error', wait: 2500 },
  real: { real: true, wait: 9000 },
}
const only = process.env.SCEN?.split(',')
mkdirSync(OUT, { recursive: true })

const provider = ({ account }) => {
  window.ethereum = {
    isMetaMask: true,
    request: async ({ method, params }) => {
      if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [account]
      if (method === 'eth_chainId') return '0x4cef52'
      if (method === 'wallet_switchEthereumChain') return null
      if (method === 'eth_sendTransaction' || method.startsWith('personal_sign') || method.startsWith('eth_sign')) throw new Error('never signs')
      const res = await fetch('https://rpc.testnet.arc.io', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params ?? [] }) })
      const json = await res.json()
      if (json.error) throw new Error(json.error.message)
      return json.result
    },
    on() {},
    removeListener() {},
  }
}
const real = (body) => fetch('https://rpc.testnet.arc.io', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json())
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** The stand-in network: pins the block number and shapes the log answers; everything else is the real network. */
const handle = (sc) => async (route) => {
  if (sc.real) return route.continue()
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
        if (sc.blockDelay) await sleep(sc.blockDelay)
        return { jsonrpc: '2.0', id: item.id, result: '0x' + HEAD.toString(16) }
      }
      if (item.method === 'eth_getLogs') {
        if (sc.logs === 'error') return { jsonrpc: '2.0', id: item.id, error: { code: -32000, message: 'lab: the node is not answering' } }
        if (sc.logs === 'slow') await sleep(30000)
        return { jsonrpc: '2.0', id: item.id, result: [] }
      }
      return null
    }),
  )
  if (out.every((o) => o === null)) return route.continue()
  const rest = items.filter((_, i) => out[i] === null)
  let res = []
  if (rest.length) res = await real(rest.length === 1 && !Array.isArray(body) ? rest[0] : rest)
  const arr = Array.isArray(res) ? res : [res]
  let k = 0
  const merged = items.map((_, i) => out[i] ?? arr[k++])
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Array.isArray(body) ? merged : merged[0]) })
}

const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
let problems = 0
for (const [name, sc] of Object.entries(SCENARIOS)) {
  if (only && !only.includes(name)) continue
  for (const lang of LANGS) for (const theme of THEMES) for (const [w, h] of SIZES) {
    const context = await browser.newContext({ viewport: { width: w, height: h }, locale: lang === 'vi' ? 'vi-VN' : 'en-US' })
    await context.addInitScript(provider, { account: ACCOUNT })
    const cache = sc.people && !sc.nocache ? { v: 1, lastBlock: HEAD - (sc.behind ?? 0), updatedAt: Date.now() - 120_000, draws: makeDraws(sc.people) } : null
    await context.addInitScript(({ lang, theme, cache, hide, account, saved }) => {
      localStorage.setItem('lucky365-lang', lang)
      localStorage.setItem('lucky365-theme', theme)
      localStorage.setItem('lucky365-tour-seen', '1')
      localStorage.setItem('lucky365-mascot-prefs', JSON.stringify({ enabled: false, tone: 'fun', frequency: 'rare' }))
      if (cache) localStorage.setItem(`lucky365-board:${saved}`, JSON.stringify(cache))
      if (hide) localStorage.setItem(`lucky365-hide-board:${account}`, '1')
    }, { lang, theme, cache, hide: sc.hide, account: ACCOUNT, saved: SAVINGS })
    await context.route('https://rpc.testnet.arc.io/**', handle(sc))
    await context.route('https://rpc.testnet.arc.io', handle(sc))
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))
    await page.goto(BASE, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(1500)
    if (sc.connect !== false) {
      await page.getByRole('button', { name: /Connect Wallet/i }).first().click({ timeout: 20000 })
      await page.getByText('Browser Wallet').click({ timeout: 20000 })
      await page.waitForTimeout(2000)
    }
    if (w < 640) await page.getByRole('button', { name: NAV[lang].menu }).first().click()
    await page.getByRole('button', { name: NAV[lang].rank }).first().click()
    await page.waitForTimeout(1200)
    if (sc.tab !== undefined) await page.getByRole('tab').nth(sc.tab).click()
    if (sc.win !== undefined) await page.locator('[role=group] button[aria-pressed]').nth(sc.win).click()
    await page.waitForTimeout(sc.wait ?? 800)
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate(() => window.scrollTo(0, 0))
    if (!process.env.NO_SHOT) await page.screenshot({ path: `${OUT}/${name}-${w}x${h}-${theme}-${lang}.png`, fullPage: Boolean(process.env.FULL) })
    const m = await page.evaluate(() => {
      const nums = (label) => label.replace(/0x[0-9a-fA-F]{40}/, '').match(/\d+(?:[.,]\d+)?/g) ?? []
      const rows = [...document.querySelectorAll('ol[aria-label] > li')].map((li) => {
        const [rank, value] = nums(li.getAttribute('aria-label') ?? '')
        return { rank: Number(rank), value: Number(String(value).replace(',', '.')), mine: Boolean(li.querySelector('.chip-mint')) }
      })
      const ranksOk = rows.every((r, i) => i === 0 || r.rank >= rows[i - 1].rank)
      const valuesOk = rows.every((r, i) => i === 0 || r.value <= rows[i - 1].value)
      const tiesShareRank = rows.every((r, i) => i === 0 || (r.value === rows[i - 1].value) === (r.rank === rows[i - 1].rank))
      const txt = (sel) => document.querySelector(sel)?.innerText.replace(/\s+/g, ' ').slice(0, 110) ?? null
      return {
        sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
        listed: rows.length,
        first: rows[0] ?? null,
        mine: rows.filter((r) => r.mine).map((r) => r.rank),
        ranksOk, valuesOk, tiesShareRank,
        hero: txt('.splurge-hero'),
        status: txt('[role=status]'),
        alert: txt('[role=alert]'),
        empty: Boolean(document.querySelector('ol[aria-label]')) ? false : /\u2014|Nobody|Chưa có/.test(document.body.innerText),
        over: [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && e.getBoundingClientRect().width > 0 && !e.closest('[data-scroll-ok]')).slice(0, 4).map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}:${Math.round(e.getBoundingClientRect().right)}`),
      }
    })
    if (m.sideways || errors.length || m.over.length || !m.ranksOk || !m.valuesOk || !m.tiesShareRank) problems++
    console.log(`${name} ${w}x${h} ${theme} ${lang}: ${JSON.stringify(m)}${errors.length ? ' ERRORS ' + errors.join('|') : ''}`)
    await context.close()
  }
}
await browser.close()
process.exit(problems ? 1 : 0)
