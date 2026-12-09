import { useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useElementSize } from '@/hooks/useElementSize'
import { useMoney } from '@/hooks/useMoney'
import { useI18n } from '@/i18n'
import { cumulativeSeries } from '@/lib/chart'
import { PlanStatus, type DrawRecord, type PlanData } from '@/lib/savings'

interface Props {
  plan: PlanData | undefined
  draws: readonly DrawRecord[]
  todayDay: number
}

const MIN_HEIGHT = 240
const MAX_HEIGHT = 460

/**
 * Money saved over time: a line that climbs with every deposit. The line, the dates and the amounts all come from the
 * same day-by-day series as before; the dots mark the days with a deposit, and moving over the chart (or the arrow keys)
 * reads off any day.
 */
export function ProgressChart({ plan, draws, todayDay }: Props) {
  const { t, locale } = useI18n()
  const money = useMoney()
  const gradientId = useId().replace(/:/g, '')
  const { ref, width, height } = useElementSize<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const live = plan !== undefined && (plan.status === PlanStatus.Active || plan.status === PlanStatus.Completed)

  const series = useMemo(() => {
    if (!live || todayDay === 0) return []
    const startDay = Math.floor(Number(plan.startedAt) / 86_400)
    const lastDraw = draws.length > 0 ? Math.max(...draws.map((d) => Number(d.day))) : startDay
    return cumulativeSeries(draws, startDay, plan.status === PlanStatus.Completed ? lastDraw : Math.max(todayDay, startDay))
  }, [live, plan, draws, todayDay])

  if (series.length === 0) {
    return (
      <p className="text-sm" style={{ color: 'var(--muted)' }}>
        {t('chart.empty')}
      </p>
    )
  }

  const last = series[series.length - 1]
  const first = series[0]
  const max = last.total
  const top = max > 0n ? max : 1n
  const dateLabel = (day: number) => new Date(day * 86_400_000).toLocaleDateString(locale, { day: '2-digit', month: '2-digit', timeZone: 'UTC' })
  const summary = t('chart.summary', { from: dateLabel(first.day), to: dateLabel(last.day), total: money.both(max) })

  // Room on the left for the amounts (a long amount needs more), and on top for the tag above the highest point.
  const yTicks = [0n, top / 2n, top]
  const yLabels = yTicks.map((v) => money.num(v))
  const M = { left: Math.max(46, Math.ceil(Math.max(...yLabels.map((l) => l.length)) * 7.4) + 16), right: 14, top: 40, bottom: 30 }

  // The drawing area follows the card: whatever room it is given, at least a readable height.
  // Wider than tall (about 5 to 4, never taller than MAX_HEIGHT), and no taller than the room the card gives it.
  const W = Math.max(width, 0)
  // Never flatter than about 3 to 1 on a wide card, so a long, wide chart still has some height to read.
  const floor = Math.max(MIN_HEIGHT, Math.min(Math.round(W * 0.34), 300))
  const H = Math.min(Math.max(height, floor), Math.min(Math.max(Math.round(W * 0.8), floor), MAX_HEIGHT))
  const plotW = Math.max(W - M.left - M.right, 1)
  const plotH = H - M.top - M.bottom
  const last_i = series.length - 1
  const x = (i: number) => M.left + (series.length === 1 ? plotW / 2 : (i / last_i) * plotW)
  const y = (total: bigint) => M.top + (1 - Number((total * 10_000n) / top) / 10_000) * plotH
  const baseline = M.top + plotH
  const line = series.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(p.total).toFixed(1)}`).join(' ')
  const area = `${line} L${x(last_i).toFixed(1)} ${baseline.toFixed(1)} L${x(0).toFixed(1)} ${baseline.toFixed(1)} Z`

  // Days with a deposit (the line steps up on them), and the first one.
  // On a long plan the days are closer than the dots are wide: show them as small marks along the bottom (every day is still there).
  const depositDays = series.map((p, i) => (p.total > (i === 0 ? 0n : series[i - 1].total) ? i : -1)).filter((i) => i >= 0)
  const firstDeposit = depositDays.length > 0 ? depositDays[0] : -1
  const dense = plotW / Math.max(depositDays.length, 1) < 7

  // A handful of dates along the bottom, spaced so they never touch.
  const tickCount = Math.max(2, Math.min(6, Math.floor(plotW / 84)))
  const ticks = Array.from(new Set(Array.from({ length: tickCount }, (_, k) => Math.round((k * last_i) / (tickCount - 1)))))

  const shown = hover !== null ? series[hover] : last
  const move = (clientX: number, rect: DOMRect) => {
    if (series.length === 1) return setHover(0)
    const ratio = (clientX - rect.left - M.left) / plotW
    setHover(Math.min(last_i, Math.max(0, Math.round(ratio * last_i))))
  }
  const onPointer = (e: PointerEvent<SVGSVGElement>) => move(e.clientX, e.currentTarget.getBoundingClientRect())
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    const at = hover ?? last_i
    const next = e.key === 'ArrowLeft' ? Math.max(0, at - 1) : e.key === 'ArrowRight' ? Math.min(last_i, at + 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last_i : null
    if (e.key === 'Escape') return setHover(null)
    if (next === null) return
    e.preventDefault()
    setHover(next)
  }

  // The value tag sits above the latest point, tucked in when it is near an edge.
  const tag = money.usdc(last.total)
  const tagW = tag.length * 7.4 + 16
  const lastX = x(last_i)
  const tagX = Math.min(Math.max(lastX - tagW / 2, M.left), W - M.right - tagW)
  const tagY = Math.max(y(last.total) - 34, 2)

  return (
    <figure className="flex h-full min-h-0 flex-col">
      {/* The amount for the day being looked at: the latest day until you move over the chart. */}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1" aria-live="polite">
        <div>
          <div className="display text-3xl font-bold tabular-nums">{money.both(shown.total)}</div>
          <div className="mt-0.5 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
            {hover !== null ? dateLabel(shown.day) : `${dateLabel(first.day)} – ${dateLabel(last.day)}`}
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--muted)' }}>
          <span className="inline-block size-2.5 rounded-full" style={{ background: 'var(--paid)' }} aria-hidden />
          {t('chart.depositDays')}
        </div>
      </div>

      <div ref={ref} className="mt-3 min-h-[240px] w-full flex-1">
        {W > 0 && (
          <svg
            width={W}
            height={H}
            role="group"
            aria-label={summary}
            tabIndex={0}
            className="block touch-pan-y rounded-lg outline-offset-2"
            onPointerMove={onPointer}
            onPointerDown={onPointer}
            onPointerLeave={() => setHover(null)}
            onKeyDown={onKey}
            onBlur={() => setHover(null)}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.32" />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* Three guide lines (nothing, half, the most so far) and the amount at each. */}
            {yTicks.map((value, k) => {
              const gy = y(value)
              return (
                <g key={k}>
                  <line x1={M.left} x2={W - M.right} y1={gy} y2={gy} stroke="var(--border)" strokeWidth="1" strokeDasharray={k === 0 ? undefined : '3 5'} />
                  <text x={M.left - 8} y={gy + 4} fontSize="12" fill="var(--subtle)" textAnchor="end" className="tabular-nums">
                    {yLabels[k]}
                  </text>
                </g>
              )
            })}
            <path d={area} fill={`url(#${gradientId})`} />
            <path d={line} fill="none" stroke="var(--accent)" strokeWidth={dense ? 2.25 : 2.75} strokeLinejoin="round" strokeLinecap="round" />
            {/* Each day with a deposit: a dot on the line, or (when the days are crowded) a small mark above the bottom line. */}
            {dense
              ? depositDays.map((i) => <line key={i} x1={x(i)} x2={x(i)} y1={baseline - 9} y2={baseline - 1} stroke="var(--paid)" strokeWidth="1.25" opacity="0.75" />)
              : depositDays.map((i) => <circle key={i} cx={x(i)} cy={y(series[i].total)} r="3.25" fill="var(--paid)" stroke="var(--surface-strong)" strokeWidth="1.5" />)}
            {/* The first deposit is named (in a small tag below the line, where it is clear), unless it is also the latest. */}
            {firstDeposit >= 0 && firstDeposit !== last_i && W >= 360 && (
              <g>
                <circle cx={x(firstDeposit)} cy={y(series[firstDeposit].total)} r="5.5" fill="none" stroke="var(--paid)" strokeWidth="2" />
                {(() => {
                  const label = t('ach.first.title')
                  const w = label.length * 6.6 + 16
                  const lx = Math.min(x(firstDeposit) + 4, W - M.right - w)
                  const ly = Math.min(y(series[firstDeposit].total) + 12, baseline - 26)
                  return (
                    <>
                      <rect x={lx} y={ly} width={w} height="22" rx="11" fill="var(--surface-strong)" stroke="var(--border)" strokeWidth="1" />
                      <text x={lx + w / 2} y={ly + 15} fontSize="12" fontWeight="600" fill="var(--ink-2)" textAnchor="middle">
                        {label}
                      </text>
                    </>
                  )
                })()}
              </g>
            )}
            {/* The latest day: a halo, the dot and the amount. */}
            <circle cx={lastX} cy={y(last.total)} r="10" fill="var(--paid)" opacity="0.22" />
            <circle cx={lastX} cy={y(last.total)} r="5.5" fill="var(--paid)" stroke="var(--surface-strong)" strokeWidth="2" />
            {hover === null && (
              <g>
                <rect x={tagX} y={tagY} width={tagW} height="22" rx="11" fill="var(--surface-strong)" stroke="var(--paid)" strokeWidth="1.25" />
                <text x={tagX + tagW / 2} y={tagY + 15} fontSize="12" fontWeight="700" fill="var(--ink)" textAnchor="middle" className="tabular-nums">
                  {tag}
                </text>
              </g>
            )}
            {/* The day being looked at. */}
            {hover !== null && (
              <g>
                <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={baseline} stroke="var(--accent)" strokeWidth="1.25" strokeDasharray="4 4" />
                <circle cx={x(hover)} cy={y(series[hover].total)} r="6" fill="var(--accent)" stroke="var(--surface-strong)" strokeWidth="2.5" />
              </g>
            )}
            {/* Dates along the bottom. */}
            {ticks.map((i, k) => (
              <text key={i} x={x(i)} y={H - 8} fontSize="12" fill="var(--muted)" textAnchor={k === 0 ? 'start' : k === ticks.length - 1 ? 'end' : 'middle'} className="tabular-nums">
                {dateLabel(series[i].day)}
              </text>
            ))}
          </svg>
        )}
      </div>

      <p className="mt-2 text-xs" style={{ color: 'var(--subtle)' }}>
        {t('chart.hint')}
      </p>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  )
}
