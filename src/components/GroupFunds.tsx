import { useEffect, useState, type ReactNode } from 'react'
import { CheckCircle2, ChevronRight, CircleDashed, Flag, Key, Lock, Plus, ShieldCheck, Target, Users, Wallet } from 'lucide-react'
import { useReadContracts } from 'wagmi'
import { groupFundAbi } from '@/abi/groupFund'
import { BalanceToggle } from '@/components/BalanceToggle'
import { copyInviteLink, GroupFundCreate } from '@/components/GroupFundCreate'
import { GroupFundDetail } from '@/components/GroupFundDetail'
import { GroupFundJoin } from '@/components/GroupFundJoin'
import { GroupEmpty, GroupStat } from '@/components/GroupUi'
import { SendStatus } from '@/components/SendStatus'
import { GROUP_ADDRESS, useGroupEvents } from '@/hooks/useGroupEvents'
import { useGroupFund, useGroupWallet, type FundView } from '@/hooks/useGroupFund'
import { saveGroupChoice } from '@/hooks/useGroupIdentity'
import { useMoney } from '@/hooks/useMoney'
import { useTxToasts } from '@/hooks/useTxToasts'
import { useI18n } from '@/i18n'
import { FUND_STATUS, goalPct, parseInviteParams, type InviteParams } from '@/lib/groupFund'
import { saveInviteCode } from '@/lib/groupInvite'
import type { GroupChoice } from '@/lib/groupProfiles'
import { fundTexts } from '@/lib/groupText'
import { MASKED, useHideBalance } from '@/lib/prefs'
import { CHAIN_ID } from '@/lib/savings'

type View = { kind: 'list' } | { kind: 'new' } | { kind: 'join'; fundId: number; code?: `0x${string}` } | { kind: 'fund'; id: number }

/** The list reads at most this many funds (the page size used by useGroupWallet). */
const PAGE = 50

/** What the address bar says right now: an invite link opens the join screen. */
function initialView(): View {
  const invite: InviteParams | null = parseInviteParams(window.location.search)
  return invite ? { kind: 'join', fundId: invite.fundId, code: invite.code } : { kind: 'list' }
}

function clearInviteParams(): void {
  try {
    const url = new URL(window.location.href)
    if (url.searchParams.has('quy') || url.searchParams.has('ma')) {
      url.searchParams.delete('quy')
      url.searchParams.delete('ma')
      window.history.replaceState(null, '', url.toString())
    }
  } catch {
    /* address bar not available */
  }
}

/**
 * What all your funds hold together, read with the same contract call the fund cards use (getFund). Display only.
 * `known` stays false until every fund has been read, so a total that is still loading never looks like a real zero.
 */
function useFundTotals(ids: readonly bigint[]) {
  const q = useReadContracts({
    contracts: ids.map((id) => ({ address: GROUP_ADDRESS, abi: groupFundAbi, chainId: CHAIN_ID, functionName: 'getFund', args: [id] }) as const),
    query: { enabled: ids.length > 0 && GROUP_ADDRESS !== ('' as string), refetchInterval: 8000 },
  })
  if (ids.length === 0) return { known: true, total: 0n, people: 0, open: 0 }
  const rows = q.data
  if (!rows || rows.length !== ids.length || rows.some((r) => r.status !== 'success')) return { known: false, total: 0n, people: 0, open: 0 }
  const everyone = new Set<string>()
  let total = 0n
  let open = 0
  for (const r of rows) {
    const f = r.result as unknown as FundView
    total += BigInt(f.pool) + BigInt(f.totalDeposits)
    if (f.status === FUND_STATUS.Open) open += 1
    for (const m of f.members) everyone.add(m.toLowerCase())
  }
  return { known: true, total, people: everyone.size, open }
}

/** The first card of the page: what your funds hold, how many funds and people, and the button to create one. */
function FundsOverview({ ids, loading, onCreate }: { ids: readonly bigint[]; loading: boolean; onCreate: () => void }) {
  const { t } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()
  const totals = useFundTotals(ids)
  const ready = !loading && totals.known
  const value = (v: string) => (ready ? v : '...')
  return (
    <section className="card-hero flex flex-col p-5 sm:p-6" aria-label={t('gf.ov.title')} aria-busy={!ready}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="label flex min-w-0 items-center gap-2">
          <Users className="size-4 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden />
          <span className="truncate">{t('gf.ov.title')}</span>
        </h2>
        <BalanceToggle />
      </div>
      <div className="py-6">
        <p className="text-sm font-semibold" style={{ color: 'var(--ink-2)' }}>
          {t('gf.ov.total')}
        </p>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          {ready ? (
            <span className="display min-w-0 break-all text-4xl font-bold leading-none tabular-nums sm:text-5xl 2xl:text-6xl">{hidden ? MASKED : money.num(totals.total)}</span>
          ) : (
            <span className="inline-block h-10 w-40 rounded-xl motion-safe:animate-pulse sm:h-12" style={{ background: 'var(--surface-muted)' }} role="status" aria-label={t('common.updating')} />
          )}
          <span className="text-base font-semibold" style={{ color: 'var(--accent)' }}>
            USDC
          </span>
        </div>
        {money.showVnd && (
          <p className="mt-1.5 text-base font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
            ≈ {hidden ? MASKED : ready ? (money.vndOf(totals.total) ?? '...') : '...'}
          </p>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <GroupStat icon={Wallet} label={t('gf.ov.funds')} value={value(String(ids.length))} />
        <GroupStat icon={Users} label={t('gf.ov.people')} value={value(String(totals.people))} />
        <GroupStat icon={Flag} label={t('gf.ov.open')} value={value(String(totals.open))} />
      </div>
      <button type="button" className="btn-primary mt-5" onClick={onCreate}>
        <Plus className="size-4 shrink-0" aria-hidden />
        <span className="truncate">{t('gf.create')}</span>
      </button>
      {ids.length >= PAGE && (
        <p className="mt-3 text-xs" style={{ color: 'var(--muted)' }}>
          {t('gf.ov.cap', { n: PAGE })}
        </p>
      )}
    </section>
  )
}

/** A short explanation of how a fund works, as the contract enforces it. */
function HowItWorks() {
  const { t } = useI18n()
  const items = [t('gf.how.1'), t('gf.how.2'), t('gf.how.3')]
  return (
    <section className="card p-5 sm:p-6" aria-label={t('gf.how.title')}>
      <h2 className="label flex items-center gap-2">
        <ShieldCheck className="size-4 shrink-0" style={{ color: 'var(--paid)' }} aria-hidden /> {t('gf.how.title')}
      </h2>
      <p className="mt-3 max-w-prose text-pretty text-sm" style={{ color: 'var(--muted)' }}>
        {t('gf.intro')}
      </p>
      <ol className="mt-4 space-y-3" role="list">
        {items.map((text, i) => (
          <li key={text} className="flex items-start gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums" style={{ background: 'var(--surface-muted)', color: 'var(--ink)', border: '1px solid var(--border)' }}>
              {i + 1}
            </span>
            <span className="min-w-0 text-pretty text-sm leading-relaxed" style={{ color: 'var(--ink-2)' }}>
              {text}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** One fund as a card: name, status, total, progress to the goal, members and the way in to the details. */
function FundCard({ id, name, goalName, onOpen }: { id: bigint; name: string; goalName: string; onOpen: () => void }) {
  const { t, locale } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()
  const { fund, isLoading } = useGroupFund(id)
  if (isLoading || !fund) return <li className="inner h-52 motion-safe:animate-pulse" aria-hidden />
  const total = BigInt(fund.pool) + BigInt(fund.totalDeposits)
  const open = fund.status === FUND_STATUS.Open
  const pct = goalPct(total, BigInt(fund.goalAmount))
  const reached = BigInt(fund.goalAmount) > 0n && pct >= 100
  const title = name || `#${id}`
  const status = !open ? { cls: 'chip', Icon: Lock, text: t('gf.closedChip') } : reached ? { cls: 'chip chip-mint', Icon: CheckCircle2, text: t('gf.o.reached') } : { cls: 'chip chip-gold', Icon: CircleDashed, text: t('gf.st.open') }
  return (
    <li>
      <button type="button" onClick={onOpen} className="inner sw-card-btn flex h-full w-full flex-col gap-3 p-4 text-left" aria-label={`${title}. ${t('gf.card.view')}`}>
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0">
            <span className="block truncate text-base font-bold">{title}</span>
            <span className="block text-xs tabular-nums" style={{ color: 'var(--subtle)' }}>
              {t('gf.card.id', { id: id.toString() })}
            </span>
          </span>
          <span className={`${status.cls} shrink-0`}>
            <status.Icon className="size-3.5" aria-hidden />
            {status.text}
          </span>
        </span>
        <span className="block">
          <span className="flex flex-wrap items-baseline gap-x-1.5">
            <span className="display text-2xl font-bold leading-none tabular-nums">{hidden ? MASKED : money.num(total)}</span>
            <span className="text-sm font-semibold" style={{ color: 'var(--accent)' }}>
              USDC
            </span>
          </span>
          {money.showVnd && (
            <span className="mt-1 block text-sm font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
              ≈ {hidden ? MASKED : (money.vndOf(total) ?? '...')}
            </span>
          )}
        </span>
        <span className="block">
          <span className="sw-track block" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t('gf.o.goal', { name: goalName || '-' })}>
            <span className="sw-fill block" data-done={reached ? '1' : '0'} style={{ width: `${pct}%` }} />
          </span>
          <span className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
            <span className="inline-flex min-w-0 items-center gap-1">
              <Target className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{goalName || '-'}</span>
            </span>
            <span className="font-bold" style={{ color: reached ? 'var(--paid)' : 'var(--ink-2)' }}>
              {pct.toLocaleString(locale, { maximumFractionDigits: 1 })}%
            </span>
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" style={{ color: 'var(--muted)' }}>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Users className="size-3.5" aria-hidden /> {t('gf.card.members', { n: Number(fund.memberCount), max: Number(fund.maxMembers) })}
          </span>
        </span>
        <span className="mt-auto inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold" style={{ color: 'var(--link)' }}>
          {t('gf.card.view')} <ChevronRight className="size-4" aria-hidden />
        </span>
      </button>
    </li>
  )
}

/** The "Quỹ nhóm" page: your funds, create one, join from an invite link, open one. */
export function GroupFunds({ connected, connectPrompt }: { connected: boolean; connectPrompt: ReactNode }) {
  const { t } = useI18n()
  const wallet = useGroupWallet()
  const events = useGroupEvents()
  useTxToasts({ tx: wallet.tx, scope: 'tx:group', onRetry: () => void wallet.retry() })

  const [view, setView] = useState<View>(initialView)
  const [codeFund, setCodeFund] = useState('')
  const [codeText, setCodeText] = useState('')
  // Fund count and invite code when "create" was pressed, to open the new fund once it shows up.
  const [creating, setCreating] = useState<{ before: number; code?: `0x${string}`; choice: GroupChoice } | null>(null)
  const newId = view.kind === 'new' && creating && wallet.fundIds.length > creating.before ? Number(wallet.fundIds[0]) : null

  // The new fund has its number now: keep its invite code and what you chose to show in it.
  useEffect(() => {
    if (newId === null || !creating) return
    if (creating.code) saveInviteCode(newId, creating.code)
    if (wallet.address) saveGroupChoice(wallet.address, newId, creating.choice)
  }, [newId, creating, wallet.address])

  const leaveInvite = () => {
    clearInviteParams()
    setView({ kind: 'list' })
  }

  if (GROUP_ADDRESS === ('' as string)) {
    return (
      <section className="card p-5" role="alert" style={{ color: 'var(--danger)' }}>
        {t('gf.missing')}
      </section>
    )
  }
  if (!connected) return <>{connectPrompt}</>

  // Where the transaction stands (waiting for the wallet, processing, done, failed or cancelled), on every view of this page.
  const status = <SendStatus tx={wallet.tx} onRetry={() => void wallet.retry()} onClose={wallet.dismiss} />

  if (view.kind === 'new') {
    if (newId !== null) {
      return (
        <div className="space-y-5">
          {status}
          <section className="card mx-auto w-full max-w-xl space-y-4 p-5 text-center sm:p-6">
            <span className="mx-auto flex size-14 items-center justify-center rounded-full" style={{ background: 'var(--mint-bg)', color: 'var(--mint-ink)' }}>
              <CheckCircle2 className="size-8" aria-hidden />
            </span>
            <h2 className="display text-xl font-bold">{t('gf.c.createdTitle')}</h2>
            {creating?.code && (
              <>
                <p className="text-pretty text-sm" style={{ color: 'var(--muted)' }}>
                  {t('gf.c.createdNote')}
                </p>
                <button type="button" className="btn-primary" onClick={() => void copyInviteLink(newId, creating.code as `0x${string}`, t('gf.copied'))}>
                  {t('gf.copyLink')}
                </button>
              </>
            )}
            <button type="button" className="btn-ghost w-full" onClick={() => (setCreating(null), setView({ kind: 'fund', id: newId }))}>
              {t('gf.j.open')}
            </button>
          </section>
        </div>
      )
    }
    return (
      <div className="space-y-5">
        {status}
        <GroupFundCreate wallet={wallet} onBack={() => setView({ kind: 'list' })} onCreated={(code, choice) => setCreating({ before: wallet.fundIds.length, code, choice })} />
      </div>
    )
  }
  if (view.kind === 'join') {
    return (
      <div className="space-y-5">
        {status}
        <GroupFundJoin fundId={view.fundId} code={view.code} wallet={wallet} events={events} onBack={leaveInvite} onJoined={() => (clearInviteParams(), setView({ kind: 'fund', id: view.fundId }))} />
      </div>
    )
  }
  if (view.kind === 'fund') {
    return (
      <div className="space-y-5">
        {status}
        <GroupFundDetail id={view.id} wallet={wallet} events={events} onBack={() => setView({ kind: 'list' })} />
      </div>
    )
  }

  const openByCode = () => {
    const id = Number(codeFund)
    if (!Number.isInteger(id) || id < 1) return
    const code = /^0x[0-9a-fA-F]{32,128}$/.test(codeText.trim()) ? (codeText.trim() as `0x${string}`) : undefined
    setView({ kind: 'join', fundId: id, code })
  }

  return (
    <div className="space-y-5">
      {status}
      <div className={`sw-grid${wallet.isLoading || wallet.fundIds.length > 0 ? ' sw-mine-first' : ''}`}>
        <div className="sw-col sw-left">
          <div className="sw-o1">
            <FundsOverview ids={wallet.fundIds} loading={wallet.isLoading} onCreate={() => setView({ kind: 'new' })} />
          </div>
        </div>
        <div className="sw-col sw-right">
          <section className="card sw-o3 p-5 sm:p-6" aria-label={t('gf.joinWithCode')}>
            <h2 className="label flex items-center gap-2">
              <Key className="size-4 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden /> {t('gf.joinWithCode')}
            </h2>
            <p className="mt-2 text-pretty text-sm" style={{ color: 'var(--muted)' }}>
              {t('gf.joinHint')}
            </p>
            <div className="mt-3 space-y-2">
              <input inputMode="numeric" value={codeFund} onChange={(e) => setCodeFund(e.target.value.replace(/\D/g, '').slice(0, 9))} placeholder={t('gf.codeId')} aria-label={t('gf.codeId')} className="inner min-h-[48px] w-full bg-transparent px-3 outline-none" style={{ color: 'var(--ink)' }} />
              <input value={codeText} onChange={(e) => setCodeText(e.target.value)} placeholder={t('gf.codeCode')} aria-label={t('gf.codeCode')} spellCheck={false} className="inner min-h-[48px] w-full bg-transparent px-3 font-mono text-sm outline-none" style={{ color: 'var(--ink)' }} />
              <button type="button" className="btn-ghost w-full" disabled={!codeFund} onClick={openByCode}>
                {t('gf.codeOpen')}
              </button>
            </div>
          </section>
          <div className="sw-o4">
            <HowItWorks />
          </div>
        </div>

        <section className="card sw-mine sw-o2 sw-row2 p-5 sm:p-6" aria-label={t('gf.mine')}>
          <h2 className="label mb-4">{t('gf.mine')}</h2>
          {wallet.isLoading ? (
            <div className="sw-cards-shell">
              <ul className="sw-cards" aria-busy="true">
                <li className="inner h-52 motion-safe:animate-pulse" />
                <li className="inner h-52 motion-safe:animate-pulse" style={{ opacity: 0.7 }} />
                <li className="inner h-52 motion-safe:animate-pulse" style={{ opacity: 0.45 }} />
              </ul>
            </div>
          ) : wallet.fundIds.length === 0 ? (
            <GroupEmpty icon={Users}>{t('gf.empty')}</GroupEmpty>
          ) : (
            <div className="sw-cards-shell">
              <ul className="sw-cards" role="list">
                {wallet.fundIds.map((id) => {
                  const text = fundTexts(events.events, Number(id))
                  return <FundCard key={id.toString()} id={id} name={text.name} goalName={text.goalName} onOpen={() => setView({ kind: 'fund', id: Number(id) })} />
                })}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
