import { describe, expect, test } from 'bun:test'
import { buildBoard, dayOf, distinctDays, longestRun, windowStart, type BoardDraw } from '@/lib/leaderboard'

const DAY = 86_400
// Wednesday 2026-11-11 12:00 UTC
const NOW = Date.UTC(2026, 10, 11, 12) / 1000
const at = (daysAgo: number, hour = 9) => NOW - daysAgo * DAY + (hour - 12) * 3600
const draw = (user: string, daysAgo: number, planId = 1, drawIndex = 0): BoardDraw => ({ user, planId, drawIndex, ts: at(daysAgo) })

describe('leaderboard windows and streaks', () => {
  test('week starts Monday 00:00 UTC and month on the 1st', () => {
    expect(windowStart('week', NOW)).toBe(Date.UTC(2026, 10, 9) / 1000)
    expect(windowStart('month', NOW)).toBe(Date.UTC(2026, 10, 1) / 1000)
    expect(windowStart('all', NOW)).toBe(0)
    // On a Monday the week starts that day
    expect(windowStart('week', Date.UTC(2026, 10, 9, 5) / 1000)).toBe(Date.UTC(2026, 10, 9) / 1000)
    // On a Sunday it started six days earlier
    expect(windowStart('week', Date.UTC(2026, 10, 15, 23) / 1000)).toBe(Date.UTC(2026, 10, 9) / 1000)
  })
  test('finds the longest run of consecutive days', () => {
    expect(longestRun([])).toBe(0)
    expect(longestRun([5])).toBe(1)
    expect(longestRun([1, 2, 3, 5, 6])).toBe(3)
    expect(longestRun([1, 3, 5])).toBe(1)
    expect(distinctDays([DAY * 3 + 5, DAY * 3 + 900, DAY * 4])).toEqual([3, 4])
    expect(dayOf(DAY * 7 - 1)).toBe(6)
  })
})

describe('buildBoard', () => {
  const draws: BoardDraw[] = [
    // alice: a 4-day streak ending today
    ...[0, 1, 2, 3].map((d, i) => draw('0xAAA', d, 1, i)),
    // bob: draws today and 2 days ago and 40 days ago (two separate runs)
    draw('0xBBB', 0, 1, 0),
    draw('0xBBB', 2, 1, 1),
    draw('0xBBB', 40, 1, 2),
    // carol: only old draws, restarted plan 2 with two numbers 30 days ago
    draw('0xCCC', 30, 2, 0),
    draw('0xCCC', 31, 2, 1),
  ]

  test('streak tab ranks by the longest consecutive run in the window', () => {
    const all = buildBoard(draws, 'streak', 'all', NOW)
    expect(all.map((r) => [r.user, r.value, r.rank])).toEqual([
      ['0xaaa', 4, 1],
      ['0xccc', 2, 2],
      ['0xbbb', 1, 3],
    ])
    const month = buildBoard(draws, 'streak', 'month', NOW)
    expect(month.map((r) => r.user)).toEqual(['0xaaa', '0xbbb'])
  })

  test('the window decides who is listed', () => {
    const week = buildBoard(draws, 'days', 'week', NOW)
    // Monday 9th to Wednesday 11th: alice drew on the 11th, 10th, 9th; bob on the 11th and 9th
    expect(week.map((r) => [r.user, r.value])).toEqual([
      ['0xaaa', 3],
      ['0xbbb', 2],
    ])
  })

  test('progress is the latest plan, all time, for people active in the window', () => {
    const all = buildBoard(draws, 'progress', 'all', NOW)
    expect(Object.fromEntries(all.map((r) => [r.user, r.value]))).toEqual({ '0xaaa': 1.0, '0xbbb': 0.8, '0xccc': 0.5 })
    const week = buildBoard(draws, 'progress', 'week', NOW)
    expect(week.map((r) => r.user)).toEqual(['0xaaa', '0xbbb'])
    // 4 of 365 = 1.0%, 3 of 365 = 0.8%
    expect(week[0].value).toBe(1)
    expect(week[1].value).toBe(0.8)
  })

  test('ties share a rank and are ordered by address', () => {
    const tied = [draw('0xB', 0), draw('0xA', 0), draw('0xC', 0), draw('0xD', 1), draw('0xD', 0, 1, 1)]
    const rows = buildBoard(tied, 'days', 'all', NOW)
    expect(rows.map((r) => [r.user, r.value, r.rank])).toEqual([
      ['0xd', 2, 1],
      ['0xa', 1, 2],
      ['0xb', 1, 2],
      ['0xc', 1, 2],
    ])
  })

  test('hiding yourself removes only your row, and the others keep their ranks', () => {
    const rows = buildBoard(draws, 'streak', 'all', NOW, { hide: '0xAAA' })
    expect(rows.map((r) => [r.user, r.rank])).toEqual([
      ['0xccc', 1],
      ['0xbbb', 2],
    ])
  })

  test('an empty log gives an empty board', () => {
    expect(buildBoard([], 'streak', 'all', NOW)).toEqual([])
  })
})

import { splitRanges } from '@/lib/leaderboard'

describe('splitRanges', () => {
  test('covers every block exactly once, in chunks no bigger than the size', () => {
    expect(splitRanges(100, 124, 10)).toEqual([
      { from: 100, to: 109 },
      { from: 110, to: 119 },
      { from: 120, to: 124 },
    ])
    expect(splitRanges(5, 5, 10_000)).toEqual([{ from: 5, to: 5 }])
    expect(splitRanges(6, 5, 10)).toEqual([])
  })
})
