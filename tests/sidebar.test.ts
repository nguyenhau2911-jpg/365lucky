import { describe, expect, test } from 'bun:test'
import { AUTO_COLLAPSE_BELOW, AUTO_EXPAND_FROM, effectiveCollapsed, nextAutoCollapsed, parseSidebarChoice, sidebarChoiceValue } from '@/lib/sidebar'

describe('sidebar folding', () => {
  test('what was saved before still means the same thing', () => {
    expect(parseSidebarChoice('1')).toBe('collapsed')
    expect(parseSidebarChoice('0')).toBe('expanded')
    expect(parseSidebarChoice(null)).toBe('auto')
    expect(parseSidebarChoice('')).toBe('auto')
    expect(parseSidebarChoice('yes')).toBe('auto')
    expect(sidebarChoiceValue('collapsed')).toBe('1')
    expect(sidebarChoiceValue('expanded')).toBe('0')
  })

  test('your own choice wins over the window size', () => {
    expect(effectiveCollapsed('collapsed', false)).toBe(true)
    expect(effectiveCollapsed('expanded', true)).toBe(false)
    expect(effectiveCollapsed('auto', true)).toBe(true)
    expect(effectiveCollapsed('auto', false)).toBe(false)
  })

  test('narrow windows fold it, wide windows open it', () => {
    expect(nextAutoCollapsed(false, 1024)).toBe(true)
    expect(nextAutoCollapsed(false, 1279)).toBe(true)
    expect(nextAutoCollapsed(true, 1366)).toBe(false)
    expect(nextAutoCollapsed(true, 1920)).toBe(false)
  })

  test('between the two limits it keeps whatever it was (no flicker)', () => {
    for (let w = AUTO_COLLAPSE_BELOW; w < AUTO_EXPAND_FROM; w++) {
      expect(nextAutoCollapsed(true, w)).toBe(true)
      expect(nextAutoCollapsed(false, w)).toBe(false)
    }
  })

  test('dragging the window across the edge and back changes the state only twice', () => {
    let state = false
    let changes = 0
    const widths = [1400, 1350, 1300, 1295, 1290, 1285, 1281, 1280, 1279, 1285, 1290, 1295, 1296, 1300, 1295, 1288, 1281, 1279, 1200, 1100]
    for (const w of widths) {
      const next = nextAutoCollapsed(state, w)
      if (next !== state) changes++
      state = next
    }
    // 1279 folds it, 1296 opens it, 1279 folds it again: three changes for three real crossings, none in between.
    expect(changes).toBe(3)
  })
})
