import { PlanStatus, type DrawRecord, type PlanData } from '@/lib/savings'

export type HistoryKind = 'paid' | 'pending' | 'missed'
export type HistoryFilter = 'all' | HistoryKind

export interface HistoryRow {
  key: string
  /** UTC day index of the draw (or of the missed day). */
  day: number
  kind: HistoryKind
  draw?: DrawRecord
  /** Position in the plan, starting at 1. */
  order?: number
}

export interface MonthGroup {
  key: string
  /** First moment of the month (UTC), in ms, for labels. */
  monthStart: number
  rows: HistoryRow[]
  /** Summary of the whole month, whatever the filter. */
  depositCount: number
  depositTotal: bigint
}

const SECONDS_PER_DAY = 86_400

/** Draws from the contract plus the past days with no draw, newest first. Everything is derived from existing data. */
export function buildHistoryRows(plan: PlanData | undefined, draws: readonly DrawRecord[], todayDay: number): HistoryRow[] {
  const live = plan !== undefined && (plan.status === PlanStatus.Active || plan.status === PlanStatus.Completed)
  if (!live) return []

  const rows: HistoryRow[] = draws.map((draw, i) => ({
    key: `draw-${i}`,
    day: Number(draw.day),
    kind: draw.paid ? 'paid' : 'pending',
    draw,
    order: i + 1,
  }))

  if (todayDay > 0) {
    const startDay = Math.floor(Number(plan.startedAt) / SECONDS_PER_DAY)
    const drawDays = new Set(rows.map((r) => r.day))
    const lastDrawDay = rows.length > 0 ? Math.max(...rows.map((r) => r.day)) : startDay
    // Today is still open, so only earlier days can be missed; a finished plan stops at its last draw.
    const lastClosedDay = plan.status === PlanStatus.Completed ? lastDrawDay : todayDay - 1
    for (let day = startDay; day <= lastClosedDay; day++) {
      if (!drawDays.has(day)) rows.push({ key: `missed-${day}`, day, kind: 'missed' })
    }
  }

  return rows.sort((a, b) => b.day - a.day || (b.order ?? 0) - (a.order ?? 0))
}

export function groupByMonth(rows: readonly HistoryRow[]): MonthGroup[] {
  const groups = new Map<string, MonthGroup>()
  for (const row of rows) {
    const date = new Date(row.day * SECONDS_PER_DAY * 1000)
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
    let group = groups.get(key)
    if (!group) {
      group = { key, monthStart: Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1), rows: [], depositCount: 0, depositTotal: 0n }
      groups.set(key, group)
    }
    group.rows.push(row)
    if (row.kind === 'paid' && row.draw) {
      group.depositCount += 1
      group.depositTotal += row.draw.amount
    }
  }
  return [...groups.values()]
}

/** Keeps each month's summary but only the rows that match the filter. */
export function filterGroups(groups: readonly MonthGroup[], filter: HistoryFilter): MonthGroup[] {
  if (filter === 'all') return [...groups]
  return groups
    .map((g) => ({ ...g, rows: g.rows.filter((r) => r.kind === filter) }))
    .filter((g) => g.rows.length > 0)
}
