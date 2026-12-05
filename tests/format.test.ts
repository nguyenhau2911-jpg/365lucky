import { describe, expect, test } from 'bun:test'
import { formatDuration, formatUsdc, formatUsdcNumber, formatUsdcWithVnd, formatVnd, shortHexValue } from '@/lib/format'

describe('money formatting', () => {
  test('VND uses dots and the dong sign', () => {
    expect(formatVnd(183000)).toBe('183.000\u00a0₫')
    expect(formatVnd(1999.9)).toBe('1.999\u00a0₫')
  })
  test('USDC shows 2 decimals in overviews and 6 in detail', () => {
    expect(formatUsdcNumber(7_040_000n, 'en-US')).toBe('7.04')
    expect(formatUsdcNumber(7_040_000n, 'vi-VN')).toBe('7,04')
    expect(formatUsdcNumber(7_040_001n, 'en-US', true)).toBe('7.040001')
    expect(formatUsdc(38_462n, 'en-US', true)).toBe('0.038462\u00a0USDC')
  })
  test('USDC and VND are shown together', () => {
    expect(formatUsdcWithVnd(1_000_000n, 26000n, 'en-US')).toBe('1.00\u00a0USDC ≈ 26.000\u00a0₫')
    expect(formatUsdcWithVnd(1_000_000n, undefined, 'en-US')).toBe('1.00\u00a0USDC')
  })
  test('groups large amounts', () => {
    expect(formatUsdcNumber(2_569_030_000n, 'en-US')).toBe('2,569.03')
  })
})

describe('addresses and durations', () => {
  test('short hex keeps head and tail', () => {
    expect(shortHexValue('0xe9Df0000000000000000000000000000000525a'.padEnd(42, '0').slice(0, 38) + '525a')).toMatch(/^0xe9Df\.\.\.525a$/)
    expect(shortHexValue('0x1234')).toBe('0x1234')
  })
  test('durations pick a readable unit', () => {
    expect(formatDuration(5 * 3600, 'en')).toBe('5 hours')
    expect(formatDuration(30, 'en')).toBe('1 minute')
    expect(formatDuration(3 * 86_400, 'en')).toBe('3 days')
  })
})
