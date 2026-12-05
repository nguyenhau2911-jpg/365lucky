/** Month and week maths for the splurge wallet. Dates use your own time zone. Display only. */

export interface FreeEntry {
  amount: bigint
  /** Unix seconds. */
  timestamp: bigint
  isWithdrawal: boolean
  note: string
}

/** One cup of bubble tea, for the fun comparison. An estimate, not a market price. */
export const TEA_CUP_VND = 45_000

export const DEFAULT_GOAL_VND = 1_000_000

const ms = (e: FreeEntry) => Number(e.timestamp) * 1000

export function monthKeyOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function entryMonthKey(e: FreeEntry): string {
  return monthKeyOf(new Date(ms(e)))
}

function sum(entries: readonly FreeEntry[]): bigint {
  return entries.reduce((total, e) => total + e.amount, 0n)
}

export interface MonthStats {
  total: bigint
  count: number
  lastTotal: bigint
  lastCount: number
  /** Change against last month as a whole percent, or null when last month had nothing. */
  changePct: number | null
  /** Money put in per week of the month (days 1-7, 8-14, ...). */
  weeks: bigint[]
  /** Index of the week that today falls in. */
  currentWeek: number
  /** True when only the latest entries are loaded and last month may be missing some. */
  partial: boolean
}

export function computeMonthStats(entries: readonly FreeEntry[], now: Date, totalCount: number): MonthStats {
  const deposits = entries.filter((e) => !e.isWithdrawal)
  const thisKey = monthKeyOf(now)
  const last = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const lastKey = monthKeyOf(last)

  const thisMonth = deposits.filter((e) => entryMonthKey(e) === thisKey)
  const lastMonth = deposits.filter((e) => entryMonthKey(e) === lastKey)
  const total = sum(thisMonth)
  const lastTotal = sum(lastMonth)

  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  const weekCount = Math.ceil(daysInMonth / 7)
  const weeks = Array.from({ length: weekCount }, () => 0n)
  for (const e of thisMonth) {
    const day = new Date(ms(e)).getDate()
    weeks[Math.min(weekCount - 1, Math.floor((day - 1) / 7))] += e.amount
  }

  const oldest = entries.length > 0 ? Math.min(...entries.map(ms)) : Infinity
  const partial = totalCount > entries.length && oldest > last.getTime()

  return {
    total,
    count: thisMonth.length,
    lastTotal,
    lastCount: lastMonth.length,
    changePct: lastTotal > 0n ? Number(((total - lastTotal) * 100n) / lastTotal) : null,
    weeks,
    currentWeek: Math.min(weekCount - 1, Math.floor((now.getDate() - 1) / 7)),
    partial,
  }
}

/** Months that have at least one entry, newest first. */
export function monthsWithEntries(entries: readonly FreeEntry[]): string[] {
  return [...new Set(entries.map(entryMonthKey))].sort().reverse()
}
