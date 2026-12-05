import { describe, expect, test } from 'bun:test'
import { buildHistoryRows, filterGroups, groupByMonth } from '@/lib/history'
import { PlanStatus, requiredDepositRaw, type DrawRecord, type PlanData } from '@/lib/savings'
import { computeSavingsStats } from '@/lib/stats'

const DAY = 86_400
const RATE = 26000n
const START_DAY = 20_400 // some UTC day index

function plan(over: Partial<PlanData> = {}): PlanData {
  return {
    status: PlanStatus.Active,
    startedAt: BigInt(START_DAY * DAY),
    vndPerUsdc: RATE,
    remaining: 360,
    drawCount: 5,
    paidCount: 5,
    lastCommitDayPlusOne: 0n,
    totalDeposited: 1_000_000n,
    pendingNumber: 0,
    pendingAmount: 0n,
    commitment: '0x' + '00'.repeat(32),
    commitBlock: 0n,
    ...over,
  } as PlanData
}

function draw(day: number, number: number, paid = true): DrawRecord {
  return { number, day: BigInt(day), revealedAt: BigInt(day * DAY + 100), amount: requiredDepositRaw(number, RATE), paid, paidAt: paid ? BigInt(day * DAY + 200) : 0n, seed: '0x00', blockHashUsed: '0x00' } as unknown as DrawRecord
}

describe('savings stats', () => {
  test('counts missed days, streak and finish day', () => {
    // started 5 days ago (day 0..4), drew on days 0, 1, 3 and 4 (paid). Today is day 5, no draw yet.
    const draws = [draw(START_DAY, 10), draw(START_DAY + 1, 20), draw(START_DAY + 3, 30), draw(START_DAY + 4, 40)]
    const today = START_DAY + 5
    const s = computeSavingsStats({ plan: plan({ remaining: 361 }), draws, remainingSet: new Set([1, 2, 365]), targetRaw: 2_569_030_000n, vndPerUsdc: RATE, todayDay: today })
    expect(s.missed).toBe(1) // day 2 only; today is still open
    expect(s.streak).toBe(2) // days 3 and 4, ending yesterday
    expect(s.smallestLeft).toBe(1)
    expect(s.largestLeft).toBe(365)
    expect(s.finishDay).toBe(today + 361 - 1)
    expect(s.owedRaw).toBe(requiredDepositRaw(1, RATE) + requiredDepositRaw(2, RATE) + requiredDepositRaw(365, RATE))
  })
  test('a plan that is not live reports nothing', () => {
    const s = computeSavingsStats({ plan: plan({ status: PlanStatus.Cancelled }), draws: [], remainingSet: new Set(), targetRaw: 1n, vndPerUsdc: RATE, todayDay: START_DAY + 1 })
    expect(s.active).toBe(false)
    expect(s.streak).toBe(0)
  })
  test('an unpaid draw is counted as still owed', () => {
    const s = computeSavingsStats({ plan: plan({ pendingNumber: 7, pendingAmount: 270_000n }), draws: [], remainingSet: new Set([1]), targetRaw: 1n, vndPerUsdc: RATE, todayDay: START_DAY })
    expect(s.owedRaw).toBe(270_000n + requiredDepositRaw(1, RATE))
  })
})

describe('history', () => {
  const today = START_DAY + 3
  const draws = [draw(START_DAY, 5), draw(START_DAY + 2, 9, false)]
  const rows = buildHistoryRows(plan(), draws, today)

  test('adds a missed row for each past day without a draw', () => {
    const kinds = rows.map((r) => r.kind)
    expect(kinds.filter((k) => k === 'missed')).toHaveLength(1) // day +1 (today +3 is open)
    expect(kinds.filter((k) => k === 'pending')).toHaveLength(1)
    expect(kinds.filter((k) => k === 'paid')).toHaveLength(1)
  })
  test('is newest first', () => {
    const days = rows.map((r) => r.day)
    expect(days).toEqual([...days].sort((a, b) => b - a))
  })
  test('groups by month and keeps the month totals when filtering', () => {
    const groups = groupByMonth(rows)
    const total = groups.reduce((n, g) => n + g.depositCount, 0)
    expect(total).toBe(1)
    const onlyMissed = filterGroups(groups, 'missed')
    expect(onlyMissed.flatMap((g) => g.rows).every((r) => r.kind === 'missed')).toBe(true)
    expect(onlyMissed[0]?.depositCount).toBe(groups[0]?.depositCount)
  })
  test('a plan that is not live has no rows', () => {
    expect(buildHistoryRows(plan({ status: PlanStatus.Cancelled }), draws, today)).toHaveLength(0)
  })
})
