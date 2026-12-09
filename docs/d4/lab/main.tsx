// Design lab for D4. It draws the real ProgressChart and Achievements (side by side, as on the home page) with made-up wallet
// data, so the cases a real test wallet is not in (no deposit yet, one deposit, a finished plan with every badge) can be
// looked at without signing anything. It is NOT part of the app: it lives under docs/ and is only served by the dev server.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { arcTestnet, mainnet } from 'viem/chains'
import { createConfig, http, WagmiProvider } from 'wagmi'
import { connect } from 'wagmi/actions'
import { mock } from 'wagmi/connectors'
import type { Hex } from 'viem'
import { Accordion } from '@/components/Accordion'
import { Achievements } from '@/components/Achievements'
import { ProgressChart } from '@/components/ProgressChart'
import { ThemedConnectKit } from '@/components/ThemedConnectKit'
import { I18nProvider } from '@/i18n'
import { computeAchievements, longestStreak } from '@/lib/achievements'
import { PlanStatus, requiredDepositRaw, type DrawRecord, type PlanData } from '@/lib/savings'
import '@/index.css'

const ADDR = '0xe9df08285a3c9be40b52c95710cd5b71f507525a' as const
const RATE = 26000n
const COMMIT = ('0x' + 'ab'.repeat(32)) as Hex
const q = new URLSearchParams(location.search)
const state = q.get('state') ?? 'busy'
const width = Number(q.get('width') ?? 1054)

const now = Math.floor(Date.now() / 1000)
const todayIndex = Math.floor(now / 86_400)

// A small repeatable "random": the same picture every time.
let seed = 7
const rand = () => {
  seed = (seed * 48271) % 2147483647
  return seed / 2147483647
}

function build(days: number, hitRate: number, pendingToday: boolean, completed: boolean) {
  const startDay = completed ? todayIndex - 365 : todayIndex - days
  const used = new Set<number>()
  const draws: DrawRecord[] = []
  for (let day = startDay; day < (completed ? todayIndex : todayIndex + 1); day++) {
    if (!completed && day < todayIndex && rand() > hitRate) continue // a missed day
    let number = 1 + Math.floor(rand() * 365)
    while (used.has(number)) number = (number % 365) + 1
    used.add(number)
    const isToday = day === todayIndex
    const paid = completed ? true : !(isToday && pendingToday)
    draws.push({
      number,
      day: BigInt(day),
      revealedAt: BigInt(day * 86_400 + 40_000),
      amount: requiredDepositRaw(number, RATE),
      paid,
      paidAt: paid ? BigInt(day * 86_400 + 41_000) : 0n,
      seed: COMMIT,
      blockHashUsed: COMMIT,
    })
  }
  const paidList = draws.filter((d) => d.paid)
  const plan: PlanData = {
    status: completed ? PlanStatus.Completed : PlanStatus.Active,
    startedAt: BigInt(startDay * 86_400),
    vndPerUsdc: RATE,
    remaining: 365 - draws.length,
    drawCount: draws.length,
    paidCount: paidList.length,
    lastCommitDayPlusOne: 0n,
    totalDeposited: paidList.reduce((s, d) => s + d.amount, 0n),
    pendingNumber: draws.some((d) => !d.paid) ? Number(draws.find((d) => !d.paid)!.number) : 0,
    pendingAmount: draws.find((d) => !d.paid)?.amount ?? 0n,
    commitment: COMMIT,
    commitBlock: 0n,
  }
  return { draws, plan, remainingSet: new Set(Array.from({ length: 365 }, (_, i) => i + 1).filter((n) => !used.has(n))) }
}

const data =
  state === 'fresh'
    ? build(3, 0, false, false) // started a few days ago, nothing deposited
    : state === 'single'
      ? build(0, 1, false, false) // started today: one point on the chart
      : state === 'completed'
        ? build(365, 1, false, true)
        : state === 'sparse'
          ? build(160, 0.35, false, false)
          : build(120, 0.7, false, false)
const paidDays = data.draws.filter((d) => d.paid).map((d) => Number(d.day))
const badges = computeAchievements({ paidCount: data.plan.paidCount, bestStreak: longestStreak(paidDays) })

function Providers({ children }: { children: ReactNode }) {
  const config = createConfig({ chains: [arcTestnet, mainnet], connectors: [mock({ accounts: [ADDR] })], transports: { [arcTestnet.id]: http(), [mainnet.id]: http() } })
  void connect(config, { connector: config.connectors[0] })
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

createRoot(document.getElementById('lab')!).render(
  <StrictMode>
    <Providers>
      <div id="lab-row" className="page-container" style={{ width }}>
        <div className="page-grid-fit">
          <div className="fit-7 [&>section]:h-full">
            <Accordion title="Tiền đã tiết kiệm theo thời gian" defaultOpen titleClassName="!text-xs" fill>
              <ProgressChart plan={data.plan} draws={data.draws} todayDay={todayIndex} />
            </Accordion>
          </div>
          <div className="fit-5 [&>section]:h-full">
            <Accordion title="Thành tựu" defaultOpen titleClassName="!text-xs">
              <Achievements list={badges} onShare={() => {}} />
            </Accordion>
          </div>
        </div>
      </div>
    </Providers>
  </StrictMode>,
)
