import { describe, expect, test } from 'bun:test'
import { usdcTextToRaw, usdcTextToVnd, vndToUsdcText, addGoal, goalMissingVnd, goalPct, goalsKey, jarVnd, loadGoals, MAX_GOALS, removeGoal, saveGoals, updateGoal, validateGoal } from '@/lib/freeGoals'

const memory = () => {
  const map = new Map<string, string>()
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) }
}

describe('splurge goals', () => {
  test('validates names, targets and the limit', () => {
    expect(validateGoal('  ', 100, 0)).toBe('name')
    expect(validateGoal('x'.repeat(41), 100, 0)).toBe('name')
    expect(validateGoal('Đi du lịch', 0, 0)).toBe('target')
    expect(validateGoal('Đi du lịch', 1.5, 0)).toBe('target')
    expect(validateGoal('Đi du lịch', 5_000_000, MAX_GOALS)).toBe('limit')
    expect(validateGoal('Đi du lịch', 5_000_000, MAX_GOALS, false)).toBeNull()
    expect(validateGoal('Mua xe máy mới', 45_000_000, 0)).toBeNull()
  })

  test('adds, edits and removes goals', () => {
    let goals = addGoal([], { id: 'a', name: '  Đi du lịch ', targetVnd: 10_000_000 })
    goals = addGoal(goals, { id: 'b', name: 'Mua điện thoại mới', targetVnd: 20_000_000 })
    expect(goals[0].name).toBe('Đi du lịch')
    goals = updateGoal(goals, 'b', { name: ' Điện thoại ', targetVnd: 25_000_000 })
    expect(goals[1]).toEqual({ id: 'b', name: 'Điện thoại', targetVnd: 25_000_000 })
    expect(removeGoal(goals, 'a').map((g) => g.id)).toEqual(['b'])
  })

  test('measures the jar against the target', () => {
    // 5 USDC at 26,000 = 130,000 VND
    expect(jarVnd(5_000_000n, 26000n)).toBe(130_000)
    expect(goalPct(5_000_000n, 260_000, 26000n)).toBe(50)
    expect(goalPct(5_000_000n, 100_000, 26000n)).toBe(100)
    expect(goalMissingVnd(5_000_000n, 260_000, 26000n)).toBe(130_000)
    expect(goalMissingVnd(5_000_000n, 100_000, 26000n)).toBe(0)
    expect(goalPct(0n, 100_000, 26000n)).toBe(0)
  })

  test('saves per wallet and ignores broken data', () => {
    const storage = memory()
    const key = goalsKey('0xABC', '0xDEF')
    expect(key).toBe(goalsKey('0xabc', '0xdef'))
    saveGoals(storage, key, [{ id: 'a', name: 'Đi du lịch', targetVnd: 10_000_000 }])
    expect(loadGoals(storage, key)).toEqual([{ id: 'a', name: 'Đi du lịch', targetVnd: 10_000_000 }])
    storage.setItem(key, JSON.stringify([{ id: 1 }, { id: 'x', name: '', targetVnd: 5 }, { id: 'ok', name: 'Ok', targetVnd: 5 }]))
    expect(loadGoals(storage, key).map((g) => g.id)).toEqual(['ok'])
    storage.setItem(key, 'not json')
    expect(loadGoals(storage, key)).toEqual([])
  })

  test('converts a target typed in USDC', () => {
    expect(usdcTextToRaw('12.5')).toBe(12_500_000n)
    expect(usdcTextToRaw('12,5')).toBe(12_500_000n)
    expect(usdcTextToRaw('0')).toBeNull()
    expect(usdcTextToRaw('1.1234567')).toBeNull()
    expect(usdcTextToRaw('abc')).toBeNull()
    expect(usdcTextToVnd('10', 26000n)).toBe(260_000)
    expect(usdcTextToVnd('0.000001', 26000n)).toBe(1)
    expect(vndToUsdcText(260_000, 26000n)).toBe('10')
    expect(vndToUsdcText(10_000_000, 26000n)).toBe('384.615385')
  })
})
