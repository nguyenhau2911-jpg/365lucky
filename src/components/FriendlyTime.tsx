import { useState } from 'react'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { useNow } from '@/hooks/useNow'
import { formatDuration, formatExactTime, formatRelative } from '@/lib/format'

interface Props {
  /** Target time in ms since epoch. */
  at: number
  /** i18n key with {left}, used while `at` is still ahead (for example "còn {left} để gửi"). */
  future?: MessageKey
  /** i18n key with {ago}, used once `at` has passed. */
  past?: MessageKey
  className?: string
}

/** Friendly time ("2 giờ trước"). Tap or click it to flip to the exact date and time. */
export function FriendlyTime({ at, future, past, className }: Props) {
  const { t, locale } = useI18n()
  const now = useNow(30)
  const [exact, setExact] = useState(false)
  const diff = Math.round((at - now) / 1000)
  const full = formatExactTime(at, locale)
  const friendly =
    diff >= 0 && future
      ? t(future, { left: formatDuration(diff, locale) })
      : diff < 0 && past
        ? t(past, { ago: formatRelative(diff, locale) })
        : formatRelative(diff, locale)
  return (
    <button
      type="button"
      className={`-mx-0.5 inline-flex min-h-[44px] cursor-pointer items-center px-0.5 text-left sm:-my-1 sm:min-h-0 sm:py-1 underline decoration-dotted underline-offset-4 ${className ?? ''}`}
      title={full}
      aria-label={`${friendly}. ${t('time.tapExact')}`}
      aria-pressed={exact}
      onClick={() => setExact((v) => !v)}
    >
      {exact ? full : friendly}
    </button>
  )
}
