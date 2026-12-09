import { useMemo, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Check, Circle, Clock, Search, X } from 'lucide-react'
import type { Address } from 'viem'
import { FriendlyTime } from '@/components/FriendlyTime'
import { ShortHex } from '@/components/ShortHex'
import { useMoney } from '@/hooks/useMoney'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { groupByHundreds, parseJump, zoneOf } from '@/lib/board'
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
  const matches = (c: (typeof cells)[number]) => (filter === 'all' ? true : filter === 'used' ? c.state !== 'free' : c.state === 'free')
  const matchCount = filter === 'all' ? PLAN_LENGTH : filter === 'used' ? usedCount : freeCount
  const chosen = selected !== null ? cells[selected - 1] : undefined
  // Four blocks of one hundred (the last has 65). All of them are always there; the filter only dims the numbers that do not match.
  const groups = useMemo(() => groupByHundreds(cells), [cells])
  // The block shown is the one you picked, otherwise the one holding the latest draw.
  const [zoneChoice, setZoneChoice] = useState<number | null>(null)
  const zone = Math.min(groups.length - 1, zoneChoice ?? zoneOf(latestNumber ?? 1))
  const group = groups[zone]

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
    setZoneChoice(zoneOf(n))
    // The cell may be in another block, so wait one frame for it to be drawn, then bring it into view and focus it.
    requestAnimationFrame(() => {
      const el = document.getElementById(`board-cell-${n}`)
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      el?.focus({ preventScroll: true })
    })
  }

  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const last = groups.length - 1
    const next = e.key === 'ArrowRight' ? Math.min(last, zone + 1) : e.key === 'ArrowLeft' ? Math.max(0, zone - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : null
    if (next === null) return
    e.preventDefault()
    setZoneChoice(next)
    document.getElementById(`board-zone-tab-${next}`)?.focus()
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

  const zoneUsed = (g: (typeof groups)[number]) => g.cells.filter((c) => c.state !== 'free').length

  return (
    <div className="board-shell">
      <p className="text-pretty text-sm tabular-nums" style={{ color: 'var(--ink-2)' }}>
        {t('board.summary', {
          n: active ? plan.remaining : PLAN_LENGTH,
          amount: remainingTotal !== null ? money.both(remainingTotal) : '...',
        })}
      </p>

      {/* Which numbers to show, and a way to go straight to one. */}
      <div className="mt-3 flex flex-wrap items-start gap-x-3 gap-y-2">
        <div role="tablist" aria-label={t('board.filterLabel')} className="inner grid min-w-[290px] flex-1 grid-cols-3 gap-1 p-1">
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              role="tab"
              aria-selected={filter === id}
              className="min-h-[44px] whitespace-nowrap rounded-xl px-1 text-xs font-semibold transition-colors sm:text-sm"
              style={{ background: filter === id ? 'var(--accent)' : 'transparent', color: filter === id ? 'var(--on-accent)' : 'var(--ink-2)' }}
              onClick={() => setFilter(id)}
            >
              {t(label)} <span className="tabular-nums opacity-70">{id === 'all' ? PLAN_LENGTH : id === 'used' ? usedCount : freeCount}</span>
            </button>
          ))}
        </div>
        <form className="flex min-w-[230px] flex-1 items-start gap-2" onSubmit={jump} noValidate>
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
              placeholder={t('board.jumpPhShort')}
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
      </div>
      {jumpBad && (
        <p id="board-jump-error" role="alert" className="mt-1 text-xs" style={{ color: 'var(--danger)' }}>
          {t('board.jumpBad', { max: PLAN_LENGTH })}
        </p>
      )}

      {/* The four blocks of one hundred as tabs: each shows how many of its numbers are used. */}
      <div role="tablist" aria-label={t('progress.boardAria')} className="mt-4 grid grid-cols-4 gap-2" onKeyDown={onTabKey}>
        {groups.map((g, i) => {
          const used = zoneUsed(g)
          const pct = Math.round((used / g.cells.length) * 100)
          return (
            <button
              key={g.from}
              id={`board-zone-tab-${i}`}
              role="tab"
              aria-selected={zone === i}
              aria-controls="board-zone-panel"
              tabIndex={zone === i ? 0 : -1}
              onClick={() => setZoneChoice(i)}
              className="min-h-[56px] rounded-xl border px-2 py-2 text-left transition-colors"
              style={{ background: zone === i ? 'var(--surface-strong)' : 'transparent', borderColor: zone === i ? 'var(--accent)' : 'var(--border)', boxShadow: zone === i ? '0 0 0 1px var(--accent)' : undefined }}
            >
              <span className="display block text-sm font-bold tabular-nums">
                {g.from}–{g.to}
              </span>
              <span className="mt-0.5 block text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                {used}/{g.cells.length}
              </span>
              <span className="progress-track mt-1.5 !h-1" aria-hidden>
                <span className="progress-fill" style={{ width: `${pct}%`, background: 'var(--paid)' }} />
              </span>
            </button>
          )
        })}
      </div>

      {matchCount === 0 && (
        <p className="mt-3 text-center text-sm" style={{ color: 'var(--muted)' }}>
          {t('board.noMatch')}
        </p>
      )}

      <div id="board-zone-panel" role="tabpanel" aria-labelledby={`board-zone-tab-${zone}`} className="mt-4">
        <div className="board-zone">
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
                className={`board-cell ${c.today ? 'cell-today' : ''}`}
                data-state={c.state}
                data-today={c.today ? '1' : undefined}
                data-latest={c.latest && !c.today ? '1' : undefined}
                data-large={c.large ? '1' : undefined}
                data-dim={matches(c) ? undefined : '1'}
              >
                <span>{c.n}</span>
                {/* At most one small mark per cell, and only for the two states that are not told apart by the number alone. */}
                {(paid || pending) && (
                  <span className="absolute right-1 top-1 opacity-80" aria-hidden>
                    {paid ? <Check className="size-3" strokeWidth={3.5} /> : <Clock className="size-3" strokeWidth={3} />}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Detail for the tapped cell. */}
      <div aria-live="polite" className="mt-4">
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

      {/* Fixed legend: the colour or outline of a cell tells its state. */}
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs" style={{ color: 'var(--muted)' }}>
        <LegendItem swatch={<Swatch bg="var(--paid)" border="1px solid transparent" icon={<Check className="size-2.5" strokeWidth={3.5} />} />} label={t('board.legendPaid')} />
        <LegendItem swatch={<Swatch bg="var(--pending)" border="1px solid transparent" icon={<Clock className="size-2.5" strokeWidth={3} />} />} label={t('board.legendPending')} />
        <LegendItem swatch={<Swatch bg="var(--cell-empty)" border="1px solid var(--free)" />} label={t('board.legendFree')} />
        <LegendItem swatch={<Swatch className="cell-today" bg="var(--cell-empty)" border="2px solid var(--today)" />} label={t('board.legendToday')} />
        <LegendItem swatch={<Swatch bg="var(--paid)" border="1px solid transparent" outline="2px solid var(--accent)" />} label={t('board.legendLatest')} />
        <LegendItem swatch={<Swatch bg="var(--cell-empty)" border="2px dashed var(--large)" />} label={t('board.legendLarge')} />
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
