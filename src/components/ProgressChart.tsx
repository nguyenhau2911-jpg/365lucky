import { useMemo } from 'react'
import { useMoney } from '@/hooks/useMoney'
import { useI18n } from '@/i18n'
import { cumulativeSeries } from '@/lib/chart'
import { PlanStatus, type DrawRecord, type PlanData } from '@/lib/savings'

interface Props {
  plan: PlanData | undefined
  draws: readonly DrawRecord[]
  todayDay: number
}

const W = 320
const H = 150
const PAD = { left: 8, right: 8, top: 10, bottom: 24 }

/** Money saved over time: a line that climbs with every deposit. */
export function ProgressChart({ plan, draws, todayDay }: Props) {
  const { t, locale } = useI18n()
  const money = useMoney()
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

  const max = series[series.length - 1].total
  const top = max > 0n ? max : 1n
  const x = (i: number) => PAD.left + (series.length === 1 ? (W - PAD.left - PAD.right) / 2 : (i / (series.length - 1)) * (W - PAD.left - PAD.right))
  const y = (total: bigint) => PAD.top + (1 - Number((total * 10_000n) / top) / 10_000) * (H - PAD.top - PAD.bottom)
  const line = series.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(p.total).toFixed(1)}`).join(' ')
  const area = `${line} L${x(series.length - 1).toFixed(1)} ${(H - PAD.bottom).toFixed(1)} L${x(0).toFixed(1)} ${(H - PAD.bottom).toFixed(1)} Z`
  const dateLabel = (day: number) => new Date(day * 86_400_000).toLocaleDateString(locale, { day: '2-digit', month: '2-digit', timeZone: 'UTC' })
  const first = series[0]
  const last = series[series.length - 1]
  const summary = t('chart.summary', { from: dateLabel(first.day), to: dateLabel(last.day), total: money.both(max) })

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={summary}>
        <defs>
          <linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((f) => (
          <line key={f} x1={PAD.left} x2={W - PAD.right} y1={PAD.top + f * (H - PAD.top - PAD.bottom)} y2={PAD.top + f * (H - PAD.top - PAD.bottom)} stroke="var(--border)" strokeWidth="1" strokeDasharray={f === 1 ? undefined : '3 4'} />
        ))}
        <path d={area} fill="url(#chart-fill)" />
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(series.length - 1)} cy={y(last.total)} r="4" fill="var(--accent)" stroke="var(--surface-strong)" strokeWidth="2" />
        <text x={PAD.left} y={H - 6} fontSize="11" fill="var(--muted)">
          {dateLabel(first.day)}
        </text>
        <text x={W - PAD.right} y={H - 6} fontSize="11" fill="var(--muted)" textAnchor="end">
          {dateLabel(last.day)}
        </text>
      </svg>
      <figcaption className="mt-1 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
        {summary}
      </figcaption>
    </figure>
  )
}
