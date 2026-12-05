import { describe, expect, test } from 'bun:test'
import { amountTextToRaw, byteLength, goalPct, goalUsdcFromVnd, parseMembers, thresholdOptions, validateCreate } from '@/lib/sharedVault'

const A = '0x1111111111111111111111111111111111111111'
const B = '0x2222222222222222222222222222222222222222'
const C = '0x3333333333333333333333333333333333333333'

describe('shared vault helpers', () => {
  test('turns a VND goal into USDC, rounding up', () => {
    expect(goalUsdcFromVnd(26_000, 26000n)).toBe(1_000_000n)
    expect(goalUsdcFromVnd(10_000_000, 26000n)).toBe(384_615_385n)
    expect(goalUsdcFromVnd(1, 26000n)).toBe(39n)
  })

  test('reads typed amounts in USDC or VND', () => {
    expect(amountTextToRaw('12.5', 'USDC', 26000n, 'up')).toBe(12_500_000n)
    expect(amountTextToRaw('12,5', 'USDC', undefined, 'up')).toBe(12_500_000n)
    expect(amountTextToRaw('0', 'USDC', 26000n, 'up')).toBeNull()
    expect(amountTextToRaw('1.2345678', 'USDC', 26000n, 'up')).toBeNull()
    expect(amountTextToRaw('26000', 'VND', 26000n, 'up')).toBe(1_000_000n)
    expect(amountTextToRaw('100000', 'VND', 26000n, 'up')).toBe(3_846_154n)
    expect(amountTextToRaw('100000', 'VND', 26000n, 'down')).toBe(3_846_153n)
    expect(amountTextToRaw('100000', 'VND', undefined, 'up')).toBeNull()
    expect(amountTextToRaw('abc', 'VND', 26000n, 'up')).toBeNull()
  })

  test('parses pasted member addresses', () => {
    const r = parseMembers(`${A}, ${B}\n${A.toUpperCase().replace('0X', '0x')} nope ${C}`)
    expect(r.addresses.map((a) => a.toLowerCase())).toEqual([A, B, C])
    expect(r.invalid).toEqual(['nope'])
    expect(r.duplicates).toHaveLength(1)
  })

  test('checks the create form like the contract does', () => {
    const base = { name: 'Du lịch nhóm', goalName: 'Đà Nẵng', goalVnd: 5_000_000, members: [A, B, C], threshold: 2, creator: A }
    expect(validateCreate(base)).toBeNull()
    expect(validateCreate({ ...base, name: '  ' })).toBe('name')
    expect(validateCreate({ ...base, name: 'x'.repeat(41) })).toBe('name')
    expect(validateCreate({ ...base, goalName: '' })).toBe('goalName')
    expect(validateCreate({ ...base, goalVnd: 0 })).toBe('goal')
    expect(validateCreate({ ...base, members: [A] })).toBe('members')
    expect(validateCreate({ ...base, members: [A, B, C, '0x4', '0x5', '0x6'] })).toBe('members')
    expect(validateCreate({ ...base, creator: '0x9999999999999999999999999999999999999999' })).toBe('creator')
    expect(validateCreate({ ...base, threshold: 1 })).toBe('threshold')
    expect(validateCreate({ ...base, threshold: 4 })).toBe('threshold')
    expect(validateCreate({ ...base, invalid: 1 })).toBe('invalidAddress')
    expect(validateCreate({ ...base, duplicates: 1 })).toBe('duplicate')
    expect(byteLength('Đà')).toBe(4)
  })

  test('thresholds run from 2 to the member count', () => {
    expect(thresholdOptions(1)).toEqual([])
    expect(thresholdOptions(2)).toEqual([2])
    expect(thresholdOptions(5)).toEqual([2, 3, 4, 5])
  })

  test('goal progress is capped at 100', () => {
    expect(goalPct(0n, 100n)).toBe(0)
    expect(goalPct(25n, 100n)).toBe(25)
    expect(goalPct(1n, 3n)).toBe(33.3)
    expect(goalPct(500n, 100n)).toBe(100)
    expect(goalPct(5n, 0n)).toBe(0)
  })
})
