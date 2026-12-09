import { useMemo, useState } from 'react'
import { CalendarClock, CheckCircle2, ChevronDown, CircleX, Clock } from 'lucide-react'
import { FriendlyTime } from '@/components/FriendlyTime'
import { ProfileChip } from '@/components/ProfileChip'
import { ShortHex } from '@/components/ShortHex'
import { CsvButton } from '@/components/CsvButton'
import { useIsDesktop } from '@/hooks/useIsDesktop'
import { savingsCsv } from '@/lib/csv'
import { useMoney } from '@/hooks/useMoney'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { nextLimit } from '@/lib/paging'
import { buildHistoryRows, collapseMissed, filterGroups, groupByMonth, type HistoryFilter, type HistoryKind, type HistoryRow } from '@/lib/history'
import { CHAIN_ID, SAVINGS_ADDRESS, type DrawRecord, type PlanData } from '@/lib/savings'
import { depositTxFor, loadDepositTxs } from '@/lib/txlog'
import { buildAddressExplorerUrl } from '@/onchain-facts'
import type { Address } from 'viem'

interface Props {
  plan: PlanData | undefined
  draws: readonly DrawRecord[]
  /** Current UTC day index (chain time), 0 while loading. */
  todayDay: number
  planId: bigint
  user: Address | undefined
  /** What the empty state should invite you to do. */
  cta: 'connect' | 'start' | 'draw'
  onAction: () => void
}

/** How many lines of the list show at first, and how many more each "show more" adds. */
const PAGE_LINES = 14

const FILTERS: readonly { id: HistoryFilter; label: MessageKey }[] = [
  { id: 'all', label: 'history.filterAll' },
  { id: 'paid', label: 'history.filterPaid' },
  { id: 'pending', label: 'history.filterPending' },
  { id: 'missed', label: 'history.filterMissed' },
]

const STATUS: Record<HistoryKind, { label: MessageKey; icon: typeof Clock; color: string; bg: string }> = {
  paid: { label: 'history.statusPaid', icon: CheckCircle2, color: 'var(--success)', bg: 'var(--success-bg)' },
  pending: { label: 'history.statusPending', icon: Clock, color: 'var(--warn)', bg: 'var(--warn-bg)' },
  missed: { label: 'history.statusMissed', icon: CircleX, color: 'var(--danger)', bg: 'var(--danger-bg)' },
}

export function HistoryCard({ plan, draws, todayDay, planId, user, cta, onAction }: Props) {
  const { t, locale } = useI18n()
  const money = useMoney()
  const [filter, setFilter] = useState<HistoryFilter>('all')
  const [open, setOpen] = useState<string | null>(null)
  // Missed days that follow each other are folded into one line; this is the folded line that is open (if any).
  const [openRuns, setOpenRuns] = useState<ReadonlySet<string>>(new Set())
  const toggleRun = (key: string) =>
    setOpenRuns((prev) => {
      const next = new Set(prev)
      if (!next.delete(key)) next.add(key)
      return next
    })
  // Months are shown a couple at a time: a full year is long, and a list that scrolls inside the page is hard to use on a phone.
  const wide = useIsDesktop()
  const [filtersOpen, setFiltersOpen] = useState(wide)
  // The list is shown a page of lines at a time (a folded run of missed days counts as one line), newest first.
  const [limit, setLimit] = useState(PAGE_LINES)

  const rows = useMemo(() => buildHistoryRows(plan, draws, todayDay), [plan, draws, todayDay])
  const groups = useMemo(() => groupByMonth(rows), [rows])
  const visible = useMemo(() => filterGroups(groups, filter), [groups, filter])
  // Each month with its lines (missed days that follow each other are folded), cut after the lines that fit the page.
  const pages = useMemo(() => {
    const all = visible.map((group) => ({ group, entries: collapseMissed(group.rows) }))
    const total = all.reduce((n, m) => n + m.entries.length, 0)
    const months = all
      .map((m, i) => {
        const before = all.slice(0, i).reduce((n, x) => n + x.entries.length, 0)
        return { group: m.group, shown: m.entries.slice(0, Math.max(0, limit - before)) }
      })
      .filter((m) => m.shown.length > 0)
    return { months, total, hidden: Math.max(0, total - limit) }
  }, [visible, limit])
  // Cheap local read, taken on every render so a deposit just made shows its link right away.
  const savedTxs = user ? loadDepositTxs(user) : {}
  const counts: Record<HistoryFilter, number> = {
    all: rows.length,
    paid: rows.filter((r) => r.kind === 'paid').length,
    pending: rows.filter((r) => r.kind === 'pending').length,
    missed: rows.filter((r) => r.kind === 'missed').length,
  }

  const monthLabel = (ms: number) => new Date(ms).toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const dayLabel = (day: number) => new Date(day * 86_400_000).toLocaleDateString(locale, { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' })
  const fullDay = (day: number) => new Date(day * 86_400_000).toLocaleDateString(locale, { dateStyle: 'full', timeZone: 'UTC' })

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        {rows.length === 0 ? (
          <h2 className="label !text-xs">{t('history.title')}</h2>
        ) : (
          <button
            type="button"
            className="-ml-1 flex min-h-[44px] items-center gap-2 rounded-xl px-1"
            aria-expanded={filtersOpen}
            aria-controls="history-filters"
            onClick={() => setFiltersOpen((v) => !v)}
          >
            <h2 className="label !text-xs">{t('history.title')}</h2>
            {filter !== 'all' && (
              <span className="rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}>
                {t(FILTERS.find((f) => f.id === filter)?.label ?? 'history.filterAll')}
              </span>
            )}
            <ChevronDown className="size-4 transition-transform" style={{ color: 'var(--subtle)', transform: filtersOpen ? 'rotate(180deg)' : 'none' }} />
          </button>
        )}
        <span className="flex items-center gap-1 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
          {t(draws.length === 1 ? 'history.countOne' : 'history.countOther', { n: draws.length })}
          {draws.length > 0 && <CsvButton name="365lucky-savings" build={() => (money.rate === undefined ? null : savingsCsv(draws, money.rate))} />}
        </span>
      </div>

      {user && (
        <p className="mt-1 flex items-center gap-2 text-xs" style={{ color: 'var(--muted)' }}>
          {t('profile.of')} <ProfileChip address={user} size={22} />
        </p>
      )}

      {rows.length === 0 ? (
        <div className="mt-5 flex flex-col items-center px-2 py-6 text-center">
          <span className="flex size-14 items-center justify-center rounded-full" style={{ background: 'var(--surface-muted)', color: 'var(--subtle)' }}>
            <CalendarClock className="size-7" />
          </span>
          <h3 className="display mt-3 text-lg font-bold">{t('history.emptyTitle')}</h3>
          <p className="mt-1 max-w-xs text-pretty text-sm" style={{ color: 'var(--muted)' }}>
            {t(cta === 'connect' ? 'history.emptyConnect' : cta === 'start' ? 'history.emptyStart' : 'history.emptyDraw')}
          </p>
          <button className="btn-primary mt-4 !w-auto px-6" onClick={onAction}>
            {t(cta === 'connect' ? 'history.ctaConnect' : cta === 'start' ? 'history.ctaStart' : 'history.ctaDraw')}
          </button>
        </div>
      ) : (
        <>
          {filtersOpen && (
          <div id="history-filters" role="tablist" aria-label={t('history.filterLabel')} className="inner mt-2 grid grid-cols-4 gap-1 p-1">
            {FILTERS.map(({ id, label }) => (
              <button
                key={id}
                role="tab"
                aria-selected={filter === id}
                className="min-h-[44px] rounded-xl px-1 text-xs font-semibold transition-colors sm:text-sm"
                style={{ background: filter === id ? 'var(--accent)' : 'transparent', color: filter === id ? 'var(--on-accent)' : 'var(--ink-2)' }}
                onClick={() => {
                  setFilter(id)
                  setLimit(PAGE_LINES)
                }}
              >
                {t(label)} <span className="tabular-nums opacity-70">{counts[id]}</span>
              </button>
            ))}
          </div>
          )}

          {visible.length === 0 ? (
            <p className="mt-5 text-center text-sm" style={{ color: 'var(--muted)' }}>
              {t('history.filterEmpty')}
            </p>
          ) : (
            <div className="history-scroll mt-3 space-y-5">
              {pages.months.map(({ group, shown }) => (
                <div key={group.key}>
                  <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <h3 className="display text-base font-bold capitalize">{monthLabel(group.monthStart)}</h3>
                    <span className="text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                      {group.depositCount === 0
                        ? t('history.monthNone')
                        : t(group.depositCount === 1 ? 'history.monthOne' : 'history.monthOther', { n: group.depositCount, amount: money.both(group.depositTotal) })}
                    </span>
                  </div>
                  <ul className="timeline">
                    {shown.map((entry) =>
                      entry.type === 'row' ? (
                        <HistoryItem
                          key={entry.row.key}
                          row={entry.row}
                          expanded={open === entry.row.key}
                          onToggle={() => setOpen(open === entry.row.key ? null : entry.row.key)}
                          dayLabel={dayLabel(entry.row.day)}
                          fullDay={fullDay(entry.row.day)}
                          depositTx={entry.row.draw ? depositTxFor(savedTxs, planId, entry.row.draw.number) : undefined}
                          user={user}
                        />
                      ) : (
                        <li key={entry.key} className="inner" data-kind="missed" data-run="1">
                          <button
                            type="button"
                            className="flex min-h-[60px] w-full items-center gap-3 p-3 text-left"
                            aria-expanded={openRuns.has(entry.key)}
                            onClick={() => toggleRun(entry.key)}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-semibold">{t('history.missedRun', { n: entry.rows.length })}</span>
                              <span className="block text-xs capitalize tabular-nums" style={{ color: 'var(--muted)' }}>
                                {dayLabel(entry.fromDay)} – {dayLabel(entry.toDay)}
                              </span>
                            </span>
                            <span className="hist-chip inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ color: STATUS.missed.color, background: STATUS.missed.bg }} title={t(STATUS.missed.label)}>
                              <CircleX className="size-3.5" aria-hidden />
                              <span className="hist-chip-label">{t(STATUS.missed.label)}</span>
                            </span>
                            <ChevronDown className="size-4 shrink-0 transition-transform" style={{ color: 'var(--subtle)', transform: openRuns.has(entry.key) ? 'rotate(180deg)' : 'none' }} aria-hidden />
                          </button>
                          {openRuns.has(entry.key) && (
                            <ul className="flex flex-col gap-2 border-t p-2" style={{ borderColor: 'var(--border)' }}>
                              {entry.rows.map((row) => (
                                <HistoryItem
                                  key={row.key}
                                  row={row}
                                  expanded={open === row.key}
                                  onToggle={() => setOpen(open === row.key ? null : row.key)}
                                  dayLabel={dayLabel(row.day)}
                                  fullDay={fullDay(row.day)}
                                  depositTx={undefined}
                                  user={user}
                                />
                              ))}
                            </ul>
                          )}
                        </li>
                      ),
                    )}
                  </ul>
                </div>
              ))}
              {pages.hidden > 0 && (
                <button type="button" className="btn-ghost w-full" onClick={() => setLimit((n) => nextLimit(n, pages.total, PAGE_LINES))}>
                  <ChevronDown className="size-4" aria-hidden /> {t('history.more', { n: pages.hidden })}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}

function HistoryItem({
  row,
  expanded,
  onToggle,
  dayLabel,
  fullDay,
  depositTx,
  user,
}: {
  row: HistoryRow
  expanded: boolean
  onToggle: () => void
  dayLabel: string
  fullDay: string
  depositTx: `0x${string}` | undefined
  user: Address | undefined
}) {
  const { t } = useI18n()
  const money = useMoney()
  const status = STATUS[row.kind]
  const Icon = status.icon
  const draw = row.draw

  return (
    <li className="inner" data-kind={row.kind}>
      <button className="flex min-h-[60px] w-full items-center gap-3 p-3 text-left" aria-expanded={expanded} onClick={onToggle}>
        <span className="w-14 shrink-0 text-xs font-semibold capitalize tabular-nums" style={{ color: 'var(--ink-2)' }}>
          {dayLabel}
        </span>
        <span
          className="display flex size-10 shrink-0 items-center justify-center rounded-xl text-base font-bold tabular-nums"
          style={{ background: draw ? 'var(--accent)' : 'var(--surface-muted)', color: draw ? 'var(--on-accent)' : 'var(--muted)' }}
          aria-label={draw ? `${t('history.numberDrawn')}: ${draw.number}` : undefined}
        >
          {draw ? draw.number : '—'}
        </span>
        <span className="min-w-0 flex-1 break-words text-sm font-semibold tabular-nums">{draw ? money.both(draw.amount) : <span style={{ color: 'var(--subtle)' }}>—</span>}</span>
        <span className="hist-chip inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ color: status.color, background: status.bg }} title={t(status.label)}>
          <Icon className="size-3.5" aria-hidden />
          <span className="hist-chip-label">{t(status.label)}</span>
        </span>
        <ChevronDown className="size-4 shrink-0 transition-transform" style={{ color: 'var(--subtle)', transform: expanded ? 'rotate(180deg)' : 'none' }} />
      </button>

      {expanded && (
        <div className="space-y-2 border-t px-3 pb-3 pt-2.5 text-xs" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
          <Row k={t('history.draw')} v={row.order ? t('history.drawOf', { i: row.order }) : fullDay} />
          {draw ? (
            <>
              <Row k={t('history.numberDrawn')} v={String(draw.number)} />
              <Row k={t('history.amount')} v={money.both(draw.amount, true)} />
              <Row k={t('history.drawnAt')} node={<FriendlyTime at={Number(draw.revealedAt) * 1000} />} />
              {draw.paid && <Row k={t('history.paidAt')} node={<FriendlyTime at={Number(draw.paidAt) * 1000} />} />}
              {!draw.paid && <p className="text-pretty">{t('history.pendingDetail')}</p>}
              <Row k={t('history.seed')} node={<ShortHex value={draw.seed} kind="hash" head={10} tail={8} />} />
              <Row k={t('history.blockHash')} node={<ShortHex value={draw.blockHashUsed} kind="hash" head={10} tail={8} />} />
              <p className="text-pretty">{t('history.proof')}</p>
              {depositTx ? (
                <Row k={t('history.depositTx')} node={<ShortHex value={depositTx} kind="tx" />} />
              ) : (
                draw.paid && (
                  <p className="text-pretty">
                    {t('history.txUnknown')}{' '}
                    <a
                      className="font-semibold underline"
                      style={{ color: 'var(--link)' }}
                      href={buildAddressExplorerUrl(CHAIN_ID, user ?? SAVINGS_ADDRESS)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t('history.walletTxs')}
                    </a>
                  </p>
                )
              )}
            </>
          ) : (
            <p className="text-pretty">{t('history.missedDetail')}</p>
          )}
        </div>
      )}
    </li>
  )
}

function Row({ k, v, node }: { k: string; v?: string; node?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span>{k}</span>
      <span className="text-right tabular-nums" style={{ color: 'var(--ink-2)' }}>
        {node ?? v}
      </span>
    </div>
  )
}
