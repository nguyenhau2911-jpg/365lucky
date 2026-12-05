import { describe, expect, test } from 'bun:test'
import { computeAchievements, evaluateNew, loadSeen, longestStreak, saveSeen } from '@/lib/achievements'

describe('achievements', () => {
  test('longest streak finds the best run of days', () => {
    expect(longestStreak([])).toBe(0)
    expect(longestStreak([5, 6, 7, 9, 10])).toBe(3)
    expect(longestStreak([3, 1, 2, 2, 2])).toBe(3)
  })
  test('badges unlock at the right numbers', () => {
    const none = computeAchievements({ paidCount: 0, bestStreak: 0 })
    expect(none.every((a) => !a.unlocked)).toBe(true)
    const some = Object.fromEntries(computeAchievements({ paidCount: 92, bestStreak: 30 }).map((a) => [a.id, a.unlocked]))
    expect(some).toMatchObject({ first: true, streak7: true, streak30: true, streak100: false, p25: true, p50: false })
    const all = computeAchievements({ paidCount: 365, bestStreak: 365 })
    expect(all.every((a) => a.unlocked)).toBe(true)
    expect(computeAchievements({ paidCount: 91, bestStreak: 0 }).find((a) => a.id === 'p25')?.unlocked).toBe(false)
  })
  test('progress hint never goes past the target', () => {
    const p = computeAchievements({ paidCount: 400, bestStreak: 0 }).find((a) => a.id === 'p100')
    expect(p).toMatchObject({ current: 365, target: 365 })
  })
  test('first run records old badges silently, later runs announce new ones once', () => {
    const now = computeAchievements({ paidCount: 10, bestStreak: 8 })
    const first = evaluateNew(now, null)
    expect(first.announce).toHaveLength(0)
    expect([...first.nextSeen].sort()).toEqual(['first', 'streak7'])
    const later = evaluateNew(computeAchievements({ paidCount: 92, bestStreak: 8 }), first.nextSeen)
    expect(later.announce.map((a) => a.id)).toEqual(['p25'])
    expect(evaluateNew(computeAchievements({ paidCount: 92, bestStreak: 8 }), later.nextSeen).announce).toHaveLength(0)
  })
  test('seen badges are stored and read back', () => {
    const mem = new Map<string, string>()
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) }
    expect(loadSeen(store, 'k')).toBeNull()
    saveSeen(store, 'k', new Set(['first']))
    expect([...(loadSeen(store, 'k') ?? [])]).toEqual(['first'])
  })
})
