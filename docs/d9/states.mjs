// D9: the Shared wallets page in each state, in a real browser, with a stand-in wallet and a stand-in network.
// Nothing real is signed or sent: the wallet answers eth_sendTransaction with a made-up hash that never reaches the chain, and the
// stand-in network answers the shared-wallet and USDC questions with lab data (made-up members, balances and proposals).
// Everything else (chain id, the VND rate, gas estimates) is the real answer from the chain.
// Usage: PLAYWRIGHT_CORE=/tmp/pw/node_modules/playwright-core CHROME=... BASE_URL=http://localhost:4174 OUT=docs/d9/states bun docs/d9/states.mjs
// Options: SCEN=a,b  SIZES=1440x900,390x844  THEMES=dark  LANGS=vi  NO_SHOT=1  FULL=0
import { mkdirSync } from 'node:fs'
import { decodeFunctionData, decodeFunctionResult, encodeFunctionResult, multicall3Abi, toFunctionSelector, pad, toHex } from 'viem'
import { sharedSavingsAbi } from '../../src/abi/sharedSavings.ts'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:4174'
// The two selectors below can be changed to run the same steps against the old (before D9) page: LIST_SEL is something only the list shows, CARD_SEL is a wallet button in it.
const MAXTRY = Number(process.env.MAXTRY ?? 3)
const LIST = process.env.LIST_SEL ?? '.sw-cards'
const CARD = process.env.CARD_SEL ?? '.sw-cards button'
const OUT = process.env.OUT ?? 'docs/d9/states'
const ACCOUNT = '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const SHARED = '0x5062ee093d39cdf54ea274b45c453d8a78691ce9'
const USDC = '0x3600000000000000000000000000000000000000'
const ZERO = '0x0000000000000000000000000000000000000000'
const FAKE_HASH = '0x' + 'ab'.repeat(32)
const B = '0x2222222222222222222222222222222222222222'
const C = '0x3333333333333333333333333333333333333333'
const D = '0x4444444444444444444444444444444444444444'
const E = '0x9999999999999999999999999999999999999999'
const SIZES = (process.env.SIZES ?? '1440x900,390x844').split(',').map((s) => s.split('x').map(Number))
const THEMES = (process.env.THEMES ?? 'dark').split(',')
const LANGS = (process.env.LANGS ?? 'vi').split(',')
const NAV = { vi: { shared: 'Ví chung', menu: 'Menu chính' }, en: { shared: 'Shared wallets', menu: 'Main menu' } }
const usdc = (n) => BigInt(Math.round(n * 1_000_000))
const now = Math.floor(Date.now() / 1000)
const DAY = 86_400

// ---- Lab data --------------------------------------------------------------------------------------------------------------
const proposal = (o) => ({ kind: 0, proposer: ACCOUNT, to: ZERO, amount: 0n, memberArg: ZERO, newThreshold: 0, reason: '', createdAt: BigInt(now - DAY), expiresAt: BigInt(now + 6 * DAY), status: 0, currentApprovals: 1, state: 0, approvedByMe: false, ...o })
const FAMILY = {
  name: 'Family trip', goalName: 'Take a trip', goal: usdc(400), balance: usdc(125.5), members: [ACCOUNT, B, C], threshold: 2, contributions: [usdc(60), usdc(40), usdc(25.5)],
  proposals: [
    proposal({ kind: 0, to: E, amount: usdc(20), reason: 'Book the flights', proposer: ACCOUNT, currentApprovals: 1, state: 0 }),
    proposal({ kind: 1, memberArg: D, reason: 'Cousin joins the trip', proposer: B, currentApprovals: 1, state: 0, approvedByMe: true }),
    proposal({ kind: 3, newThreshold: 3, reason: 'Safer with three signatures', proposer: C, currentApprovals: 2, state: 1 }),
    proposal({ kind: 0, to: E, amount: usdc(10), reason: 'Pay the hotel deposit', proposer: B, currentApprovals: 2, state: 2, status: 1, expiresAt: BigInt(now - 2 * DAY) }),
    proposal({ kind: 2, memberArg: C, reason: 'Left the group', proposer: B, currentApprovals: 1, state: 3, status: 2 }),
    proposal({ kind: 0, to: E, amount: usdc(5), reason: 'Old idea', proposer: C, currentApprovals: 1, state: 4, status: 0, expiresAt: BigInt(now - DAY) }),
  ],
}
const CLUB = { name: 'Savings club with a rather long wallet name to test wrapping', goalName: 'Emergency fund', goal: usdc(100), balance: usdc(100), members: [ACCOUNT, B], threshold: 2, contributions: [usdc(70), usdc(30)], proposals: [] }
const PHONE = { name: 'New phone', goalName: 'Buy a phone', goal: usdc(900), balance: 0n, members: [ACCOUNT, B, C, D], threshold: 3, contributions: [0n, 0n, 0n, 0n], proposals: [] }
const NEIGHBOURS = { name: 'Neighbours', goalName: 'Street party', goal: usdc(200), balance: usdc(80), members: [B, C], threshold: 2, contributions: [usdc(50), usdc(30)], proposals: [proposal({ kind: 0, to: E, amount: usdc(30), reason: 'Buy decorations', proposer: B, currentApprovals: 1, state: 0 })] }
const WORLDS = {
  empty: { vaults: [] },
  full: { vaults: [PHONE, CLUB, FAMILY] },
  // The wallet list returns ids oldest first; the page shows the newest first. In "full" the Family trip is id 2.
  nonmember: { vaults: [NEIGHBOURS] },
  noprops: { vaults: [{ ...FAMILY, proposals: [] }] },
}
WORLDS.full.vaults = [FAMILY, CLUB, PHONE]

const ev = (type, o) => ({ type, vaultId: 0, actor: ACCOUNT.toLowerCase(), block: 1, logIndex: 0, ts: now, tx: FAKE_HASH, ...o })
const EVENTS = [
  ev('VaultCreated', { block: 10, ts: now - 9 * DAY, tx: '0x' + '01'.repeat(32) }),
  ev('Deposited', { block: 20, ts: now - 8 * DAY, amount: '60000000', tx: '0x' + '02'.repeat(32) }),
  ev('Deposited', { block: 30, ts: now - 7 * DAY, actor: B, amount: '40000000', tx: '0x' + '03'.repeat(32) }),
  ev('ProposalCreated', { block: 40, ts: now - 5 * DAY, proposalId: 0, kind: 0, tx: '0x' + '04'.repeat(32) }),
  ev('ProposalApproved', { block: 50, ts: now - 5 * DAY + 600, actor: B, proposalId: 0, tx: '0x' + '05'.repeat(32) }),
  ev('ProposalExecuted', { block: 60, ts: now - 4 * DAY, proposalId: 0, amount: '10000000', tx: '0x' + '06'.repeat(32) }),
  ev('MemberAdded', { block: 70, ts: now - 3 * DAY, actor: C, tx: '0x' + '07'.repeat(32) }),
  ev('MemberRemoved', { block: 80, ts: now - 2 * DAY, actor: D, tx: '0x' + '08'.repeat(32) }),
  ev('ThresholdChanged', { block: 90, ts: now - DAY, amount: '2', tx: '0x' + '09'.repeat(32) }),
  ev('ProposalCancelled', { block: 100, ts: now - 3600, proposalId: 4, tx: '0x' + '0a'.repeat(32) }),
].map((e, i) => ({ ...e, logIndex: i }))

// ---- Steps -----------------------------------------------------------------------------------------------------------------
const create = (p) => p.locator('.card-hero button.btn-primary').click()
// Opens one wallet from the list. It does not retry: if the wallet page does not show within 6 seconds the step fails and says what the page did.
const open = (name) => async (p) => {
  const card = p.locator(CARD, { hasText: name }).first()
  await card.click()
  try {
    await p.locator(LIST).waitFor({ state: 'detached', timeout: 6000 })
  } catch {
    throw new Error(`wallet "${name}" did not open; navigations=${JSON.stringify(p.__navs?.length)}; list still shown=${await p.locator(LIST).count()}; cards=${await p.locator('.sw-cards > li').count()}`)
  }
  await p.waitForTimeout(2500)
  if ((await p.locator(LIST).count()) > 0) throw new Error(`wallet "${name}" opened and then the list came back; navigations=${p.__navs?.length}`)
}
const fillCreate = async (p) => {
  await create(p)
  await p.waitForTimeout(800)
  const inputs = p.locator('fieldset input')
  await inputs.nth(0).fill('Weekend fund')
  await inputs.nth(1).fill('Camping')
  await inputs.nth(2).fill('300')
  await inputs.nth(3).fill(C)
  await p.locator('fieldset button.btn-ghost').click()
  await p.waitForTimeout(400)
}
const submitCreate = (p) => p.locator('.sw-right button.btn-primary').click()
const typeDeposit = (amount) => async (p) => {
  await open('Family')(p)
  await p.locator('.sw-right input').first().fill(amount)
  await p.waitForTimeout(400)
}
const clickDeposit = (p) => p.locator('.sw-right section button.btn-primary').first().click()
const openProposalForm = async (p) => {
  await open('Family')(p)
  await p.locator('.sw-left [aria-expanded]').click()
  await p.waitForTimeout(500)
}
const approveFirst = async (p) => {
  await open('Family')(p)
  await p.locator('li[data-state="0"] button.btn-primary').first().click()
}

const SCENARIOS = {
  disconnected: { connect: false },
  'list-empty': { world: 'empty' },
  'list-loading': { world: 'full', delayMs: 12000, wait: 2500 },
  list: {},
  'list-hidden': { hide: true },
  'list-vnd': { vnd: true },
  create: { go: async (p) => (await create(p), await p.waitForTimeout(800)) },
  'create-filled': { go: fillCreate },
  'create-invalid': { go: async (p) => (await create(p), await p.waitForTimeout(500), await submitCreate(p)) },
  'create-wallet': { send: 'hang', go: async (p) => (await fillCreate(p), await submitCreate(p)), wait: 1500 },
  'create-processing': { send: 'ok', receipt: 'none', go: async (p) => (await fillCreate(p), await submitCreate(p)), wait: 2500 },
  'create-success': { send: 'ok', receipt: 'success', go: async (p) => (await fillCreate(p), await submitCreate(p)), wait: 2500 },
  'create-failed': { send: 'ok', receipt: 'revert', go: async (p) => (await fillCreate(p), await submitCreate(p)), wait: 2500 },
  'create-rejected': { send: 'reject', go: async (p) => (await fillCreate(p), await submitCreate(p)), wait: 1800 },
  detail: { go: open('Family'), events: 'seed' },
  'detail-hidden': { hide: true, go: open('Family'), events: 'seed' },
  'detail-vnd': { vnd: true, go: open('Family'), events: 'seed' },
  'detail-reached': { go: open('Savings club'), events: 'none' },
  'detail-quiet': { go: open('New phone'), events: 'none' },
  'detail-nonmember': { world: 'nonmember', go: open('Neighbours'), events: 'none' },
  'detail-upgrade': { upgrade: true, go: open('Family'), events: 'seed' },
  'deposit-typed': { allowance: 0n, go: typeDeposit('5'), events: 'seed' },
  'deposit-allowed': { allowance: usdc(100), go: typeDeposit('5'), events: 'seed' },
  'deposit-too-much': { go: async (p) => (await typeDeposit('500')(p), await clickDeposit(p)), events: 'seed' },
  'deposit-wallet': { allowance: 0n, send: 'hang', go: async (p) => (await typeDeposit('5')(p), await clickDeposit(p)), wait: 1500, events: 'seed' },
  'deposit-processing': { allowance: usdc(100), send: 'ok', receipt: 'none', go: async (p) => (await typeDeposit('5')(p), await clickDeposit(p)), wait: 2500, events: 'seed' },
  'deposit-success': { allowance: usdc(100), send: 'ok', receipt: 'success', go: async (p) => (await typeDeposit('5')(p), await clickDeposit(p)), wait: 2500, events: 'seed' },
  'deposit-failed': { allowance: usdc(100), send: 'ok', receipt: 'revert', go: async (p) => (await typeDeposit('5')(p), await clickDeposit(p)), wait: 2500, events: 'seed' },
  'deposit-rejected': { allowance: usdc(100), send: 'reject', go: async (p) => (await typeDeposit('5')(p), await clickDeposit(p)), wait: 1800, events: 'seed' },
  'proposal-form': { go: openProposalForm, events: 'seed' },
  'proposal-form-error': { go: async (p) => (await openProposalForm(p), await p.locator('.sw-left div.inner.space-y-4 button.btn-primary').click()), events: 'seed' },
  'proposal-form-member': { go: async (p) => (await openProposalForm(p), await p.locator('[role=tab]').nth(1).click()), events: 'seed' },
  'proposal-form-threshold': { go: async (p) => (await openProposalForm(p), await p.locator('[role=tab]').nth(3).click()), events: 'seed' },
  'proposal-filter-open': { go: async (p) => (await open('Family')(p), await p.locator('.sw-left [role=group] button').nth(1).click()), events: 'seed' },
  'proposal-filter-closed': { go: async (p) => (await open('Family')(p), await p.locator('.sw-left [role=group] button').nth(2).click()), events: 'seed' },
  'proposals-empty': { world: 'noprops', go: open('Family'), events: 'seed' },
  'approve-wallet': { send: 'hang', go: approveFirst, wait: 1500, events: 'seed' },
  'approve-processing': { send: 'ok', receipt: 'none', go: approveFirst, wait: 2500, events: 'seed' },
  'approve-success': { send: 'ok', receipt: 'success', go: approveFirst, wait: 2500, events: 'seed' },
  'approve-failed': { send: 'ok', receipt: 'revert', go: approveFirst, wait: 2500, events: 'seed' },
  'approve-rejected': { send: 'reject', go: approveFirst, wait: 1800, events: 'seed' },
  'history-empty': { go: open('Family'), events: 'none' },
  'history-loading': { go: open('Family'), events: 'slow', wait: 1500 },
  'history-error': { go: open('Family'), events: 'error', wait: 1500 },
}
const only = process.env.SCEN?.split(',')
mkdirSync(OUT, { recursive: true })

// ---- The stand-in wallet ---------------------------------------------------------------------------------------------------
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

// ---- The stand-in network --------------------------------------------------------------------------------------------------
const enc = (functionName, result) => encodeFunctionResult({ abi: sharedSavingsAbi, functionName, result })
const answerShared = (sc, data) => {
  const world = WORLDS[sc.world ?? 'full']
  const { functionName, args } = decodeFunctionData({ abi: sharedSavingsAbi, data })
  const v = (id) => world.vaults[Number(id)]
  switch (functionName) {
    case 'vaultsOfPage': return enc(functionName, world.vaults.map((_, i) => BigInt(i)))
    case 'getVault': {
      const x = v(args[0])
      return enc(functionName, { name: x.name, goalName: x.goalName, goalAmount: x.goal, balance: x.balance, members: x.members, threshold: x.threshold, contributions: x.contributions, createdAt: BigInt(now - 9 * DAY) })
    }
    case 'proposalCount': return enc(functionName, BigInt(v(args[0]).proposals.length))
    case 'getProposals': return enc(functionName, v(args[0]).proposals.slice(Number(args[1]), Number(args[1]) + Number(args[2])).map(({ approvedByMe: _own, ...p }) => p))
    case 'approvedBy': return enc(functionName, Boolean(v(args[0]).proposals[Number(args[1])]?.approvedByMe) && args[2].toLowerCase() === ACCOUNT)
    case 'owner': return enc(functionName, B)
    case 'pendingUpgrade': return enc(functionName, sc.upgrade ? [C, BigInt(now + 2 * DAY)] : [ZERO, 0n])
    default: return undefined
  }
}
const num = (v) => pad(toHex(BigInt(v)), { size: 32 })
const answer = (sc, to, data) => {
  const t = to.toLowerCase()
  try {
    if (t === SHARED) return answerShared(sc, data)
    if (t === USDC) {
      const sel = data.slice(0, 10)
      if (sel === toFunctionSelector('balanceOf(address)')) return num(sc.wallet ?? usdc(50))
      if (sel === toFunctionSelector('allowance(address,address)')) return num(sc.allowance ?? 0n)
    }
  } catch (e) {
    // A stand-in answer that cannot be built must never be hidden: the real chain would answer instead.
    if (t === SHARED) console.log('STAND-IN ERROR', String(e).split('\n')[0].slice(0, 160))
    return undefined
  }
  return undefined
}
const receiptFor = (kind) => ({
  transactionHash: FAKE_HASH, transactionIndex: '0x0', blockHash: '0x' + 'cd'.repeat(32), blockNumber: '0x1', from: ACCOUNT, to: SHARED, cumulativeGasUsed: '0x5208', gasUsed: '0x5208',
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
      if (item.method === 'eth_getLogs' && (sc.events === 'slow' || sc.events === 'error')) {
        if (sc.events === 'slow') await new Promise((r) => setTimeout(r, 20000))
        return { jsonrpc: '2.0', id: item.id, error: { code: -32000, message: 'lab: logs are not available' } }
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

// ---- The run ---------------------------------------------------------------------------------------------------------------
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] })
let problems = 0
for (const [name, sc] of Object.entries(SCENARIOS)) {
  if (only && !only.includes(name)) continue
  for (const lang of LANGS) for (const theme of THEMES) for (const [w, h] of SIZES) for (let attempt = 1; attempt <= MAXTRY; attempt++) {
    const context = await browser.newContext({ viewport: { width: w, height: h }, locale: lang === 'vi' ? 'vi-VN' : 'en-US' })
    await context.addInitScript(provider, { account: ACCOUNT, send: sc.send ?? 'ok', hash: FAKE_HASH })
    await context.addInitScript(({ lang, theme, hide, vnd, events, cacheKey, seed }) => {
      localStorage.setItem('lucky365-lang', lang)
      localStorage.setItem('lucky365-theme', theme)
      localStorage.setItem('lucky365-tour-seen', '1')
      localStorage.setItem('lucky365-mascot-prefs', JSON.stringify({ enabled: false, tone: 'fun', frequency: 'rare' }))
      if (hide) localStorage.setItem('lucky365-hide-balance', '1')
      if (vnd) localStorage.setItem('lucky365-amount-currency', 'VND')
      // "seed" and "none" fill the event cache so the page reads no logs; "slow" and "error" leave it empty so the page tries to read them.
      if (events === 'seed') localStorage.setItem(cacheKey, JSON.stringify({ v: 1, lastBlock: 9_000_000_000, events: seed }))
      if (events === 'none') localStorage.setItem(cacheKey, JSON.stringify({ v: 1, lastBlock: 9_000_000_000, events: [] }))
    }, { lang, theme, hide: sc.hide, vnd: sc.vnd, events: sc.events ?? 'none', cacheKey: `lucky365-shared-events:${SHARED}`, seed: EVENTS })
    await context.route('https://rpc.testnet.arc.io/**', handle(sc))
    await context.route('https://rpc.testnet.arc.io', handle(sc))
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))
    if (process.env.DBG) page.on('console', (m) => m.text().startsWith('DBG') && console.log('  ', m.text().slice(0, 300)))
    // Taking a full-page picture makes the headless browser sometimes shrink the window to 1x1 for a moment. The page then switches to its phone layout and
    // every screen starts again from its first view (the old page does the same on a real resize). That is a picture-taking artefact, so it is recorded here.
    await page.addInitScript(() => {
      window.__shrunk = false
      window.addEventListener('resize', () => {
        if (innerWidth < 200) window.__shrunk = true
      })
    })
    page.__navs = []
    page.on('framenavigated', (f) => f === page.mainFrame() && page.__navs.push(f.url()))
    await page.goto(BASE, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(1500)
    if (sc.connect !== false) {
      await page.getByRole('button', { name: /Connect Wallet/i }).first().click({ timeout: 20000 })
      await page.getByText('Browser Wallet').click({ timeout: 20000 })
      await page.waitForTimeout(sc.delayMs ? 500 : 2500)
    }
    if (w < 640) await page.getByRole('button', { name: NAV[lang].menu }).first().click()
    await page.getByRole('button', { name: NAV[lang].shared }).first().click()
    if (!sc.delayMs) await page.waitForTimeout(3500)
    let stepError = null
    if (sc.go) {
      try {
        await sc.go(page)
      } catch (e) {
        stepError = String(e).split('\n')[0].slice(0, 140)
      }
    }
    await page.waitForTimeout(sc.wait ?? 700)
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate(() => window.scrollTo(0, 0))
    const listBefore = await page.locator(LIST).count()
    const m = await page.evaluate(() => {
      const txt = (sel) => document.querySelector(sel)?.innerText.replace(/\s+/g, ' ').slice(0, 110) ?? null
      const small = [...document.querySelectorAll('main button, main a, main input, main [role=tab], main [role=radio]')].filter((e) => {
        const r = e.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && r.height < 40 && !e.closest('[data-scroll-ok]') && !e.closest('.chip')
      }).length
      return {
        sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
        sent: window.__sent ?? 0,
        overview: txt('.card-hero'),
        cards: document.querySelectorAll('.sw-cards > li').length,
        members: document.querySelectorAll('.sw-right ul > li').length,
        proposals: document.querySelectorAll('li[data-state]').length,
        timeline: document.querySelectorAll('.sw-timeline > li').length,
        status: txt('[data-testid=send-status]'),
        alerts: [...document.querySelectorAll('main [role=alert]')].map((e) => e.textContent?.replace(/\s+/g, ' ').trim().slice(0, 70)).filter(Boolean),
        smallTargets: small,
        over: [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && e.getBoundingClientRect().width > 0 && !e.closest('[data-scroll-ok]')).slice(0, 4).map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}:${Math.round(e.getBoundingClientRect().right)}`),
      }
    })
    if (!process.env.NO_SHOT) await page.screenshot({ path: `${OUT}/${name}-${w}x${h}-${theme}-${lang}.png`, fullPage: process.env.FULL !== '0' })
    const listAfter = await page.locator(LIST).count()
    const shotOk = !(await page.evaluate(() => window.__shrunk)) && listAfter === listBefore
    if (!shotOk && attempt < MAXTRY) {
      console.log(`  (${name} ${w}x${h}: the window shrank while the picture was taken, run again, attempt ${attempt})`)
      await context.close()
      continue
    }
    if (m.sideways || errors.length || stepError || m.over.length || !shotOk) problems++
    console.log(`${name} ${w}x${h} ${theme} ${lang}: ${JSON.stringify({ ...m, overview: m.overview?.slice(0, 70), shotOk, attempt })}${stepError ? ' STEP ' + stepError : ''}${errors.length ? ' ERRORS ' + errors.join('|') : ''}`)
    await context.close()
    break
  }
}
await browser.close()
process.exit(problems ? 1 : 0)
