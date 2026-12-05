import { useEffect } from 'react'
import { useI18n } from '@/i18n'
import { lastNotifiedDay, markNotifiedDay, showBrowserNotification } from '@/lib/notify'
import { useDailyReminder } from '@/lib/prefs'
import { toast } from '@/lib/toast'
import { DrawState, type DrawStateValue } from '@/lib/savings'

interface Args {
  drawState: DrawStateValue
  /** Start of the next UTC day in seconds (0 until loaded). */
  nextDayStart: number
  instantDraws: boolean
}

/**
 * Alerts you once per UTC day when your draw turn is back. It fires when the app is open
 * (live at midnight UTC, or when you come back and today's turn is waiting).
 */
export function useDrawReminder({ drawState, nextDayStart, instantDraws }: Args): void {
  const { reminder } = useDailyReminder()
  const { t } = useI18n()

  useEffect(() => {
    if (!reminder || instantDraws || nextDayStart <= 0) return
    if (drawState !== DrawState.ReadyToDraw) return
    const today = nextDayStart / 86_400 - 1
    if (lastNotifiedDay() >= today) return
    markNotifiedDay(today)
    toast.show({ tone: 'info', kind: 'milestone', title: t('notify.title'), body: t('notify.body') })
    if (document.hidden) showBrowserNotification(t('notify.title'), t('notify.body'))
  }, [reminder, instantDraws, drawState, nextDayStart, t])
}
