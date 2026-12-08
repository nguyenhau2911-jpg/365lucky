// Design lab for D2. It draws the real DrawCard and ProgressCard in each state they can be in, with made-up wallet data,
// so every state can be looked at without signing anything. It is NOT part of the app: it lives under docs/ and is
// only served by the dev server (the production build never includes it).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { arcTestnet, mainnet } from 'viem/chains'
import { createConfig, http, WagmiProvider } from 'wagmi'
import { connect } from 'wagmi/actions'
import { mock } from 'wagmi/connectors'
import type { Hex } from 'viem'
import { DrawCard as DrawCardAfter } from '@/components/DrawCard'
import { Greeting as GreetingAfter } from '@/components/Greeting'
import { ProgressCard as ProgressCardAfter } from '@/components/ProgressCard'
import { ThemedConnectKit } from '@/components/ThemedConnectKit'
import type { SavingsView } from '@/hooks/useSavings'
import type { useSavingsTx } from '@/hooks/useSavingsTx'
import { I18nProvider } from '@/i18n'
import { DrawState, PlanStatus, requiredDepositRaw, saveSecret, type DrawRecord, type PlanData } from '@/lib/savings'
import { DrawCard as DrawCardBefore } from './before/DrawCard'
import { Greeting as GreetingBefore } from './before/Greeting'
import { ProgressCard as ProgressCardBefore } from './before/ProgressCard'
import '@/index.css'

const ADDR = '0xe9df08285a3c9be40b52c95710cd5b71f507525a' as const
const RATE = 26000n
const TARGET = 2_569_030_000n
const COMMIT = ('0x' + 'ab'.repeat(32)) as Hex
const q = new URLSearchParams(location.search)
const state = q.get('state') ?? 'ready'
const version = q.get('version') ?? 'after'
const width = Number(q.get('width') ?? 600)

const now = Math.floor(Date.now() / 1000)
const todayIndex = Math.floor(now / 86_400)
const nextDayStart = (todayIndex + 1) * 86_400
const startDay = todayIndex - 28

const NUMBERS = [269, 143, 77, 301, 12, 188, 250, 99, 330]
function makeDraws(count: number, lastToday: boolean, lastPaid: boolean): DrawRecord[] {
  return NUMBERS.slice(0, count).map((number, i) => {
    const last = i === count - 1
    const day = last && lastToday ? todayIndex : startDay + 2 + i * 3
    const paid = last ? lastPaid : true
    return { number, day: BigInt(day), revealedAt: BigInt(day * 86_400 + 40_000), amount: requiredDepositRaw(number, RATE), paid, paidAt: paid ? BigInt(day * 86_400 + 41_000) : 0n, seed: COMMIT, blockHashUsed: COMMIT }
  })
}

interface Scenario {
  drawState: number
  draws: DrawRecord[]
  plan: Partial<PlanData>
  balance?: bigint
  allowance?: bigint
  connected?: boolean
  wrongChain?: boolean
  loading?: boolean
  secret?: boolean
}

function scenario(name: string): Scenario {
  const live = { status: PlanStatus.Active }
  switch (name) {
    case 'disconnected':
      return { drawState: DrawState.NoPlan, draws: [], plan: { status: PlanStatus.None }, connected: false }
    case 'wrongchain':
      return { drawState: DrawState.NoPlan, draws: [], plan: { status: PlanStatus.None }, wrongChain: true }
    case 'loading':
      return { drawState: DrawState.NoPlan, draws: [], plan: { status: PlanStatus.None }, loading: true }
    case 'noplan':
      return { drawState: DrawState.NoPlan, draws: [], plan: { status: PlanStatus.None } }
    case 'ready':
      return { drawState: DrawState.ReadyToDraw, draws: makeDraws(8, false, true), plan: live, secret: true }
    case 'preparing':
      return { drawState: DrawState.WaitingForBlock, draws: makeDraws(8, false, true), plan: live, secret: true }
    case 'recover':
      return { drawState: DrawState.NeedsCommit, draws: makeDraws(8, false, true), plan: live, secret: false }
    case 'due-approve': {
      const draws = makeDraws(9, true, false)
      return { drawState: DrawState.DepositDue, draws, plan: { ...live, pendingNumber: 330, pendingAmount: requiredDepositRaw(330, RATE) }, allowance: 0n, secret: true }
    }
    case 'due-approved': {
      const draws = makeDraws(9, true, false)
      return { drawState: DrawState.DepositDue, draws, plan: { ...live, pendingNumber: 330, pendingAmount: requiredDepositRaw(330, RATE) }, allowance: 5_000_000_000n, secret: true }
    }
    case 'due-lowbalance': {
      const draws = makeDraws(9, true, false)
      return { drawState: DrawState.DepositDue, draws, plan: { ...live, pendingNumber: 330, pendingAmount: requiredDepositRaw(330, RATE) }, allowance: 5_000_000_000n, balance: 1_000_000n, secret: true }
    }
    case 'done':
      return { drawState: DrawState.DoneToday, draws: makeDraws(9, true, true), plan: live, secret: true }
    case 'completed':
      return { drawState: DrawState.Completed, draws: makeDraws(9, false, true), plan: { status: PlanStatus.Completed, remaining: 0 }, secret: true }
    // Progress card scenarios reuse the draw scenarios above.
    default:
      return scenario('ready')
  }
}

const base = state === 'spinning' ? 'ready' : state.replace(/^p-/, '')
const sc = scenario(base === 'live' || base === 'none' ? 'ready' : base === 'blocked' ? 'due-approve' : base)
const draws = sc.draws
const paid = draws.filter((d) => d.paid)
const totalDeposited = paid.reduce((sum, d) => sum + d.amount, 0n)
const drawn = new Set(draws.map((d) => d.number))
const remainingList = Array.from({ length: 365 }, (_, i) => i + 1).filter((n) => !drawn.has(n))
const plan: PlanData = {
  status: PlanStatus.Active,
  startedAt: BigInt(startDay * 86_400),
  vndPerUsdc: RATE,
  remaining: sc.plan.status === PlanStatus.Completed ? 0 : remainingList.length,
  drawCount: draws.length,
  paidCount: paid.length,
  lastCommitDayPlusOne: 0n,
  totalDeposited,
  pendingNumber: 0,
  pendingAmount: 0n,
  commitment: COMMIT,
  commitBlock: 0n,
  ...sc.plan,
}
if (sc.secret) saveSecret(ADDR, COMMIT, ('0x' + '11'.repeat(32)) as Hex)

const view = {
  address: ADDR,
  planId: 1n,
  plan: state === 'p-none' ? { ...plan, status: PlanStatus.None, totalDeposited: 0n, remaining: 365, drawCount: 0 } : plan,
  draws: state === 'p-none' ? [] : draws,
  drawState: sc.drawState,
  instantDraws: false,
  commitBlock: 0n,
  nextDayStart,
  remainingList,
  remainingSet: new Set(state === 'p-none' ? Array.from({ length: 365 }, (_, i) => i + 1) : remainingList),
  vndPerUsdc: RATE,
  targetRaw: TARGET,
  balance: sc.balance ?? 804_970_000n,
  allowance: sc.allowance ?? 5_000_000_000n,
  blockNumber: 1n,
  isLoading: Boolean(sc.loading),
  isError: false,
  isFetching: false,
  refetchAll: async () => {},
} as unknown as SavingsView

const noop = async () => true
const actions = {
  busy: false,
  tx: { phase: 'idle' },
  dismiss: () => {},
  retry: async () => true,
  startPlan: noop,
  lockNumber: noop,
  deposit: noop,
  recommit: noop,
  approveUsdc: noop,
  cancelPlan: noop,
  withdraw: noop,
  withdrawAll: noop,
  setInstantDraws: noop,
} as unknown as ReturnType<typeof useSavingsTx>

function chainsFor(wrong: boolean) {
  return wrong ? ([mainnet, arcTestnet] as const) : ([arcTestnet, mainnet] as const)
}

function Providers({ children }: { children: ReactNode }) {
  const config = createConfig({
    chains: chainsFor(Boolean(sc.wrongChain)),
    connectors: [mock({ accounts: [ADDR] })],
    transports: { [arcTestnet.id]: http(), [mainnet.id]: http() },
  })
  if (sc.connected !== false) void connect(config, { connector: config.connectors[0] })
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={new QueryClient()}>
        <ThemedConnectKit>
          <I18nProvider>{children}</I18nProvider>
        </ThemedConnectKit>
      </QueryClientProvider>
    </WagmiProvider>
  )
}

const DrawCard = version === 'before' ? DrawCardBefore : DrawCardAfter
const Greeting = version === 'before' ? GreetingBefore : GreetingAfter
const ProgressCard = version === 'before' ? ProgressCardBefore : ProgressCardAfter
const which = state.startsWith('p-') ? 'progress' : 'draw'
const connected = sc.connected !== false && !sc.wrongChain

createRoot(document.getElementById('lab')!).render(
  <StrictMode>
    <Providers>
      <div id="lab-card" style={{ width }}>
        {which === 'draw' ? (
          <DrawCard view={view} actions={actions} hero={connected && !sc.loading ? <Greeting view={view} todayDay={todayIndex} /> : undefined} />
        ) : (
          <ProgressCard
            plan={view.plan}
            draws={view.draws}
            remainingSet={view.remainingSet}
            todayDay={todayIndex}
            targetRaw={view.targetRaw}
            vndPerUsdc={view.vndPerUsdc}
            busy={false}
            onWithdrawAll={() => {}}
          />
        )}
      </div>
    </Providers>
  </StrictMode>,
)
