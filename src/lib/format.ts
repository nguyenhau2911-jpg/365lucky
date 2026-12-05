import { Amount } from '@/onchain-money'
import { USDC_DECIMALS, usdcToVnd } from '@/lib/savings'

/** Display-only helpers. They never feed a calculation or a contract call. */

export type NumberLocale = 'vi-VN' | 'en-US'

const NBSP = '\u00a0'

/** VND always uses dots between thousands and the ₫ sign: 183.000 ₫ */
export function formatVnd(value: number): string {
  return `${Math.trunc(value).toLocaleString('vi-VN')}${NBSP}₫`
}

/** USDC number without a unit. Overview screens show 2 decimals, detail screens all 6. */
export function formatUsdcNumber(raw: bigint, locale: NumberLocale, detail = false): string {
  const digits = detail ? USDC_DECIMALS : 2
  const [whole, fraction] = Amount.fromRaw(raw, USDC_DECIMALS).toFixed(digits).split('.')
  const grouped = BigInt(whole).toLocaleString(locale)
  const separator = locale === 'vi-VN' ? ',' : '.'
  return fraction ? `${grouped}${separator}${fraction}` : grouped
}

export function formatUsdc(raw: bigint, locale: NumberLocale, detail = false): string {
  return `${formatUsdcNumber(raw, locale, detail)}${NBSP}USDC`
}

/** "7,04 USDC ≈ 183.000 ₫". Falls back to the USDC part while the rate loads. */
export function formatUsdcWithVnd(raw: bigint, vndPerUsdc: bigint | undefined, locale: NumberLocale, detail = false): string {
  const usdc = formatUsdc(raw, locale, detail)
  return vndPerUsdc === undefined ? usdc : `${usdc} ≈ ${formatVnd(usdcToVnd(raw, vndPerUsdc))}`
}

/* ---------- time ---------- */

const UNITS: readonly (readonly [Intl.RelativeTimeFormatUnit, number])[] = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
  ['second', 1],
]

/** "2 giờ trước" / "in 5 hours". `diffSeconds` is target minus now. */
export function formatRelative(diffSeconds: number, locale: string): string {
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  if (Math.abs(diffSeconds) < 45) return formatter.format(0, 'second')
  for (const [unit, size] of UNITS) {
    if (Math.abs(diffSeconds) >= size) return formatter.format(Math.round(diffSeconds / size), unit)
  }
  return formatter.format(0, 'second')
}

/** A bare duration such as "5 giờ" or "20 minutes". */
export function formatDuration(seconds: number, locale: string): string {
  const s = Math.max(0, seconds)
  const [unit, size] = s >= 172_800 ? (['day', 86_400] as const) : s >= 3_600 ? (['hour', 3_600] as const) : (['minute', 60] as const)
  const value = Math.max(1, Math.floor(s / size))
  return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(value)
}

export function formatExactTime(ms: number, locale: string): string {
  return new Date(ms).toLocaleString(locale, { dateStyle: 'full', timeStyle: 'long' })
}

export function shortHexValue(value: string, head = 6, tail = 4): string {
  return value.length <= head + tail + 3 ? value : `${value.slice(0, head)}...${value.slice(-tail)}`
}

/** The current time in milliseconds. Kept here so components do not read the clock while rendering. */
export function nowMs(): number {
  return Date.now()
}
