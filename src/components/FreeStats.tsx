import { CupSoda, Minus, PiggyBank, ReceiptText, TrendingDown, TrendingUp } from 'lucide-react'
import { useMoney } from '@/hooks/useMoney'
import { useI18n } from '@/i18n'
import { computeMonthStats, TEA_CUP_VND, type FreeEntry } from '@/lib/freeStats'
import { usdcToVnd } from '@/lib/savings'

interface Props {
  entries: readonly FreeEntry[]
  /** Total number of entries, including ones not loaded. */
  totalCount: number
  now: Date
}

/** This month in the splurge wallet: total and count as small cards, weekly bars and a fun comparison. */
export function FreeStats({ entries, totalCount, now }: Props) {
  const { t, locale } = useI18n()
  const money = useMoney()
  const rate = money.rate

  const stats = computeMonthStats(entries, now, totalCount)
  const totalVnd = rate !== undefined ? usdcToVnd(stats.total, rate) : null
  const maxWeek = stats.weeks.reduce((a, b) => (b > a ? b : a), 0n)
  const monthName = now.toLocaleDateString(locale, { month: 'long', year: 'numeric' })
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  const cups = totalVnd !== null ? Math.floor(totalVnd / TEA_CUP_VND) : 0

  const diff = stats.total - stats.lastTotal
  const TrendIcon = stats.lastTotal === 0n ? Minus : diff > 0n ? TrendingUp : diff < 0n ? TrendingDown : Minus
  const trendColor = stats.lastTotal === 0n || diff === 0n ? 'var(--muted)' : diff > 0n ? 'var(--paid)' : 'var(--pending)'

  return (
    <section className="card p-5 sm:p-6" aria-label={t('freeStats.title')}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="label">{t('freeStats.title')}</h2>
        <span className="text-xs font-medium capitalize" style={{ color: 'var(--muted)' }}>
          {monthName}
        </span>
      </div>

      {/* Two small cards: what was saved this month and how many times. */}
      <div className="mt-4 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
        <div className="stat !p-4">
          <span className="label flex items-center gap-1.5">
            <PiggyBank className="size-3.5" aria-hidden /> {t('free.kindDeposit')}
          </span>
          <span className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
            <span className="display text-3xl font-bold tabular-nums">{money.num(stats.total)}</span>
            <span className="text-sm font-semibold" style={{ color: 'var(--accent)' }}>
              USDC
            </span>
          </span>
          {money.showVnd && (
            <span className="text-sm font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
              ≈ {money.vndOf(stats.total) ?? '...'}
            </span>
          )}
        </div>
        <div className="stat !p-4">
          <span className="label flex items-center gap-1.5">
            <ReceiptText className="size-3.5" aria-hidden /> {t('free.history')}
          </span>
          <span className="display mt-1 text-2xl font-bold tabular-nums">{t(stats.count === 1 ? 'freeStats.countOne' : 'freeStats.countOther', { n: stats.count })}</span>
        </div>
      </div>

      {/* Against last month. */}
      <p className="inner mt-3 flex items-start gap-2 px-3.5 py-3 text-sm font-medium tabular-nums" style={{ color: trendColor }}>
        <TrendIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span className="min-w-0 text-pretty">
          {stats.lastTotal === 0n
            ? t('freeStats.noLast')
            : t('freeStats.vsLast', {
                change: `${diff >= 0n ? '+' : '−'}${money.usdc(diff >= 0n ? diff : -diff)}`,
                pct: stats.changePct === null ? '' : ` (${stats.changePct >= 0 ? '+' : ''}${stats.changePct}%)`,
                last: money.usdc(stats.lastTotal),
              })}
        </span>
      </p>

      {/* Weekly bars */}
      <div className="stat mt-3 !p-4">
        <h3 className="label">{t('freeStats.weekly')}</h3>
        <ul className="mt-3 flex h-40 items-end gap-2 sm:gap-3" role="list">
          {stats.weeks.map((raw, i) => {
            const from = i * 7 + 1
            const to = Math.min(daysInMonth, from + 6)
            const height = maxWeek > 0n && raw > 0n ? Math.max(8, Number((raw * 100n) / maxWeek)) : 0
            const current = i === stats.currentWeek
            return (
              <li
                key={i}
                className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
                aria-label={t('freeStats.weekAria', { n: i + 1, from, to, amount: money.usdc(raw) })}
                aria-current={current ? 'date' : undefined}
              >
                <span className="max-w-full truncate text-xs font-semibold tabular-nums" style={{ color: raw > 0n ? 'var(--ink-2)' : 'var(--muted)' }}>
                  {raw > 0n ? money.num(raw) : '—'}
                </span>
                <div className="flex w-full flex-1 items-end rounded-t-xl" style={{ background: 'color-mix(in srgb, var(--ink) 7%, transparent)' }}>
                  <div
                    className="w-full rounded-t-xl"
                    style={{
                      height: `${height}%`,
                      minHeight: 2,
                      background: raw > 0n ? 'var(--accent-gradient)' : 'transparent',
                      outline: current ? '2px solid var(--today)' : undefined,
                      outlineOffset: 1,
                    }}
                  />
                </div>
                <span className="text-xs font-semibold" style={{ color: current ? 'var(--today)' : 'var(--muted)' }}>
                  {t('freeStats.weekShort', { n: i + 1 })}
                </span>
              </li>
            )
          })}
        </ul>
      </div>

      {/* Fun comparison */}
      <p className="inner mt-3 flex items-start gap-3 px-3.5 py-3 text-sm" style={{ color: 'var(--ink-2)' }}>
        <CupSoda className="mt-0.5 size-5 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden />
        <span className="min-w-0 text-pretty">
          {cups >= 1
            ? t('freeStats.fun', { n: cups, price: money.fromVnd(TEA_CUP_VND) })
            : t('freeStats.funNone', { need: money.fromVnd(Math.max(0, TEA_CUP_VND - (totalVnd ?? 0))), price: money.fromVnd(TEA_CUP_VND) })}
        </span>
      </p>

      {stats.partial && (
        <p className="mt-3 text-xs" style={{ color: 'var(--subtle)' }}>
          {t('freeStats.partial')}
        </p>
      )}
    </section>
  )
}
