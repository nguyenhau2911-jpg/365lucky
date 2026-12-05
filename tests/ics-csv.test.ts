import { describe, expect, test } from 'bun:test'
import { csvCell, freeCsv, savingsCsv, toCsv, transfersCsv, usdcDecimal, vndOfRaw } from '@/lib/csv'
import { buildReminderIcs, foldLine, icsText } from '@/lib/ics'
import type { FreeEntry } from '@/lib/freeStats'
import type { TransferRecord } from '@/lib/transfers'

describe('csv', () => {
  test('quotes commas, quotes and line breaks', () => {
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('two\nlines')).toBe('"two\nlines"')
  })
  test('text that looks like a formula is made harmless, numbers are not touched', () => {
    expect(csvCell('=SUM(A1:A9)')).toBe("'=SUM(A1:A9)")
    expect(csvCell('+1 555')).toBe("'+1 555")
    expect(csvCell('@cmd')).toBe("'@cmd")
    expect(csvCell(-5)).toBe('-5')
    expect(csvCell(5n)).toBe('5')
    expect(csvCell(null)).toBe('')
  })
  test('starts with a byte-order mark and uses CRLF', () => {
    const text = toCsv([['a', 'b'], [1, 2]])
    expect(text.startsWith('\ufeff')).toBe(true)
    expect(text).toBe('\ufeffa,b\r\n1,2\r\n')
  })
  test('amounts are exact decimals', () => {
    expect(usdcDecimal(38_462n)).toBe('0.038462')
    expect(vndOfRaw(1_000_000n, 26000n)).toBe('26000')
  })
  test('exports for the three histories', () => {
    const entries: FreeEntry[] = [{ amount: 5_000_000n, timestamp: 1_700_000_000n, isWithdrawal: false, note: '=cheat, "note"' }]
    const free = freeCsv(entries, 26000n)
    expect(free).toContain('deposit,5,130000,')
    expect(free).toContain("\"'=cheat, \"\"note\"\"\"")
    const saved = savingsCsv([{ number: 7, day: 20_400n, revealedAt: 1_700_000_000n, amount: 269_231n, paid: true, paidAt: 1_700_000_100n }], 26000n)
    expect(saved).toContain(',7,0.269231,7000,paid,')
    const record: TransferRecord = { hash: '0xabc', to: '0x000000000000000000000000000000000000dEaD', amount: '1000000', at: 1_700_000_000_000, ok: false, note: 'rent' }
    expect(transfersCsv([record], 26000n)).toContain(',1,26000,failed,rent,0xabc')
  })
})

describe('calendar reminder', () => {
  const now = new Date(2026, 10, 9, 10, 0, 0) // 9 Nov 2026, 10:00 local
  test('repeats daily, with an alarm, and starts tomorrow if the time has passed', () => {
    const text = buildReminderIcs({ hour: 8, minute: 30, title: 'Quay so, hom nay', description: 'Dong; tien', now })
    expect(text.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(text).toContain('RRULE:FREQ=DAILY')
    expect(text).toContain('BEGIN:VALARM')
    expect(text).toContain('DTSTART:20261110T083000')
    expect(text).toContain('SUMMARY:Quay so\\, hom nay')
    expect(text).toContain('DESCRIPTION:Dong\\; tien')
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true)
  })
  test('starts today when the time is still ahead', () => {
    expect(buildReminderIcs({ hour: 20, minute: 0, title: 't', description: 'd', now })).toContain('DTSTART:20261109T200000')
  })
  test('escapes text and folds long lines without splitting characters', () => {
    expect(icsText('a\\b;c,d\ne')).toBe('a\\\\b\\;c\\,d\\ne')
    const long = foldLine('SUMMARY:' + 'Đ'.repeat(60))
    const lines = long.split('\r\n')
    expect(lines.length).toBeGreaterThan(1)
    for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    expect(lines.slice(1).every((l) => l.startsWith(' '))).toBe(true)
    expect(lines.join('').replace(/ /g, '')).toBe('SUMMARY:' + 'Đ'.repeat(60))
  })
})

import { cumulativeSeries } from '@/lib/chart'

describe('progress chart data', () => {
  test('adds up paid deposits day by day and ignores unpaid ones', () => {
    const draws = [
      { day: 10n, amount: 5n, paid: true },
      { day: 12n, amount: 7n, paid: true },
      { day: 12n, amount: 100n, paid: false },
    ]
    expect(cumulativeSeries(draws, 10, 13).map((p) => p.total)).toEqual([5n, 5n, 12n, 12n])
    expect(cumulativeSeries(draws, 14, 13)).toEqual([])
  })
})
