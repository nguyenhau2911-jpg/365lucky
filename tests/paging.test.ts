import { describe, expect, test } from 'bun:test'
import { firstGroups, firstPage, newestIds, nextLimit, remaining } from '@/lib/paging'

describe('paging helpers', () => {
  test('newest ids come newest first and never go below 1', () => {
    expect(newestIds(25, 10)).toEqual([25, 24, 23, 22, 21, 20, 19, 18, 17, 16])
    expect(newestIds(3, 10)).toEqual([3, 2, 1])
    expect(newestIds(0, 10)).toEqual([])
    expect(newestIds(5, 0)).toEqual([])
    expect(newestIds(5, -2)).toEqual([])
  })

  test('show more adds one page and stops at the total', () => {
    expect(nextLimit(10, 25)).toBe(20)
    expect(nextLimit(20, 25)).toBe(25)
    expect(nextLimit(25, 25)).toBe(25)
    expect(nextLimit(0, 0)).toBe(0)
    expect(nextLimit(10, 100, 5)).toBe(15)
    expect(remaining(10, 25)).toBe(15)
    expect(remaining(30, 25)).toBe(0)
  })

  test('first page copies and clips', () => {
    const list = [1, 2, 3, 4]
    expect(firstPage(list, 2)).toEqual([1, 2])
    expect(firstPage(list, 9)).toEqual([1, 2, 3, 4])
    expect(firstPage(list, 9)).not.toBe(list)
    expect(firstPage(list, -1)).toEqual([])
  })

  test('first groups keeps order and stops after the wanted number of groups', () => {
    const rows = [{ m: 'nov', d: 3 }, { m: 'nov', d: 2 }, { m: 'oct', d: 30 }, { m: 'oct', d: 29 }, { m: 'sep', d: 1 }]
    const two = firstGroups(rows, (r) => r.m, 2)
    expect(two.map((g) => [g.key, g.items.length])).toEqual([['nov', 2], ['oct', 2]])
    expect(firstGroups(rows, (r) => r.m, 9)).toHaveLength(3)
    expect(firstGroups([], (r: { m: string }) => r.m, 2)).toEqual([])
    expect(firstGroups(rows, (r) => r.m, 0)).toEqual([])
  })
})
