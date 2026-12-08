import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Check, Circle, Clock, Search, Sparkles, Sun, X } from 'lucide-react'
import type { Address } from 'viem'
import { FriendlyTime } from '@/components/FriendlyTime'
import { ShortHex } from '@/components/ShortHex'
import { useMoney } from '@/hooks/useMoney'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { groupByHundreds, parseJump } from '@/lib/board'
import { CHAIN_ID, PLAN_LENGTH, PlanStatus, requiredDepositRaw, type DrawRecord, type PlanData } from '@/lib/savings'
import { depositTxFor, loadDepositTxs } from '@/lib/txlog'
import { buildAddressExplorerUrl } from '@/onchain-facts'

interface Props {
  plan: PlanData | undefined
  draws: readonly DrawRecord[]
  remainingSet: Set<number>
  /** UTC day index according to the chain (0 until loaded). */
  todayIndex: number
  planId: bigint
  user: Address | undefined
}

type CellState = 'paid' | 'pending' | 'free'
type Filter = 'all' | 'used' | 'free'

/** From this number up, a cell gets its own dashed border. */
const LARGE_FROM = 300

const FILTERS: readonly { id: Filter; label: MessageKey }[] = [
  { id: 'all', label: 'board.filterAll' },
  { id: 'used', label: 'board.filterUsed' },
  { id: 'free', label: 'board.filterFree' },
]

const STATE_LABEL: Record<CellState, MessageKey> = {
  paid: 'history.statusPaid',
  pending: 'history.statusPending',
  free: 'board.statusFree',
}

/** All 365 numbers: sent, waiting to send, still in the pool, today's draw and the latest draw. */
export function NumberBoard({ plan, draws, remainingSet, todayIndex, planId, user }: Props) {
  const { t, locale } = useI18n()
  const money = useMoney()
  const [filter, setFilter] = useState<Filter>('all')
  const [selected, setSelected] = useState<number | null>(null)
  const [jumpText, setJumpText] = useState('')
  const [jumpBad, setJumpBad] = useState(false)
  const active = plan && (plan.status === PlanStatus.Active || plan.status === PlanStatus.Completed)

  // For each drawn number: its draw (and position in the plan, 1 = first draw).
  const info = useMemo(() => {
    const map = new Map<number, { order: number; draw: DrawRecord }>()
    draws.forEach((draw, i) => map.set(Number(draw.number), { order: i + 1, draw }))
    return map
  }, [draws])
  const latestNumber = draws.length > 0 ? Number(draws[draws.length - 1].number) : null

  const cells = useMemo(
    () =>
      Array.from({ length: PLAN_LENGTH }, (_, i) => {
        const n = i + 1
        const entry = active && !remainingSet.has(n) ? info.get(n) : undefined
        const state: CellState = entry ? (entry.draw.paid ? 'paid' : 'pending') : 'free'
        return {
          n,
          state,
          order: entry?.order,
          draw: entry?.draw,
          today: entry !== undefined && todayIndex > 0 && Number(entry.draw.day) === todayIndex,
          latest: entry !== undefined && n === latestNumber,
          large: n >= LARGE_FROM,
        }
      }),
    [active, remainingSet, info, todayIndex, latestNumber],
  )

  const usedCount = cells.filter((c) => c.state !== 'free').length
  const freeCount = PLAN_LENGTH - usedCount
  const visible = cells.filter((c) => (filter === 'all' ? true : filter === 'used' ? c.state !== 'free' : c.state === 'free'))
  const chosen = selected !== null ? cells[selected - 1] : undefined
  const groups = useMemo(() => groupByHundreds(visible), [visible])

  const jump = (e: FormEvent) => {
    e.preventDefault()
    const n = parseJump(jumpText)
    if (n === null) {
      setJumpBad(true)
      return
    }
    setJumpBad(false)
    setFilter('all')
    setSelected(n)
    // The cell may not be on screen yet (a filter was on), so wait one frame for the grid to draw.
    requestAnimationFrame(() => document.getElementById(`board-cell-${n}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }

  // Rough total still to deposit: every number not yet drawn plus any drawn-but-unpaid amount.
  const remainingTotal = useMemo(() => {
    if (!active || money.rate === undefined) return null
    let sum = plan.pendingNumber > 0 ? plan.pendingAmount : 0n
    for (const n of remainingSet) sum += requiredDepositRaw(n, money.rate)
    return sum
  }, [active, plan, remainingSet, money.rate])

  const dayText = (day: number) => new Date(day * 86_400_000).toLocaleDateString(locale, { dateStyle: 'full', timeZone: 'UTC' })
  const savedTxs = user ? loadDepositTxs(user) : {}

  return (
    <div>
      <p className="text-pretty text-sm tabular-nums" style={{ color: 'var(--ink-2)' }}>
        {t('board.summary', {
          n: active ? plan.remaining : PLAN_LENGTH,
          amount: remainingTotal !== null ? money.both(remainingTotal) : '...',
        })}
      </p>

      <div role="tablist" aria-label={t('board.filterLabel')} className="inner mt-3 grid grid-cols-3 gap-1 p-1">
        {FILTERS.map(({ id, label }) => (
          <button
            key={id}
            role="tab"
            aria-selected={filter === id}
            className="min-h-[44px] rounded-xl px-1 text-xs font-semibold transition-colors sm:text-sm"
            style={{ background: filter === id ? 'var(--accent)' : 'transparent', color: filter === id ? 'var(--on-accent)' : 'var(--ink-2)' }}
            onClick={() => setFilter(id)}
          >
            {t(label)} <span className="tabular-nums opacity-70">{id === 'all' ? PLAN_LENGTH : id === 'used' ? usedCount : freeCount}</span>
          </button>
        ))}
      </div>

      {/* Go straight to a number: opens its details and scrolls to it. */}
      <form className="mt-3 flex items-start gap-2" onSubmit={jump} noValidate>
        <label className="min-w-0 flex-1">
          <span className="sr-only">{t('board.jump')}</span>
          <input
            value={jumpText}
            onChange={(e) => {
              setJumpText(e.target.value)
              setJumpBad(false)
            }}
            inputMode="numeric"
            autoComplete="off"
            placeholder={t('board.jumpPh')}
            aria-invalid={jumpBad}
            aria-describedby={jumpBad ? 'board-jump-error' : undefined}
            className="min-h-[44px] w-full rounded-xl px-3 text-sm tabular-nums"
            style={{ background: 'var(--surface-strong)', border: `1px solid ${jumpBad ? 'var(--danger)' : 'var(--border)'}`, color: 'var(--ink)' }}
          />
        </label>
        <button type="submit" className="btn-ghost shrink-0">
          <Search className="size-4" aria-hidden /> {t('board.jumpGo')}
        </button>
      </form>
      {jumpBad && (
        <p id="board-jump-error" role="alert" className="mt-1 text-xs" style={{ color: 'var(--danger)' }}>
          {t('board.jumpBad', { max: PLAN_LENGTH })}
        </p>
      )}

      {visible.length === 0 ? (
        <p className="mt-4 text-center text-sm" style={{ color: 'var(--muted)' }}>
          {t('board.noMatch')}
        </p>
      ) : (
        <div className="mt-4 space-y-5" role="group" aria-label={t('progress.boardAria')}>
          {groups.map((group) => {
            const used = group.cells.filter((c) => c.state !== 'free').length
            return (
              <div key={group.from}>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h3 className="display text-sm font-bold tabular-nums">
                    {group.from}–{group.to}
                  </h3>
                  <span className="text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                    {t('board.groupUsed', { n: used, total: group.cells.length })}
                  </span>
                </div>
                <div className="grid gap-1.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(48px, 1fr))' }}>
                  {group.cells.map((c) => {
                    const paid = c.state === 'paid'
                    const pending = c.state === 'pending'
                    return (
                      <button
                        key={c.n}
                        id={`board-cell-${c.n}`}
                        type="button"
                        aria-pressed={selected === c.n}
                        aria-label={`${c.n}: ${t(STATE_LABEL[c.state])}${c.today ? `, ${t('board.legendToday')}` : ''}${c.latest ? `, ${t('board.legendLatest')}` : ''}${c.large ? `, ${t('board.legendLarge')}` : ''}`}
                        title={c.draw ? t('progress.cellDrawn', { n: c.n, d: c.order ?? 0 }) + (pending ? t('progress.cellDue') : '') : t('progress.cellPool', { n: c.n })}
                        onClick={() => setSelected(selected === c.n ? null : c.n)}
                        className={`relative flex aspect-square min-h-[48px] items-center justify-center rounded-xl text-[15px] font-bold tabular-nums transition-transform active:scale-95 ${c.today ? 'cell-today' : ''}`}
                        style={{
                          background: paid ? 'var(--paid)' : pending ? 'var(--pending)' : 'var(--cell-empty)',
                          border: c.today ? '2px solid var(--today)' : c.large ? '2px dashed var(--large)' : paid || pending ? '1px solid transparent' : '1px solid var(--free)',
                          color: paid || pending ? 'var(--on-status)' : 'var(--ink-2)',
                          outline: selected === c.n ? '3px solid var(--ink)' : c.latest ? '2px solid var(--accent)' : undefined,
                          outlineOffset: 2,
                        }}
                      >
                        <span>{c.n}</span>
                        {/* One small mark per cell, 12px, so the number stays the hero. */}
                        {(paid || pending) && (
                          <span className="absolute right-1 top-1" aria-hidden>
                            {paid ? <Check className="size-3" strokeWidth={3.5} /> : <Clock className="size-3" strokeWidth={3} />}
                          </span>
                        )}
                        {(c.latest || c.today) && (
                          <span className="absolute left-1 top-1" aria-hidden>
                            {c.latest ? <Sparkles className="size-3" strokeWidth={2.5} /> : <Sun className="size-3" strokeWidth={2.5} />}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Detail for the tapped cell. */}
      <div aria-live="polite" className="mt-3">
        {chosen ? (
          <div className="inner space-y-2 p-3.5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="display text-2xl font-bold tabular-nums">{chosen.n}</span>
                <StateChip state={chosen.state} label={t(STATE_LABEL[chosen.state])} />
              </div>
              <button type="button" className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-[var(--surface-muted)]" aria-label={t('board.close')} onClick={() => setSelected(null)}>
                <X className="size-4" />
              </button>
            </div>
            {chosen.draw ? (
              <dl className="space-y-1.5 text-xs" style={{ color: 'var(--muted)' }}>
                <Detail k={t('history.draw')} v={t('history.drawOf', { i: chosen.order ?? 0 })} />
                <Detail k={t('board.drawnOn')} v={dayText(Number(chosen.draw.day))} />
                <Detail k={t('history.drawnAt')} node={<FriendlyTime at={Number(chosen.draw.revealedAt) * 1000} />} />
                <Detail k={t(chosen.draw.paid ? 'board.amountPaid' : 'board.amountDue')} v={money.both(chosen.draw.amount, true)} />
                {chosen.draw.paid && <Detail k={t('history.paidAt')} node={<FriendlyTime at={Number(chosen.draw.paidAt) * 1000} />} />}
                {chosen.draw.paid &&
                  (() => {
                    const tx = depositTxFor(savedTxs, planId, chosen.n)
                    return tx ? (
                      <Detail k={t('history.depositTx')} node={<ShortHex value={tx} kind="tx" />} />
                    ) : (
                      <p className="text-pretty">
                        {t('history.txUnknown')}{' '}
                        {user && (
                          <a className="font-semibold underline" style={{ color: 'var(--link)' }} href={buildAddressExplorerUrl(CHAIN_ID, user)} target="_blank" rel="noopener noreferrer">
                            {t('history.walletTxs')}
                          </a>
                        )}
                      </p>
                    )
                  })()}
              </dl>
            ) : (
              <dl className="space-y-1.5 text-xs" style={{ color: 'var(--muted)' }}>
                <p className="text-pretty">{t('board.notDrawn')}</p>
                {money.rate !== undefined && <Detail k={t('board.amountIfDrawn')} v={money.both(requiredDepositRaw(chosen.n, money.rate), true)} />}
              </dl>
            )}
          </div>
        ) : (
          <p className="text-xs" style={{ color: 'var(--subtle)' }}>
            {t('board.tapHint')}
          </p>
        )}
      </div>

      {/* Fixed legend: every state has a colour and an icon. */}
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs" style={{ color: 'var(--muted)' }}>
        <LegendItem swatch={<Swatch bg="var(--paid)" border="1px solid transparent" icon={<Check className="size-2.5" strokeWidth={3.5} />} />} label={t('board.legendPaid')} />
        <LegendItem swatch={<Swatch bg="var(--pending)" border="1px solid transparent" icon={<Clock className="size-2.5" strokeWidth={3} />} />} label={t('board.legendPending')} />
        <LegendItem swatch={<Swatch bg="var(--cell-empty)" border="1px solid var(--free)" icon={<Circle className="size-2 opacity-70" strokeWidth={2.5} />} muted />} label={t('board.legendFree')} />
        <LegendItem swatch={<Swatch className="cell-today" bg="var(--cell-empty)" border="2px solid var(--today)" icon={<Sun className="size-2.5" strokeWidth={2.5} />} muted />} label={t('board.legendToday')} />
        <LegendItem swatch={<Swatch bg="var(--paid)" border="1px solid transparent" outline="2px solid var(--accent)" icon={<Sparkles className="size-2.5" strokeWidth={2.5} />} />} label={t('board.legendLatest')} />
        <LegendItem swatch={<Swatch bg="var(--cell-empty)" border="2px dashed var(--large)" muted />} label={t('board.legendLarge')} />
      </ul>
    </div>
  )
}

function StateChip({ state, label }: { state: CellState; label: string }) {
  const Icon = state === 'paid' ? Check : state === 'pending' ? Clock : Circle
  const color = state === 'paid' ? 'var(--paid)' : state === 'pending' ? 'var(--pending)' : 'var(--muted)'
  const bg = state === 'paid' ? 'var(--success-bg)' : state === 'pending' ? 'var(--warn-bg)' : 'var(--surface-muted)'
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ color, background: bg }}>
      <Icon className="size-3.5" aria-hidden />
      {label}
    </span>
  )
}

function Detail({ k, v, node }: { k: string; v?: string; node?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt>{k}</dt>
      <dd className="text-right tabular-nums" style={{ color: 'var(--ink-2)' }}>
        {node ?? v}
      </dd>
    </div>
  )
}

function LegendItem({ swatch, label }: { swatch: ReactNode; label: string }) {
  return (
    <li className="flex items-center gap-1.5">
      {swatch}
      {label}
    </li>
  )
}

function Swatch({ bg, border, outline, icon, className, muted }: { bg: string; border: string; outline?: string; icon?: ReactNode; className?: string; muted?: boolean }) {
  return (
    <span
      className={`inline-flex size-5 items-center justify-center rounded-md ${className ?? ''}`}
      style={{ background: bg, border, outline, outlineOffset: outline ? 1 : undefined, color: muted ? 'var(--muted)' : 'var(--on-status)' }}
      aria-hidden
    >
      {icon}
    </span>
  )
}
