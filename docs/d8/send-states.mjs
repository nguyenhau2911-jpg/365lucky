// D8: the Send money page in each state, in a real browser, with a stand-in wallet and a stand-in network.
// Nothing real is signed or sent: the wallet answers eth_sendTransaction with a made-up hash that never reaches the chain,
// and the stand-in network answers the balance and receipt questions with the values each state needs. The fee estimate is
// the real one from the chain. The history rows in "history-filled" are lab data written into this browser's storage.
// Usage: PLAYWRIGHT_CORE=... CHROME=... BASE_URL=http://localhost:4174 OUT=docs/d8/states bun docs/d8/send-states.mjs
// Options: SCEN=a,b  SIZES=1440x900,390x844  THEMES=dark  LANGS=vi  NO_SHOT=1  FULL=1
import { mkdirSync } from 'node:fs'
import { decodeFunctionData, decodeFunctionResult, encodeFunctionResult, multicall3Abi, toFunctionSelector, pad, toHex } from 'viem'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:4174'
const OUT = process.env.OUT ?? 'docs/d8/states'
const ACCOUNT = process.env.ACCOUNT ?? '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const USDC = '0x3600000000000000000000000000000000000000'
const FAKE_HASH = '0x' + 'ab'.repeat(32)
const RECIPIENT = '0x1111111111111111111111111111111111111111'
const SIZES = (process.env.SIZES ?? '1440x900,390x844').split(',').map((s) => s.split('x').map(Number))
const THEMES = (process.env.THEMES ?? 'dark').split(',')
const LANGS = (process.env.LANGS ?? 'vi').split(',')
const NAV = { vi: { send: 'Chuyển tiền', menu: 'Menu chính' }, en: { send: 'Send money', menu: 'Main menu' } }
const BALANCE_OF = toFunctionSelector('balanceOf(address)')
const num = (v) => pad(toHex(BigInt(v)), { size: 32 })
const now = Date.now()
const SEED = [
  { hash: '0x' + '11'.repeat(32), to: RECIPIENT, amount: '1500000', at: now - 3_600_000, ok: true, note: 'Lab sample: lunch money' },
  { hash: '0x' + '22'.repeat(32), to: '0x2222222222222222222222222222222222222222', amount: '250000', at: now - 86_400_000, ok: false },
  { hash: '0x' + '33'.repeat(32), to: RECIPIENT, amount: '12340000', at: now - 5 * 86_400_000, ok: true },
]

const SCENARIOS = {
  disconnected: { connect: false },
  connected: {},
  'address-valid': { to: RECIPIENT },
  'address-invalid': { to: '0x123', blur: true },
  'address-checksum': { to: '0xAbCdEf1111111111111111111111111111111111', blur: true },
  'address-self': { to: ACCOUNT, blur: true },
  'amount-invalid': { to: RECIPIENT, amount: '0' },
  'balance-short': { wallet: 500_000n, to: RECIPIENT, amount: '1' },
  'reserve-short': { wallet: 1_000_000n, to: RECIPIENT, amount: '0.99' },
  max: { to: RECIPIENT, clickMax: true },
  review: { to: RECIPIENT, amount: '0.5', review: true },
  'tx-wallet': { to: RECIPIENT, amount: '0.5', review: true, sign: true, send: 'hang', wait: 1500 },
  'tx-processing': { to: RECIPIENT, amount: '0.5', review: true, sign: true, send: 'ok', receipt: 'none', wait: 2500 },
  'tx-success': { to: RECIPIENT, amount: '0.5', review: true, sign: true, send: 'ok', receipt: 'success', wait: 2500 },
  'tx-failed': { to: RECIPIENT, amount: '0.5', review: true, sign: true, send: 'ok', receipt: 'revert', wait: 2500 },
  'tx-rejected': { to: RECIPIENT, amount: '0.5', review: true, sign: true, send: 'reject', wait: 1800 },
  'history-empty': {},
  'history-filled': { seed: true },
  'hidden-balance': { hide: true, to: RECIPIENT, amount: '0.5' },
  loading: { delayMs: 12000, wait: 2500 },
}
const only = process.env.SCEN?.split(',')
mkdirSync(OUT, { recursive: true })

const provider = ({ account, send, hash }) => {
  window.__sent = 0
  window.ethereum = {
    isMetaMask: true,
    request: async ({ method, params }) => {
      if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [account]
      if (method === 'eth_chainId') return '0x4cef52'
      if (method === 'wallet_switchEthereumChain') return null
      if (method === 'eth_sendTransaction') {
        window.__sent++
        if (send === 'reject') throw Object.assign(new Error('User rejected the request.'), { code: 4001 })
        if (send === 'hang') return new Promise(() => {})
        return hash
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

const answer = (sc, to, data) => {
  if (sc.wallet !== undefined && to.toLowerCase() === USDC && data.slice(0, 10) === BALANCE_OF) return num(sc.wallet)
  return undefined
}
const receiptFor = (kind) => ({
  transactionHash: FAKE_HASH, transactionIndex: '0x0', blockHash: '0x' + 'cd'.repeat(32), blockNumber: '0x1', from: ACCOUNT, to: USDC, cumulativeGasUsed: '0x5208', gasUsed: '0x5208',
  contractAddress: null, logs: [], logsBloom: '0x' + '00'.repeat(256), status: kind === 'success' ? '0x1' : '0x0', effectiveGasPrice: '0x1', type: '0x2',
})
const real = (body) => fetch('https://rpc.testnet.arc.io', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json())

const handle = (sc) => async (route) => {
  let body
  try {
    body = JSON.parse(route.request().postData() ?? '')
  } catch {
    return route.continue()
  }
  if (sc.delayMs) await new Promise((r) => setTimeout(r, sc.delayMs))
  const items = Array.isArray(body) ? body : [body]
  const out = await Promise.all(
    items.map(async (item) => {
      if (item.method === 'eth_getTransactionReceipt' && item.params?.[0] === FAKE_HASH) {
        return { jsonrpc: '2.0', id: item.id, result: sc.receipt === 'success' || sc.receipt === 'revert' ? receiptFor(sc.receipt) : null }
      }
      if (item.method !== 'eth_call') return null
      const call = item.params?.[0] ?? {}
      const data = call.data ?? call.input ?? ''
      const direct = answer(sc, call.to ?? '', data)
      if (direct) return { jsonrpc: '2.0', id: item.id, result: direct }
      if (data.startsWith(toFunctionSelector('aggregate3((address,bool,bytes)[])'))) {
        const { args } = decodeFunctionData({ abi: multicall3Abi, data })
        const mine = args[0].map((c) => answer(sc, c.target, c.callData))
        if (mine.every((m) => m === undefined)) return null
        const res = await real(item)
        const results = decodeFunctionResult({ abi: multicall3Abi, functionName: 'aggregate3', data: res.result })
        const merged = results.map((r, i) => (mine[i] !== undefined ? { success: true, returnData: mine[i] } : r))
        return { jsonrpc: '2.0', id: item.id, result: encodeFunctionResult({ abi: multicall3Abi, functionName: 'aggregate3', result: merged }) }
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
    await context.addInitScript(provider, { account: ACCOUNT, send: sc.send ?? 'ok', hash: FAKE_HASH })
    await context.addInitScript(({ lang, theme, hide, seed, account }) => {
      localStorage.setItem('lucky365-lang', lang)
      localStorage.setItem('lucky365-theme', theme)
      localStorage.setItem('lucky365-tour-seen', '1')
      localStorage.setItem('lucky365-mascot-prefs', JSON.stringify({ enabled: false, tone: 'fun', frequency: 'rare' }))
      if (hide) localStorage.setItem('lucky365-hide-balance', '1')
      if (seed) localStorage.setItem(`lucky365-transfers:${account.toLowerCase()}`, JSON.stringify(seed))
    }, { lang, theme, hide: sc.hide, seed: sc.seed ? SEED : undefined, account: ACCOUNT })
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
      await page.waitForTimeout(sc.delayMs ? 500 : 2500)
    }
    if (w < 640) await page.getByRole('button', { name: NAV[lang].menu }).first().click()
    await page.getByRole('button', { name: NAV[lang].send }).first().click()
    if (!sc.delayMs) await page.waitForTimeout(3000)
    if (sc.to !== undefined) await page.locator('#send-to').fill(sc.to)
    if (sc.blur) await page.locator('#send-to').blur()
    if (sc.amount !== undefined) await page.locator('#send-amount').fill(sc.amount)
    if (sc.clickMax) await page.locator('#send-amount ~ button').click()
    await page.waitForTimeout(500)
    if (sc.review) {
      await page.locator('.splurge-action button.btn-primary').first().click()
      await page.waitForTimeout(2500)
    }
    if (sc.sign) await page.locator('.splurge-action button.btn-primary').last().click()
    await page.waitForTimeout(sc.wait ?? 600)
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate(() => window.scrollTo(0, 0))
    if (!process.env.NO_SHOT) await page.screenshot({ path: `${OUT}/${name}-${w}x${h}-${theme}-${lang}.png`, fullPage: Boolean(process.env.FULL) })
    const m = await page.evaluate(() => {
      const txt = (sel) => document.querySelector(sel)?.innerText.replace(/\s+/g, ' ').slice(0, 90) ?? null
      return {
        sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
        sent: window.__sent ?? 0,
        hero: txt('.splurge-hero'),
        amountField: document.querySelector('#send-amount')?.value ?? null,
        reviewing: Boolean(document.querySelector('.splurge-action h2')),
        reviewButtonDisabled: document.querySelector('.splurge-action button.btn-primary')?.disabled ?? null,
        status: txt('[data-testid=send-status]'),
        rows: document.querySelectorAll('.fh-table tbody tr').length,
        cards: document.querySelectorAll('.fh-cards > li').length,
        alerts: [...document.querySelectorAll('.splurge-action [role=alert]')].map((e) => e.textContent?.replace(/\s+/g, ' ').trim().slice(0, 80)).filter(Boolean),
        over: [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && e.getBoundingClientRect().width > 0 && !e.closest('[data-scroll-ok]')).slice(0, 4).map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}:${Math.round(e.getBoundingClientRect().right)}`),
        valid: /Valid address|Địa chỉ hợp lệ/.test(document.querySelector('.splurge-action')?.innerText ?? ''),
      }
    })
    if (m.sideways || errors.length) problems++
    console.log(`${name} ${w}x${h} ${theme} ${lang}: ${JSON.stringify({ ...m, hero: m.hero?.slice(0, 60) })}${errors.length ? ' ERRORS ' + errors.join('|') : ''}`)
    await context.close()
  }
}
await browser.close()
process.exit(problems ? 1 : 0)
