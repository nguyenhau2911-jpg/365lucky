// D7: the Splurge wallet page in each state, in a real browser, with a stand-in wallet and a stand-in network.
// Nothing real is signed or sent: the wallet answers eth_sendTransaction with a made-up hash that never reaches the chain,
// and the stand-in network answers the balance, allowance, history and receipt questions with the values each state needs.
// Usage: PLAYWRIGHT_CORE=... CHROME=... BASE_URL=http://localhost:4174 OUT=docs/d7/states bun docs/d7/states.mjs
// Options: SCEN=a,b  SIZES=1440x900,390x844  THEMES=dark  LANGS=vi
import { mkdirSync } from 'node:fs'
import { decodeFunctionData, encodeFunctionResult, multicall3Abi, toFunctionSelector, pad, toHex } from 'viem'
import { freeSavingsAbi } from '../../src/abi/freeSavings.ts'
import { goalsKey } from '../../src/lib/freeGoals.ts'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:4174'
const OUT = process.env.OUT ?? 'docs/d7/states'
const ACCOUNT = process.env.ACCOUNT ?? '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const USDC = '0x3600000000000000000000000000000000000000'
const FREE = '0xbc358c1d540dd7897968ecd2536558337f1cf86c'
const FAKE_HASH = '0x' + 'ab'.repeat(32)
const SIZES = (process.env.SIZES ?? '1440x900,390x844').split(',').map((s) => s.split('x').map(Number))
const THEMES = (process.env.THEMES ?? 'dark').split(',')
const LANGS = (process.env.LANGS ?? 'vi').split(',')
const NAV = { vi: { free: 'Ví hoang phí', menu: 'Menu chính' }, en: { free: 'Splurge wallet', menu: 'Main menu' } }
const SEL = { balanceOf: toFunctionSelector('balanceOf(address)'), allowance: toFunctionSelector('allowance(address,address)'), entryCount: toFunctionSelector('entryCount(address)'), getEntries: toFunctionSelector('getEntries(address,uint256,uint256)') }
const num = (v) => pad(toHex(BigInt(v)), { size: 32 })
const SAMPLE = [
  { amount: 1_920_000n, timestamp: 1_765_000_000n, note: 'Lab sample: skip a night out', isWithdrawal: false },
  { amount: 500_000n, timestamp: 1_764_900_000n, note: '', isWithdrawal: true },
]

// Each state says what the stand-in network answers (undefined = the real chain answers) and what the page does.
const BIG = 10n ** 12n
const SCENARIOS = {
  disconnected: { connect: false },
  loading: { delayMs: 12000, wait: 2500 },
  'empty-no-goals': { jar: 0n, count: 0n, entries: [] },
  'wallet-short': { wallet: 500_000n, type: '1' },
  'fee-short': { wallet: 1_000_100n, allowance: 0n, type: '1' },
  'withdraw-gas-short': { wallet: 1n, withdraw: '0.5', noClick: true },
  'withdraw-review': { withdraw: '0.5' },
  'tx-wallet': { allowance: BIG, type: '1', send: 'hang', click: 'deposit', wait: 1500 },
  'tx-processing': { allowance: BIG, type: '1', send: 'ok', receipt: 'none', click: 'deposit', wait: 2500 },
  'tx-success': { allowance: BIG, type: '1', send: 'ok', receipt: 'success', click: 'deposit', wait: 2200 },
  'tx-failed': { allowance: BIG, type: '1', send: 'ok', receipt: 'revert', click: 'deposit', wait: 2500 },
  'tx-rejected': { allowance: BIG, type: '1', send: 'reject', click: 'deposit', wait: 1800 },
  goals: { goals: [{ id: 'g1', name: 'Đi du lịch', targetVnd: 10_000_000 }, { id: 'g2', name: 'Mua điện thoại mới', targetVnd: 1_000_000 }] },
  'goals-vnd': { vnd: true, goals: [{ id: 'g1', name: 'Đi du lịch', targetVnd: 10_000_000 }, { id: 'g2', name: 'Mua điện thoại mới', targetVnd: 1_000_000 }], type: '200000' },
  'hidden-balance': { hide: true },
  'withdraw-success': { withdraw: '0.5', send: 'ok', receipt: 'success', click: 'withdraw', wait: 2200 },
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
  to = to.toLowerCase()
  const sel = data.slice(0, 10)
  if (to === USDC && sel === SEL.balanceOf && sc.wallet !== undefined) return num(sc.wallet)
  if (to === USDC && sel === SEL.allowance && sc.allowance !== undefined) return num(sc.allowance)
  if (to === FREE && sel === SEL.balanceOf && sc.jar !== undefined) return num(sc.jar)
  if (to === FREE && sel === SEL.entryCount && sc.count !== undefined) return num(sc.count)
  if (to === FREE && sel === SEL.getEntries && sc.entries !== undefined) return encodeFunctionResult({ abi: freeSavingsAbi, functionName: 'getEntries', result: sc.entries })
  return undefined
}

const receiptFor = (kind) => ({
  transactionHash: FAKE_HASH, transactionIndex: '0x0', blockHash: '0x' + 'cd'.repeat(32), blockNumber: '0x1', from: ACCOUNT, to: FREE, cumulativeGasUsed: '0x5208', gasUsed: '0x5208',
  contractAddress: null, logs: [], logsBloom: '0x' + '00'.repeat(256), status: kind === 'success' ? '0x1' : '0x0', effectiveGasPrice: '0x1', type: '0x2',
})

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
      const to = call.to ?? ''
      const data = call.data ?? call.input ?? ''
      const direct = answer(sc, to, data)
      if (direct) return { jsonrpc: '2.0', id: item.id, result: direct }
      // Reads that travel together as one multicall: answer the ones this state sets, ask the chain for the rest.
      if (data.startsWith(toFunctionSelector('aggregate3((address,bool,bytes)[])'))) {
        const { args } = decodeFunctionData({ abi: multicall3Abi, data })
        const mine = args[0].map((c) => answer(sc, c.target, c.callData))
        if (mine.every((m) => m === undefined)) return null
        const real = await fetch('https://rpc.testnet.arc.io', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...item, params: item.params }) }).then((r) => r.json())
        const { decodeFunctionResult } = await import('viem')
        const realResults = decodeFunctionResult({ abi: multicall3Abi, functionName: 'aggregate3', data: real.result })
        const merged = realResults.map((r, i) => (mine[i] !== undefined ? { success: true, returnData: mine[i] } : r))
        return { jsonrpc: '2.0', id: item.id, result: encodeFunctionResult({ abi: multicall3Abi, functionName: 'aggregate3', result: merged }) }
      }
      return null
    }),
  )
  if (out.every((o) => o === null)) return route.continue()
  // Mixed batch: forward the unanswered items to the chain and merge.
  const rest = items.filter((_, i) => out[i] === null)
  let real = []
  if (rest.length) real = await fetch('https://rpc.testnet.arc.io', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(rest.length === 1 && !Array.isArray(body) ? rest[0] : rest) }).then((r) => r.json())
  const realArr = Array.isArray(real) ? real : [real]
  let k = 0
  const merged = items.map((_, i) => out[i] ?? realArr[k++])
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Array.isArray(body) ? merged : merged[0]) })
}

const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
let problems = 0
for (const [name, sc] of Object.entries(SCENARIOS)) {
  if (only && !only.includes(name)) continue
  for (const lang of LANGS) for (const theme of THEMES) for (const [w, h] of SIZES) {
    const context = await browser.newContext({ viewport: { width: w, height: h }, locale: lang === 'vi' ? 'vi-VN' : 'en-US' })
    await context.addInitScript(provider, { account: ACCOUNT, send: sc.send ?? 'ok', hash: FAKE_HASH })
    await context.addInitScript(({ goalKey, goals, vnd, hide }) => {
      if (goals) localStorage.setItem(goalKey, JSON.stringify(goals))
      if (vnd) localStorage.setItem('lucky365-amount-currency', 'VND')
      if (hide) localStorage.setItem('lucky365-hide-balance', '1')
    }, { goalKey: goalsKey(FREE, ACCOUNT), goals: sc.goals, vnd: sc.vnd, hide: sc.hide })
    await context.addInitScript(({ lang, theme }) => {
      localStorage.setItem('lucky365-lang', lang)
      localStorage.setItem('lucky365-theme', theme)
      localStorage.setItem('lucky365-tour-seen', '1')
      localStorage.setItem('lucky365-mascot-prefs', JSON.stringify({ enabled: false, tone: 'fun', frequency: 'rare' }))
    }, { lang, theme })
    await context.route('https://rpc.testnet.arc.io/**', handle({ ...sc, entries: sc.entries ?? (sc.jar === undefined ? undefined : SAMPLE) }))
    await context.route('https://rpc.testnet.arc.io', handle({ ...sc, entries: sc.entries ?? (sc.jar === undefined ? undefined : SAMPLE) }))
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
    await page.getByRole('button', { name: NAV[lang].free }).first().click()
    if (!sc.delayMs) await page.waitForTimeout(3000)
    if (sc.withdraw) {
      await page.getByRole('tab').nth(1).click()
      await page.locator('#free-amount').fill(sc.withdraw)
      await page.waitForTimeout(1200)
      if (sc.noClick) await page.waitForTimeout(500)
      else if (sc.click !== 'withdraw') await page.locator('.splurge-action button.btn-primary').first().click()
      else {
        await page.locator('.splurge-action button.btn-primary').first().click()
        await page.waitForTimeout(500)
        await page.locator('.splurge-action button.btn-primary').last().click()
      }
    } else if (sc.type) {
      await page.locator('#free-amount').fill(sc.type)
      await page.waitForTimeout(2200)
      if (sc.click === 'deposit') await page.locator('.splurge-action button.btn-primary').first().click()
    }
    await page.waitForTimeout(sc.wait ?? 800)
    await page.evaluate(() => document.fonts.ready)
    if (!process.env.KEEP_SCROLL) await page.evaluate(() => window.scrollTo(0, 0))
    const file = `${OUT}/${name}-${w}x${h}-${theme}-${lang}.png`
    const target = process.env.FULL ? { fullPage: true } : {}
    if (!process.env.NO_SHOT) await page.screenshot({ path: file, ...target })
    const m = await page.evaluate(() => ({ sideways: document.documentElement.scrollWidth > window.innerWidth + 1, sent: window.__sent ?? 0, hero: document.querySelector('.splurge-hero')?.innerText.replace(/\s+/g, ' ').slice(0, 80) ?? null, goalItems: document.querySelectorAll('.splurge-goals ul > li').length, historyRows: document.querySelectorAll('.fh-table tbody tr').length, alerts: [...document.querySelectorAll('[role=alert],[role=status]')].map((e) => e.textContent?.replace(/\s+/g, ' ').trim().slice(0, 90)).filter(Boolean) }))
    if (m.sideways || errors.length) problems++
    console.log(`${name} ${w}x${h} ${theme} ${lang}: sideways=${m.sideways} fakeSends=${m.sent} hero=${JSON.stringify(m.hero)} goals=${m.goalItems} historyRows=${m.historyRows} notices=${JSON.stringify(m.alerts)}${errors.length ? ' ERRORS ' + errors.join('|') : ''}`)
    await context.close()
  }
}
await browser.close()
process.exit(problems ? 1 : 0)
