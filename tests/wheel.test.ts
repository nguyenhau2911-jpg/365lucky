import { describe, expect, test } from 'bun:test'
import { landingAngle, slotAtPointer } from '@/components/GroupWheel'

describe('wheel geometry', () => {
  test('landing angle puts the chosen slot under the pointer', () => {
    for (const count of [8, 9]) {
      for (let k = 0; k < count; k++) {
        const a = landingAngle(k, count)
        expect(slotAtPointer(a, count)).toBe(k)
        // after extra full turns the answer does not change
        expect(slotAtPointer(a + 360 * 5, count)).toBe(k)
      }
    }
  })
  test('the pointer reads slot 0 with no rotation and the last slot just before a full turn', () => {
    expect(slotAtPointer(0, 8)).toBe(0)
    expect(slotAtPointer(359.9, 8)).toBe(0)
    expect(slotAtPointer(44, 8)).toBe(7)
    expect(slotAtPointer(45.1, 8)).toBe(6)
  })
})
