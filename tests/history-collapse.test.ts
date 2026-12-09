import { describe, expect, test } from 'bun:test'
import { collapseMissed, type HistoryRow } from '@/lib/history'

const missed = (day: number): HistoryRow => ({ key: `missed-${day}`, day, kind: 'missed' })
const paid = (day: number): HistoryRow => ({ key: `draw-${day}`, day, kind: 'paid', order: 1 })

describe('folding missed days', () => {
  test('a run of missed days becomes one entry that still holds every day', () => {
    const rows = [paid(20), missed(19), missed(18), missed(17), paid(16)]
    const entries = collapseMissed(rows)
    expect(entries).toHaveLength(3)
    const run = entries[1]
    expect(run.type).toBe('missed-run')
    if (run.type === 'missed-run') {
      expect(run.rows.map((r) => r.day)).toEqual([19, 18, 17])
      expect([run.fromDay, run.toDay]).toEqual([17, 19])
    }
  })

  test('a single missed day stays a normal row', () => {
    const entries = collapseMissed([paid(10), missed(9), paid(8)])
    expect(entries.map((e) => e.type)).toEqual(['row', 'row', 'row'])
  })

  test('missed days that are not next to each other are not folded together', () => {
    // Day 15 is missing from the list (a filter hid it), so 17 and 12 are not one run.
    const entries = collapseMissed([missed(17), missed(16), missed(12), missed(11)])
    expect(entries.map((e) => e.type)).toEqual(['missed-run', 'missed-run'])
  })

  test('no record is ever lost', () => {
    const rows = [paid(30), missed(29), missed(28), paid(27), missed(26), missed(25), missed(24), missed(23), paid(22), missed(21)]
    const count = collapseMissed(rows).reduce((n, e) => n + (e.type === 'row' ? 1 : e.rows.length), 0)
    expect(count).toBe(rows.length)
  })

  test('an empty list stays empty', () => {
    expect(collapseMissed([])).toEqual([])
  })
})
