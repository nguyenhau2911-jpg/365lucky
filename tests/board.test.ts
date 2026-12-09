import { describe, expect, test } from 'bun:test'
import { BOARD_MAX, groupByHundreds, parseJump, zoneOf } from '@/lib/board'

const cells = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ n: from + i }))

describe('number board helpers', () => {
  test('365 numbers fall into four groups: 1-100, 101-200, 201-300, 301-365', () => {
    const groups = groupByHundreds(cells(1, 365))
    expect(groups.map((g) => [g.from, g.to, g.cells.length])).toEqual([
      [1, 100, 100],
      [101, 200, 100],
      [201, 300, 100],
      [301, 365, 65],
    ])
  })

  test('a filter that hides whole groups leaves only the groups that still have cells', () => {
    const groups = groupByHundreds([{ n: 5 }, { n: 250 }, { n: 260 }])
    expect(groups.map((g) => [g.from, g.to, g.cells.length])).toEqual([
      [1, 100, 1],
      [201, 300, 2],
    ])
    expect(groupByHundreds([])).toEqual([])
  })

  test('the boundary numbers 100, 101, 300 and 365 land in the right group', () => {
    const groups = groupByHundreds([{ n: 100 }, { n: 101 }, { n: 300 }, { n: 365 }])
    expect(groups.map((g) => g.cells.map((c) => c.n))).toEqual([[100], [101], [300], [365]])
  })

  test('the go-to box accepts 1 to 365 and nothing else', () => {
    expect(parseJump('1')).toBe(1)
    expect(parseJump(' 365 ')).toBe(365)
    expect(parseJump('007')).toBe(7)
    expect(parseJump('0')).toBeNull()
    expect(parseJump('366')).toBeNull()
    expect(parseJump('-4')).toBeNull()
    expect(parseJump('12.5')).toBeNull()
    expect(parseJump('abc')).toBeNull()
    expect(parseJump('')).toBeNull()
    expect(parseJump('10000')).toBeNull()
    expect(BOARD_MAX).toBe(365)
  })
})

describe('zones', () => {
  test('numbers fall into the four blocks', () => {
    expect(zoneOf(1)).toBe(0)
    expect(zoneOf(100)).toBe(0)
    expect(zoneOf(101)).toBe(1)
    expect(zoneOf(300)).toBe(2)
    expect(zoneOf(301)).toBe(3)
    expect(zoneOf(365)).toBe(3)
    expect(zoneOf(0)).toBe(0)
  })

  test('the last block holds exactly 65 numbers', () => {
    const cells = Array.from({ length: 365 }, (_, i) => ({ n: i + 1 }))
    const groups = groupByHundreds(cells)
    expect(groups.map((g) => g.cells.length)).toEqual([100, 100, 100, 65])
    expect(groups.map((g) => [g.from, g.to])).toEqual([[1, 100], [101, 200], [201, 300], [301, 365]])
  })
})
