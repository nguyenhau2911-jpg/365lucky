import { useMemo } from 'react'
import { useI18n } from '@/i18n'
import { useVndRate } from '@/hooks/useVndRate'
import { formatUsdc, formatUsdcNumber, formatUsdcWithVnd, formatVnd, type NumberLocale } from '@/lib/format'
import { useAmountCurrency } from '@/lib/prefs'
import { usdcToVnd } from '@/lib/savings'

/**
 * Formatters bound to the current language and the fixed VND rate. Display only.
 * With the amount unit set to VND every amount also shows its USDC/VND counterpart (`showVnd`);
 * with USDC only USDC is shown.
 */
export function useMoney() {
  const { locale } = useI18n()
  const rate = useVndRate()
  const { currency } = useAmountCurrency()
  const showVnd = currency === 'VND'
  const numberLocale: NumberLocale = locale === 'vi-VN' ? 'vi-VN' : 'en-US'
  return useMemo(
    () => ({
      rate,
      showVnd,
      numberLocale,
      /** 7,04 */
      num: (raw: bigint, detail = false) => formatUsdcNumber(raw, numberLocale, detail),
      /** 7,04 USDC */
      usdc: (raw: bigint, detail = false) => formatUsdc(raw, numberLocale, detail),
      /** 7,04 USDC ≈ 183.000 ₫ */
      both: (raw: bigint, detail = false) => (showVnd ? formatUsdcWithVnd(raw, rate, numberLocale, detail) : formatUsdc(raw, numberLocale, detail)),
      /** 183.000 ₫ ≈ 7,04 USDC (VND first) */
      vndFirst: (raw: bigint, detail = false) =>
        !showVnd || rate === undefined ? formatUsdc(raw, numberLocale, detail) : `${formatVnd(usdcToVnd(raw, rate))} ≈ ${formatUsdc(raw, numberLocale, detail)}`,
      /** 183.000 ₫ */
      vnd: (value: number) => formatVnd(value),
      /** VND equivalent of a raw USDC amount, formatted, or undefined while the rate loads. */
      vndOf: (raw: bigint) => (!showVnd || rate === undefined ? undefined : formatVnd(usdcToVnd(raw, rate))),
      /** The USDC value of a VND amount (rounded up), whatever the display unit. */
      usdcOfVnd: (value: number) =>
        rate === undefined ? '...' : formatUsdc((BigInt(Math.ceil(value)) * 1_000_000n + rate - 1n) / rate, numberLocale, false),
      /** A VND amount shown as VND, or as its USDC value when the unit is USDC. */
      fromVnd: (value: number) =>
        showVnd ? formatVnd(value) : rate === undefined ? '...' : formatUsdc((BigInt(Math.ceil(value)) * 1_000_000n + rate - 1n) / rate, numberLocale, false),
    }),
    [numberLocale, rate, showVnd],
  )
}
