/**
 * Leaderboard maths. It ranks by DAYS and STREAKS, never by money, because the number drawn each day is random.
 * Everything here is computed in the browser from the contract's DrawRevealed event log.
 */

/** One drawn number, from a DrawRevealed event. `ts` is the block time in unix seconds. */
export interface BoardDraw {
  user: string
  planId: number
  drawIndex: number
  ts: number
}

export type BoardWindow = 'week' | 'month' | 'all'
export type BoardMetric = 'streak' | 'progress' | 'days'

export interface BoardRow {
  user: string
  /** Days for `streak` and `days`; percent of the plan (one decimal) for `progress`. */
  value: number
  /** Ties share a rank (1, 2, 2, 4). */
  rank: number
}

export const PLAN_LENGTH = 365
const DAY = 86_400

export const dayOf = (ts: number): number => Math.floor(ts / DAY)

/** Start of the window in unix seconds: this UTC week (from Monday), this UTC month, or the beginning of time. */
export function windowStart(window: BoardWindow, nowSec: number): number {
  if (window === 'all') return 0
  if (window === 'week') {
    const day = dayOf(nowSec)
    const sinceMonday = (day + 3) % 7 // 1970-01-01 was a Thursday
    return (day - sinceMonday) * DAY
  }
  const now = new Date(nowSec * 1000)
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) / 1000
}

/** Distinct UTC days, ascending. */
export function distinctDays(timestamps: readonly number[]): number[] {
  return [...new Set(timestamps.map(dayOf))].sort((a, b) => a - b)
}

/** The longest run of consecutive days in an ascending, distinct list. */
export function longestRun(days: readonly number[]): number {
  let best = 0
  let run = 0
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && days[i] === days[i - 1] + 1 ? run + 1 : 1
    if (run > best) best = run
  }
  return best
}

/** Competition ranking over rows that are already sorted by value (descending). */
function rankRows(sorted: { user: string; value: number }[]): BoardRow[] {
  let rank = 0
  return sorted.map((row, i) => {
    if (i === 0 || row.value !== sorted[i - 1].value) rank = i + 1
    return { ...row, rank }
  })
}

/**
 * Builds one leaderboard.
 * - Only draws inside the window count towards `streak` and `days`, and only people who drew in the window are listed.
 * - `progress` is the share of the person's latest plan already drawn (all time), for people who drew in the window.
 * - `hide` removes one address from the list (the "hide me" switch). It does not remove anything from the chain.
 */
export function buildBoard(draws: readonly BoardDraw[], metric: BoardMetric, window: BoardWindow, nowSec: number, opts: { hide?: string; planLength?: number } = {}): BoardRow[] {
  const planLength = opts.planLength ?? PLAN_LENGTH
  const start = windowStart(window, nowSec)
  const hide = opts.hide?.toLowerCase()

  const byUser = new Map<string, BoardDraw[]>()
  for (const d of draws) {
    const user = d.user.toLowerCase()
    if (user === hide) continue
    const list = byUser.get(user)
    if (list) list.push(d)
    else byUser.set(user, [d])
  }

  const rows: { user: string; value: number }[] = []
  for (const [user, all] of byUser) {
    const inWindow = all.filter((d) => d.ts >= start && d.ts <= nowSec)
    if (inWindow.length === 0) continue
    let value: number
    if (metric === 'progress') {
      const latestPlan = all.reduce((max, d) => (d.planId > max ? d.planId : max), 0)
      const drawn = new Set(all.filter((d) => d.planId === latestPlan).map((d) => d.drawIndex)).size
      value = Math.min(100, Math.floor((drawn * 1000) / planLength) / 10)
    } else {
      const days = distinctDays(inWindow.map((d) => d.ts))
      value = metric === 'days' ? days.length : longestRun(days)
    }
    if (value > 0) rows.push({ user, value })
  }

  rows.sort((a, b) => b.value - a.value || (a.user < b.user ? -1 : 1))
  return rankRows(rows)
}

/** Splits [from, to] (inclusive) into ranges of at most `size` blocks. Nodes cap how many blocks one log query may span. */
export function splitRanges(from: number, to: number, size: number): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = []
  for (let start = from; start <= to; start += size) out.push({ from: start, to: Math.min(to, start + size - 1) })
  return out
}
