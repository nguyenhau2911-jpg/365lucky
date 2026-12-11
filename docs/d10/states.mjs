// D10: the Group fund page in each state, in a real browser, with a stand-in wallet and a stand-in network.
// Nothing real is signed or sent: the wallet answers eth_sendTransaction with a made-up hash that never reaches the chain, and the
// stand-in network answers the group fund and USDC questions with lab data (made-up members, balances, rules, votes and cases).
// Everything else (chain id, the VND rate, gas estimates) is the real answer from the chain.
// Usage: PLAYWRIGHT_CORE=/tmp/pw/node_modules/playwright-core CHROME=... BASE_URL=http://localhost:4174 OUT=docs/d10/states bun docs/d10/states.mjs
// Options: SCEN=a,b  SIZES=1440x900,390x844  THEMES=dark  LANGS=vi  NO_SHOT=1  FULL=0  MAXTRY=3
import { mkdirSync } from 'node:fs'
import { decodeFunctionData, decodeFunctionResult, encodeFunctionResult, keccak256, multicall3Abi, toFunctionSelector, pad, toHex } from 'viem'
import { groupFundAbi } from '../../src/abi/groupFund.ts'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:4174'
const MAXTRY = Number(process.env.MAXTRY ?? 3)
// LIST_SEL is something only the fund list shows, CARD_SEL is a fund button in it. They can be changed to run the same steps against the old page.
const LIST = process.env.LIST_SEL ?? '.sw-cards'
const CARD = process.env.CARD_SEL ?? '.sw-cards button'
const OUT = process.env.OUT ?? 'docs/d10/states'
const ACCOUNT = '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const GROUP = '0xfeee82550ed4fcda54376aa0d5d48c63d30f6438'
const USDC = '0x3600000000000000000000000000000000000000'
const HASH0 = '0x' + '00'.repeat(32)
const FAKE_HASH = '0x' + 'ab'.repeat(32)
const B = '0x2222222222222222222222222222222222222222'
const C = '0x3333333333333333333333333333333333333333'
const D = '0x4444444444444444444444444444444444444444'
const E = '0x9999999999999999999999999999999999999999'
const CODE = '0x' + '0123456789abcdef'.repeat(2)
const OTHER_CODE = '0x' + 'fedcba9876543210'.repeat(2)
const SIZES = (process.env.SIZES ?? '1440x900,390x844').split(',').map((s) => s.split('x').map(Number))
const THEMES = (process.env.THEMES ?? 'dark').split(',')
const LANGS = (process.env.LANGS ?? 'vi').split(',')
const NAV = { vi: { group: 'Quỹ nhóm', menu: 'Menu chính' }, en: { group: 'Group fund', menu: 'Main menu' } }
const usdc = (n) => BigInt(Math.round(n * 1_000_000))
const now = Math.floor(Date.now() / 1000)
const DAY = 86_400
const HOUR = 3600

// ---- Lab data --------------------------------------------------------------------------------------------------------------
const rule = (o) => ({ minFine: usdc(20), maxFine: usdc(50), active: true, totalFined: 0n, timesFined: 0n, textHash: HASH0, ...o })
const ballot = (o) => ({ deadline: BigInt(now + 30 * HOUR), yes: 1, no: 0, needed: 3, eligible: 4, ...o })
const member = (o) => ({ joined: true, deposit: usdc(40), contributed: usdc(45), debt: 0n, finesPaid: 0n, fineCount: 0n, openCases: 0n, joinedAt: BigInt(now - 9 * DAY), vestFrom: BigInt(now - 2 * DAY), openUntil: 0n, confirmedCases: 0, exitFreeFrom: 0n, ...o })
const kase = (o) => ({ accused: B, reporter: ACCOUNT, ruleId: 0n, minFine: usdc(20), maxFine: usdc(50), allowWaive: true, confirmedAt: BigInt(now - 4 * HOUR), ballot: ballot({}), status: 0, commitBlock: 0n, outcome: 0, fine: 0n, ...o })
const spend = (o) => ({ proposer: ACCOUNT, recipient: E, amount: usdc(50), ballot: ballot({ yes: 3 }), status: 0, ...o })
const prop = (o) => ({ proposer: B, kind: 0, ruleId: 0n, rule: { minFine: usdc(10), maxFine: usdc(30), textHash: HASH0 }, ballot: ballot({}), status: 0, ...o })

const CASES = {
  mine: [
    kase({ accused: B, reporter: ACCOUNT, ruleId: 0n, status: 0, ballot: ballot({ yes: 1, no: 1 }) }),
    kase({ accused: ACCOUNT, reporter: C, ruleId: 1n, status: 0, ballot: ballot({ yes: 2, no: 0 }) }),
    kase({ accused: C, reporter: B, ruleId: 0n, status: 2, ballot: ballot({ yes: 1, no: 3, needed: 3 }) }),
    kase({ accused: ACCOUNT, reporter: D, ruleId: 0n, status: 1 }),
    kase({ accused: D, reporter: B, ruleId: 0n, status: 4, outcome: 3, fine: usdc(30) }),
    kase({ accused: C, reporter: D, ruleId: 1n, status: 0, ballot: ballot({ yes: 1, no: 0 }) }),
  ],
  spinning: [kase({ accused: C, reporter: B, status: 3, commitBlock: 9_000_000_000n }), kase({ accused: D, reporter: B, status: 4, outcome: 3, fine: usdc(30) })],
  fined: [kase({ accused: D, reporter: B, status: 4, outcome: 3, fine: usdc(30) })],
  none: [],
}
const RULES = [
  rule({ minFine: usdc(20), maxFine: usdc(50), totalFined: usdc(90), timesFined: 3n }),
  rule({ minFine: usdc(30), maxFine: usdc(50), totalFined: usdc(30), timesFined: 1n }),
  rule({ minFine: usdc(10), maxFine: usdc(20) }),
]
const fund = (o) => ({ status: 0, admin: ACCOUNT, goal: usdc(500), maxMembers: 6, allowWaive: true, minDeposit: usdc(10), fineCap: usdc(50), inviteHash: HASH0, pool: usdc(45), totalDeposits: usdc(180), members: [ACCOUNT, B, C, D], rules: RULES, proposals: [], cases: [], spends: [], memberData: {}, ...o })
const FUNDS = {
  1: fund({
    proposals: [
      prop({ proposer: B, kind: 0, status: 0 }),
      prop({ proposer: C, kind: 1, ruleId: 1n, status: 1, ballot: ballot({ yes: 3 }) }),
      prop({ proposer: B, kind: 2, ruleId: 2n, status: 2, ballot: ballot({ yes: 1, no: 3 }) }),
    ],
    spends: [
      spend({ proposer: B, amount: usdc(35), ballot: ballot({ yes: 1 }) }),
      spend({ proposer: B, amount: usdc(20), recipient: C, status: 1, ballot: ballot({ yes: 3 }) }),
      spend({ proposer: C, amount: usdc(10), status: 3, ballot: ballot({ yes: 0 }) }),
      spend({ proposer: ACCOUNT, amount: usdc(50), ballot: ballot({ yes: 3 }) }),
    ],
    memberData: {
      [ACCOUNT]: member({ deposit: usdc(60), contributed: usdc(70), fineCount: 1n, finesPaid: usdc(20) }),
      [B]: member({ deposit: usdc(50), contributed: usdc(55), fineCount: 2n, finesPaid: usdc(55) }),
      [C]: member({ deposit: usdc(40), contributed: usdc(40), debt: usdc(10) }),
      [D]: member({ deposit: usdc(30), contributed: usdc(30) }),
    },
  }),
  2: fund({ status: 1, admin: B, goal: usdc(300), members: [ACCOUNT, B], pool: usdc(5), totalDeposits: usdc(60), rules: [RULES[0]], memberData: { [ACCOUNT]: member({ deposit: usdc(25) }), [B]: member({ deposit: usdc(35) }) } }),
  3: fund({ admin: B, goal: usdc(120), members: [ACCOUNT, B, C], pool: 0n, totalDeposits: usdc(30), rules: [RULES[0], RULES[1]], memberData: { [ACCOUNT]: member({ deposit: usdc(10) }), [B]: member({ deposit: usdc(10) }), [C]: member({ deposit: usdc(10) }) } }),
  4: fund({ admin: B, goal: usdc(150), maxMembers: 8, minDeposit: usdc(5), members: [B, C, D], inviteHash: keccak256(CODE), pool: usdc(10), totalDeposits: usdc(45), rules: [RULES[0], RULES[1]], memberData: {} }),
  5: fund({ admin: B, maxMembers: 2, members: [B, C], inviteHash: keccak256(CODE), rules: [RULES[0]], memberData: {} }),
  6: fund({ status: 1, admin: B, members: [B, C], rules: [RULES[0]], memberData: {} }),
  7: fund({ admin: ACCOUNT, goal: usdc(80), members: [ACCOUNT], pool: 0n, totalDeposits: usdc(5), rules: [RULES[0]], memberData: { [ACCOUNT]: member({ deposit: usdc(5) }) } }),
}
const NAMES = { 1: ['Friday football', 'New kit'], 2: ['Trip jar with a very long name that has to wrap on small screens', 'Beach week'], 3: ['Book club', 'Library card'], 4: ['Chess night', 'A new set'], 5: ['Full house', 'Table'], 6: ['Old garden fund', 'Tools'], 7: ['New fund', 'Goal'] }
const IDS = { full: [1, 2, 3], empty: [], viewer: [4] }

const ev = (type, fundId, o = {}) => ({ type, fundId, args: {}, block: 1, logIndex: 0, ts: now, tx: FAKE_HASH, ...o })
const EVENTS = [
  ...Object.entries(NAMES).map(([id, [name, goalName]]) => ev('FundCreated', Number(id), { args: { name, goalName, creator: ACCOUNT } })),
  ...[0, 1, 2].map((r) => ev('RuleDefined', 1, { args: { ruleId: String(r), name: ['Late to the match', 'No show', 'Forgot the ball'][r], description: ['Arriving after kickoff', 'Missing a match without telling the group', 'Bringing no ball'][r] } })),
  ...[2, 3, 4, 5, 6].flatMap((f) => [ev('RuleDefined', f, { args: { ruleId: '0', name: 'Late to the meeting', description: 'Arriving after the start' } }), ev('RuleDefined', f, { args: { ruleId: '1', name: 'No show', description: 'Missing it without telling the group' } })]),
  ev('RuleProposed', 1, { itemId: 1, args: { 'rule.name': 'No phones on the pitch', 'rule.description': 'Phones stay in the bag during the match' } }),
  ev('RuleProposed', 1, { itemId: 2, args: { 'rule.name': 'No show', 'rule.description': 'Missing a match without telling the group' } }),
  ev('CaseReported', 1, { itemId: 1, args: { accused: B, ruleId: '0', note: 'Arrived 20 minutes late', reporter: ACCOUNT } }),
  ev('CaseReported', 1, { itemId: 2, args: { accused: ACCOUNT, ruleId: '1', note: 'Missed the Thursday match', reporter: C } }),
  ev('CaseReported', 1, { itemId: 3, args: { accused: C, ruleId: '0', note: 'Late again', reporter: B } }),
  ev('CaseReported', 1, { itemId: 4, args: { accused: ACCOUNT, ruleId: '0', note: 'Left early without telling anyone', reporter: D } }),
  ev('CaseReported', 1, { itemId: 5, args: { accused: D, ruleId: '0', note: 'Forgot the kit, third time', reporter: B } }),
  ev('CaseReported', 1, { itemId: 8, args: { accused: B, ruleId: '1', note: 'Did not show up', reporter: C } }),
  ev('CaseReported', 1, { itemId: 9, args: { accused: C, ruleId: '0', note: 'Ten minutes late', reporter: B } }),
  ev('CaseReported', 1, { itemId: 6, args: { accused: C, ruleId: '1', note: 'Skipped the team dinner', reporter: D } }),
  ev('CaseVoted', 1, { itemId: 1, args: { voter: ACCOUNT } }),
  ev('SpinFinalized', 1, { itemId: 5, ts: now - 3 * DAY, args: { outcome: '3', fine: '30000000' } }),
  ev('SpinFinalized', 1, { itemId: 8, ts: now - 2 * DAY, args: { outcome: '1', fine: '40000000' } }),
  ev('SpinFinalized', 1, { itemId: 9, ts: now - DAY, args: { outcome: '8', fine: '0' } }),
  ev('SpendProposed', 1, { itemId: 1, args: { reason: 'Team photo prints' } }),
  ev('SpendProposed', 1, { itemId: 2, args: { reason: 'New match ball' } }),
  ev('SpendProposed', 1, { itemId: 3, args: { reason: 'Tournament entry fee' } }),
  ev('SpendProposed', 1, { itemId: 4, args: { reason: 'Pitch hire for the month' } }),
  ev('SpendVoted', 1, { itemId: 1, args: { voter: ACCOUNT } }),
].map((e, i) => ({ ...e, block: 10 + i, logIndex: i }))

// ---- Steps -----------------------------------------------------------------------------------------------------------------
// Opens one fund from the list. It does not retry: if the fund page does not show within 6 seconds the step fails and says what the page did.
const open = (name) => async (p) => {
  const card = p.locator(CARD, { hasText: name }).first()
  await card.click()
  try {
    await p.locator(LIST).waitFor({ state: 'detached', timeout: 6000 })
  } catch {
    throw new Error(`fund "${name}" did not open; navigations=${p.__navs?.length}; cards=${await p.locator(`${LIST} > li`).count()}`)
  }
  await p.waitForTimeout(2200)
  if ((await p.locator(LIST).count()) > 0) throw new Error(`fund "${name}" opened and then the list came back; navigations=${p.__navs?.length}`)
}
const tab = (id) => async (p) => {
  await p.locator(`#gf-tab-${id}`).click()
  await p.waitForTimeout(3000)
}
const openTab = (name, id) => async (p) => (await open(name)(p), await tab(id)(p))
const FOOT = 'Friday'
const R = '.sw-right'
const L = '.sw-left'
const create = (p) => p.locator('.card-hero button.btn-primary').click()
const fillCreate = async (p) => {
  await create(p)
  await p.waitForTimeout(800)
  const s = p.locator(`${L} > section`)
  await s.nth(0).locator('input').nth(0).fill('Friday football')
  await s.nth(0).locator('input').nth(1).fill('New kit')
  await s.nth(0).locator('input').nth(2).fill('200')
  await s.nth(2).locator('button.btn-ghost').nth(0).click()
  await s.nth(3).locator('input[inputmode]').first().fill('5')
  await p.waitForTimeout(500)
}
const submitCreate = (p) => p.locator(`${R} button.btn-primary`).click()
const joinUrl = (id, code) => `?quy=${id}${code ? `&ma=${code}` : ''}`
const fillJoin = async (p, amount) => {
  await p.locator(`${R} input[inputmode]`).first().fill(amount)
  await p.locator(`${R} input[type=checkbox]`).check()
  await p.waitForTimeout(400)
}

const SCENARIOS = {
  disconnected: { connect: false },
  'list-empty': { world: 'empty' },
  'list-loading': { delayMs: 12000, wait: 2500 },
  list: {},
  'list-hidden': { hide: true },
  'list-vnd': { vnd: true },
  create: { go: create },
  'create-filled': { go: fillCreate },
  'create-invalid': { go: async (p) => (await create(p), await p.waitForTimeout(500), await submitCreate(p)) },
  'create-wallet': { go: async (p) => (await fillCreate(p), await submitCreate(p)), send: 'hang', wait: 1500 },
  'create-processing': { go: async (p) => (await fillCreate(p), await submitCreate(p)), receipt: 'none', allowance: usdc(100), wait: 2500 },
  'create-success': { go: async (p) => (await fillCreate(p), await submitCreate(p)), receipt: 'success', grow: true, allowance: usdc(100), wait: 4500 },
  'create-failed': { go: async (p) => (await fillCreate(p), await submitCreate(p)), receipt: 'revert', allowance: usdc(100), wait: 2500 },
  'create-rejected': { go: async (p) => (await fillCreate(p), await submitCreate(p)), send: 'reject', allowance: usdc(100), wait: 1800 },
  'join-code': { url: joinUrl(4, CODE), go: (p) => p.waitForTimeout(500) },
  'join-filled': { url: joinUrl(4, CODE), go: (p) => fillJoin(p, '10') },
  'join-error': { url: joinUrl(4, CODE), go: async (p) => (await p.locator(`${R} button.btn-primary`).click(), await p.waitForTimeout(500)) },
  'join-nocode': { url: joinUrl(4) },
  'join-badcode': { url: joinUrl(4, OTHER_CODE) },
  'join-full': { url: joinUrl(5, CODE) },
  'join-closed': { url: joinUrl(6, CODE) },
  'join-already': { url: joinUrl(1) },
  'join-wallet': { url: joinUrl(4, CODE), go: async (p) => (await fillJoin(p, '10'), await p.locator(`${R} button.btn-primary`).click()), send: 'hang', allowance: usdc(100), wait: 1500 },
  'join-success': { url: joinUrl(4, CODE), go: async (p) => (await fillJoin(p, '10'), await p.locator(`${R} button.btn-primary`).click()), receipt: 'success', allowance: usdc(100), wait: 2500 },
  'join-rejected': { url: joinUrl(4, CODE), go: async (p) => (await fillJoin(p, '10'), await p.locator(`${R} button.btn-primary`).click()), send: 'reject', allowance: usdc(100), wait: 1800 },
  detail: { go: open(FOOT), events: 'seed' },
  'detail-member': { go: open(FOOT), events: 'seed', admin: B },
  'detail-closed': { go: open('Trip jar'), events: 'seed' },
  'detail-viewer': { world: 'viewer', go: open('Chess'), events: 'seed' },
  'detail-hidden': { go: open(FOOT), events: 'seed', hide: true },
  'detail-vnd': { go: open(FOOT), events: 'seed', vnd: true },
  'admin-confirm': { go: async (p) => (await open(FOOT)(p), await p.locator(`${R} .sw-o6 .btn-ghost`).last().click(), await p.waitForTimeout(400)), events: 'seed' },
  'tab-loading': { go: async (p) => (await open(FOOT)(p), (SC.cur.delayMs = 15000), await p.locator('#gf-tab-rules').click(), await p.waitForTimeout(1500)), events: 'seed' },
  'deposit-typed': { go: async (p) => (await open(FOOT)(p), await p.locator(`${R} .sw-o2 input`).fill('5')), events: 'seed' },
  'deposit-too-much': { go: async (p) => (await open(FOOT)(p), await p.locator(`${R} .sw-o2 input`).fill('500')), events: 'seed' },
  'deposit-wallet': { go: async (p) => (await open(FOOT)(p), await p.locator(`${R} .sw-o2 input`).fill('5'), await p.locator(`${R} .sw-o2 button.btn-primary`).click()), events: 'seed', send: 'hang', wait: 1500 },
  'deposit-success': { go: async (p) => (await open(FOOT)(p), await p.locator(`${R} .sw-o2 input`).fill('5'), await p.locator(`${R} .sw-o2 button.btn-primary`).click()), events: 'seed', allowance: usdc(100), receipt: 'success', wait: 2500 },
  'deposit-failed': { go: async (p) => (await open(FOOT)(p), await p.locator(`${R} .sw-o2 input`).fill('5'), await p.locator(`${R} .sw-o2 button.btn-primary`).click()), events: 'seed', allowance: usdc(100), receipt: 'revert', wait: 2500 },
  'deposit-rejected': { go: async (p) => (await open(FOOT)(p), await p.locator(`${R} .sw-o2 input`).fill('5'), await p.locator(`${R} .sw-o2 button.btn-primary`).click()), events: 'seed', send: 'reject', wait: 1800 },
  rules: { go: openTab(FOOT, 'rules'), events: 'seed' },
  'rules-form': { go: async (p) => (await openTab(FOOT, 'rules')(p), await p.locator(`${R} button[aria-expanded]`).click(), await p.waitForTimeout(500)), events: 'seed' },
  'rules-form-error': { go: async (p) => (await openTab(FOOT, 'rules')(p), await p.locator(`${R} button[aria-expanded]`).click(), await p.locator(`${R} div.inner button.btn-primary`).first().click(), await p.waitForTimeout(500)), events: 'seed' },
  'rules-vote-wallet': { go: async (p) => (await openTab(FOOT, 'rules')(p), await p.locator(`${R} li button.btn-primary`).first().click()), events: 'seed', send: 'hang', wait: 1500 },
  'rules-vote-success': { go: async (p) => (await openTab(FOOT, 'rules')(p), await p.locator(`${R} li button.btn-primary`).first().click()), events: 'seed', receipt: 'success', wait: 2500 },
  'rules-vote-rejected': { go: async (p) => (await openTab(FOOT, 'rules')(p), await p.locator(`${R} li button.btn-primary`).first().click()), events: 'seed', send: 'reject', wait: 1800 },
  cases: { go: openTab(FOOT, 'cases'), events: 'seed' },
  'cases-error': { go: async (p) => (await openTab(FOOT, 'cases')(p), await p.locator(`${R} button.btn-primary`).click(), await p.waitForTimeout(500)), events: 'seed' },
  'cases-vote-wallet': { go: async (p) => (await openTab(FOOT, 'cases')(p), await p.locator(`${L} li:has(.gf-seg) button.btn-primary`).first().click()), events: 'seed', send: 'hang', wait: 1500 },
  'cases-vote-failed': { go: async (p) => (await openTab(FOOT, 'cases')(p), await p.locator(`${L} li:has(.gf-seg) button.btn-primary`).first().click()), events: 'seed', receipt: 'revert', wait: 2500 },
  'cases-vote-rejected': { go: async (p) => (await openTab(FOOT, 'cases')(p), await p.locator(`${L} li:has(.gf-seg) button.btn-primary`).first().click()), events: 'seed', send: 'reject', wait: 1800 },
  'cases-member': { go: openTab(FOOT, 'cases'), events: 'seed', admin: B },
  'cases-closed': { go: openTab('Trip jar', 'cases'), events: 'seed' },
  'spin-mine': { go: openTab(FOOT, 'spin'), events: 'seed', cases: 'mine' },
  'spin-spinning': { go: openTab(FOOT, 'spin'), events: 'seed', cases: 'spinning' },
  'spin-fined': { go: openTab(FOOT, 'spin'), events: 'seed', cases: 'fined' },
  'spin-none': { go: openTab(FOOT, 'spin'), events: 'seed', cases: 'none' },
  'spin-wallet': { go: async (p) => (await openTab(FOOT, 'spin')(p), await p.locator(`${L} button.btn-primary`).first().click()), events: 'seed', cases: 'mine', send: 'hang', wait: 1500 },
  'spin-rejected': { go: async (p) => (await openTab(FOOT, 'spin')(p), await p.locator(`${L} button.btn-primary`).first().click()), events: 'seed', cases: 'mine', send: 'reject', wait: 1800 },
  spend: { go: openTab(FOOT, 'spend'), events: 'seed' },
  'spend-form': { go: async (p) => (await openTab(FOOT, 'spend')(p), await p.locator(`${R} button[aria-expanded]`).click(), await p.waitForTimeout(500)), events: 'seed' },
  'spend-form-error': { go: async (p) => (await openTab(FOOT, 'spend')(p), await p.locator(`${R} button[aria-expanded]`).click(), await p.locator(`${R} div.inner button.btn-primary`).click(), await p.waitForTimeout(500)), events: 'seed' },
  'spend-execute-wallet': { go: async (p) => (await openTab(FOOT, 'spend')(p), await p.locator(`${L} li button.btn-primary`, { hasText: /^(Execute|Thực thi)$/ }).first().click()), events: 'seed', send: 'hang', wait: 1500 },
  'spend-closed': { go: openTab('Trip jar', 'spend'), events: 'seed' },
  hall: { go: openTab(FOOT, 'hall'), events: 'seed' },
  'hall-empty': { go: openTab('#1', 'hall'), events: 'none' },
  'hall-loading': { go: openTab('#1', 'hall'), events: 'slow' },
  'hall-error': { go: openTab('#1', 'hall'), events: 'error' },
}
const SC = { cur: null }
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
const enc = (functionName, result) => encodeFunctionResult({ abi: groupFundAbi, functionName, result })
const answerGroup = (sc, data) => {
  const { functionName, args } = decodeFunctionData({ abi: groupFundAbi, data })
  const f = (id) => {
    const base = FUNDS[Number(id)]
    if (!base) throw new Error(`no lab fund ${id}`)
    return Number(id) === 1 ? { ...base, admin: sc.admin ?? base.admin, cases: CASES[sc.cases ?? 'mine'] } : base
  }
  const ids = () => [...IDS[sc.world ?? 'full'], ...(sc.__grown ? [7] : [])]
  switch (functionName) {
    case 'fundsOfPage': return enc(functionName, ids().map((i) => BigInt(i)))
    case 'getFund': {
      const x = f(args[0])
      return enc(functionName, {
        goalAmount: x.goal, admin: x.admin, status: x.status, maxMembers: x.maxMembers, allowWaive: x.allowWaive, minDeposit: x.minDeposit, fineCap: x.fineCap, inviteHash: x.inviteHash,
        pool: x.pool, totalDeposits: x.totalDeposits, rulesVersion: 1n, rulesHash: '0x' + '11'.repeat(32), memberCount: BigInt(x.members.length), ruleCount: BigInt(x.rules.length),
        ruleProposalCount: BigInt(x.proposals.length), caseCount: BigInt(x.cases.length), spendCount: BigInt(x.spends.length), membershipEpoch: 1, activeRules: x.rules.filter((r) => r.active).length, members: x.members,
      })
    }
    case 'getMember': {
      const x = f(args[0])
      const m = x.memberData[Object.keys(x.memberData).find((k) => k.toLowerCase() === String(args[1]).toLowerCase()) ?? '']
      return enc(functionName, m ?? member({ joined: false, deposit: 0n, contributed: 0n, joinedAt: 0n, vestFrom: 0n }))
    }
    case 'getRule': return enc(functionName, f(args[0]).rules[Number(args[1])])
    case 'getCase': return enc(functionName, f(args[0]).cases[Number(args[1]) - 1])
    case 'getRuleProposal': return enc(functionName, f(args[0]).proposals[Number(args[1]) - 1])
    case 'getSpend': return enc(functionName, f(args[0]).spends[Number(args[1]) - 1])
    default: return undefined
  }
}
const num = (v) => pad(toHex(BigInt(v)), { size: 32 })
const answer = (sc, to, data) => {
  const t = to.toLowerCase()
  try {
    if (t === GROUP) return answerGroup(sc, data)
    if (t === USDC) {
      const sel = data.slice(0, 10)
      if (sel === toFunctionSelector('balanceOf(address)')) return num(sc.wallet ?? usdc(50))
      if (sel === toFunctionSelector('allowance(address,address)')) return num(sc.allowance ?? 0n)
    }
  } catch (e) {
    // A stand-in answer that cannot be built must never be hidden: the real chain would answer instead.
    if (t === GROUP) { let d = ''; try { const x = decodeFunctionData({ abi: groupFundAbi, data }); d = x.functionName + ' ' + x.args.map(String).join(',') } catch { d = '?' } console.log('STAND-IN ERROR', d, String(e).split('\n')[0].slice(0, 120)) }
    return undefined
  }
  return undefined
}
const receiptFor = (kind) => ({
  transactionHash: FAKE_HASH, transactionIndex: '0x0', blockHash: '0x' + 'cd'.repeat(32), blockNumber: '0x1', from: ACCOUNT, to: GROUP, cumulativeGasUsed: '0x5208', gasUsed: '0x5208',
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
        if (sc.receipt === 'success' && sc.grow) sc.__grown = true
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
for (const [name, base] of Object.entries(SCENARIOS)) {
  if (only && !only.includes(name)) continue
  for (const lang of LANGS) for (const theme of THEMES) for (const [w, h] of SIZES) for (let attempt = 1; attempt <= MAXTRY; attempt++) {
    // Each run gets its own copy of the scenario, so a step that changes it (the slow network) never leaks into the next run.
    const sc = { ...base, __grown: false }
    SC.cur = sc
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
    }, { lang, theme, hide: sc.hide, vnd: sc.vnd, events: sc.events ?? 'seed', cacheKey: `lucky365-group-events:${GROUP}`, seed: EVENTS })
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
    await page.goto(`${BASE}/${sc.url ?? ''}`, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(1500)
    if (sc.connect !== false) {
      await page.getByRole('button', { name: /Connect Wallet/i }).first().click({ timeout: 20000 })
      await page.getByText('Browser Wallet').click({ timeout: 20000 })
      await page.waitForTimeout(sc.delayMs ? 500 : 2500)
    }
    if (w < 640) await page.getByRole('button', { name: NAV[lang].menu }).first().click()
    await page.getByRole('button', { name: NAV[lang].group }).first().click()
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
        members: document.querySelectorAll('.sw-left ul > li').length,
        segs: document.querySelectorAll('.gf-seg').length,
        tab: document.querySelector('.gf-tab[aria-selected=true]')?.id ?? null,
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
