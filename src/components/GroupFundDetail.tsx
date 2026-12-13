import { useState } from 'react'
import { ArrowLeft, CheckCircle2, Crown, Dices, Eye, Gavel, HandCoins, LayoutDashboard, Lock, Scale, Target, Trophy, Users, type LucideIcon } from 'lucide-react'
import { BalanceToggle } from '@/components/BalanceToggle'
import { GroupCases } from '@/components/GroupCases'
import { GroupHall } from '@/components/GroupHall'
import { GroupOverview } from '@/components/GroupOverview'
import { GroupRules } from '@/components/GroupRules'
import { GroupSpend } from '@/components/GroupSpend'
import { GroupSpin } from '@/components/GroupSpin'
import type { GroupEvents } from '@/hooks/useGroupEvents'
import { useMoney } from '@/hooks/useMoney'
import { useQueryClient } from '@tanstack/react-query'
import { useGroupFund, type FundParts, type GroupWallet } from '@/hooks/useGroupFund'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { FUND_STATUS, goalPct } from '@/lib/groupFund'
import { fundTexts } from '@/lib/groupText'
import { MASKED, useHideBalance } from '@/lib/prefs'

const TABS = ['overview', 'rules', 'cases', 'spin', 'spend', 'hall'] as const
type Tab = (typeof TABS)[number]

/** What each tab reads onchain, beyond the fund and your membership. */
const PARTS: Record<Tab, FundParts> = {
  overview: {},
  rules: { rules: true, proposals: 20 },
  cases: { rules: true, cases: 30 },
  spin: { cases: 30 },
  spend: { spends: 20 },
  hall: {},
}

const TAB_ICONS: Record<Tab, LucideIcon> = { overview: LayoutDashboard, rules: Scale, cases: Gavel, spin: Dices, spend: HandCoins, hall: Trophy }

interface Props {
  id: number
  wallet: GroupWallet
  events: GroupEvents
  onBack: () => void
}

/** One fund with its tabs: overview, rules, violations, wheel, spending and the hall of fame and shame. */
export function GroupFundDetail({ id, wallet, events, onBack }: Props) {
  const { t, locale } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()
  const fundId = BigInt(id)
  const [tab, setTab] = useState<Tab>('overview')
  // Only the open tab reads its own lists from the chain; the others are read when you open them (and stay cached).
  const data = useGroupFund(fundId, PARTS[tab])
  const texts = fundTexts(events.events, id, wallet.address)
  const fund = data.fund
  const queryClient = useQueryClient()

  const total = fund ? BigInt(fund.pool) + BigInt(fund.totalDeposits) : 0n
  const goal = fund ? BigInt(fund.goalAmount) : 0n
  const pct = fund ? goalPct(total, goal) : 0
  const reached = fund !== undefined && goal > 0n && pct >= 100
  const closed = fund?.status === FUND_STATUS.Closed
  const title = texts.name || `#${id}`

  return (
    <div className="space-y-5">
      <header className="card-hero p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={onBack} className="inline-flex min-h-[44px] items-center gap-1 pr-2 text-sm font-semibold" style={{ color: 'var(--link)' }}>
            <ArrowLeft className="size-4" aria-hidden /> {t('gf.back')}
          </button>
          <BalanceToggle />
        </div>
        <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="display flex items-center gap-2 break-words text-2xl font-bold sm:text-3xl">
              <Users className="size-6 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden /> <span className="min-w-0 break-words">{title}</span>
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm" style={{ color: 'var(--muted)' }}>
              <span className="tabular-nums">{t('gf.card.id', { id: String(id) })}</span>
              <span aria-hidden>·</span>
              <span className="tabular-nums">{fund ? t('gf.card.members', { n: Number(fund.memberCount), max: Number(fund.maxMembers) }) : t('gf.loading')}</span>
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {fund && (
                <span className={closed ? 'chip' : 'chip chip-mint'}>
                  {closed ? <Lock className="size-3.5" aria-hidden /> : <CheckCircle2 className="size-3.5" aria-hidden />}
                  {closed ? t('gf.closedChip') : t('gf.d.stateOpen')}
                </span>
              )}
              {data.isAdmin && (
                <span className="chip chip-gold">
                  <Crown className="size-3.5" aria-hidden /> {t('gf.d.roleAdmin')}
                </span>
              )}
              {fund && (
                <span className="chip">
                  {data.isMember ? <Users className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
                  {data.isMember ? t('gf.d.roleMember') : t('gf.d.roleView')}
                </span>
              )}
            </div>
          </div>
        </div>

        {fund && (
          <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:items-end">
            <div>
              <p className="text-sm font-semibold" style={{ color: 'var(--ink-2)' }}>
                {t('gf.d.total')}
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <span className="display min-w-0 break-all text-4xl font-bold leading-none tabular-nums">{hidden ? MASKED : money.num(total)}</span>
                <span className="text-base font-semibold" style={{ color: 'var(--accent)' }}>
                  USDC
                </span>
              </div>
              {money.showVnd && (
                <p className="mt-1 text-base font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
                  ≈ {hidden ? MASKED : (money.vndOf(total) ?? '...')}
                </p>
              )}
            </div>
            <div>
              <div className="flex items-center justify-between gap-2 text-xs" style={{ color: 'var(--muted)' }}>
                <span className="inline-flex min-w-0 items-center gap-1">
                  <Target className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate">{t('gf.o.goal', { name: texts.goalName || '-' })}</span>
                </span>
                <span className="shrink-0 font-bold tabular-nums" style={{ color: reached ? 'var(--paid)' : 'var(--ink-2)' }}>
                  {reached ? t('gf.o.reached') : `${pct.toLocaleString(locale, { maximumFractionDigits: 1 })}%`}
                </span>
              </div>
              <div className="sw-track mt-1.5" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label={t('gf.o.goal', { name: texts.goalName || '-' })}>
                <div className="sw-fill" data-done={reached ? '1' : '0'} style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                <span>
                  {hidden ? MASKED : money.usdc(total)} / {money.both(goal)}
                </span>
                {!reached && !hidden && goal > total && <span>{t('gf.d.goalLeft', { amount: money.usdc(goal - total) })}</span>}
              </p>
            </div>
          </div>
        )}
      </header>

      <div className="gf-tabs" role="tablist" aria-label={title} data-scroll-ok>
        {TABS.map((k) => {
          const Icon = TAB_ICONS[k]
          return (
            <button key={k} type="button" role="tab" id={`gf-tab-${k}`} className="gf-tab" aria-selected={tab === k} aria-controls="gf-panel" onClick={() => setTab(k)}>
              <Icon className="size-4 shrink-0" aria-hidden />
              {t(`gf.nav.${k}` as MessageKey)}
            </button>
          )
        })}
      </div>

      <div id="gf-panel" role="tabpanel" aria-labelledby={`gf-tab-${tab}`}>
        {data.isLoading || !fund || data.partsLoading ? (
          <div className="space-y-4" aria-busy="true">
            <div className="card h-40 motion-safe:animate-pulse" />
            <div className="card h-28 motion-safe:animate-pulse" style={{ opacity: 0.6 }} />
            <span className="sr-only">{t('gf.loading')}</span>
          </div>
        ) : data.partsFailed ? (
          <div className="card p-5 text-sm" role="alert" style={{ color: 'var(--ink-2)' }}>
            <p>{t('gf.loadError')}</p>
            <button type="button" className="btn-primary mt-3 min-h-[44px] px-4" onClick={() => void queryClient.invalidateQueries()}>
              {t('gf.retry')}
            </button>
          </div>
        ) : (
          <>
            {tab === 'overview' && <GroupOverview fundId={fundId} data={data} wallet={wallet} texts={texts} events={events} />}
            {tab === 'rules' && <GroupRules fundId={fundId} data={data} wallet={wallet} texts={texts} />}
            {tab === 'cases' && <GroupCases fundId={fundId} data={data} wallet={wallet} texts={texts} onGoSpin={() => setTab('spin')} />}
            {tab === 'spin' && <GroupSpin fundId={fundId} data={data} wallet={wallet} texts={texts} />}
            {tab === 'spend' && <GroupSpend fundId={fundId} data={data} wallet={wallet} texts={texts} />}
            {tab === 'hall' && <GroupHall fundId={id} me={wallet.address} data={data} texts={texts} events={events} />}
          </>
        )}
      </div>
    </div>
  )
}
