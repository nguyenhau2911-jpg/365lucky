import { describe, expect, test } from 'bun:test'
import { computeMonthStats, monthsWithEntries, type FreeEntry } from '@/lib/freeStats'

const at = (y: number, m: number, d: number) => BigInt(Math.floor(new Date(y, m, d, 12).getTime() / 1000))
const dep = (amount: bigint, ts: bigint): FreeEntry => ({ amount, timestamp: ts, isWithdrawal: false, note: '' })
const wd = (amount: bigint, ts: bigint): FreeEntry => ({ amount, timestamp: ts, isWithdrawal: true, note: '' })

describe('splurge wallet month stats', () => {
  const now = new Date(2026, 10, 15, 12)
  const entries = [dep(10n, at(2026, 9, 20)), dep(5n, at(2026, 10, 2)), dep(7n, at(2026, 10, 9)), wd(100n, at(2026, 10, 10))]
  test('adds up this month and last month, without withdrawals', () => {
    const s = computeMonthStats(entries, now, entries.length)
    expect(s.total).toBe(12n)
    expect(s.count).toBe(2)
    expect(s.lastTotal).toBe(10n)
    expect(s.changePct).toBe(20)
    expect(s.weeks[0]).toBe(5n)
    expect(s.weeks[1]).toBe(7n)
    expect(s.partial).toBe(false)
  })
  test('lists the months that have entries, newest first', () => {
    expect(monthsWithEntries(entries)).toEqual(['2026-11', '2026-10'])
  })
})
