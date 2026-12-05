import { ProfileChip } from '@/components/ProfileChip'
import { useNow } from '@/hooks/useNow'
import type { SavingsView } from '@/hooks/useSavings'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { DrawState } from '@/lib/savings'

function greetingKey(hour: number): MessageKey {
  if (hour >= 5 && hour < 12) return 'greet.morning'
  if (hour >= 12 && hour < 18) return 'greet.afternoon'
  if (hour >= 18 && hour < 22) return 'greet.evening'
  return 'greet.night'
}

/** A time-of-day greeting with one short line about what to do next. */
export function Greeting({ view }: { view: SavingsView }) {
  const { t } = useI18n()
  const now = useNow(30)

  let line: string | null
  switch (view.drawState) {
    case DrawState.ReadyToDraw:
      line = t('nudge.canDraw')
      break
    case DrawState.DepositDue:
      line = t('nudge.due.later')
      break
    case DrawState.DoneToday:
      line = t('nudge.done')
      break
    case DrawState.Completed:
      line = t('nudge.completed')
      break
    case DrawState.NoPlan:
      line = t('nudge.noPlan')
      break
    case DrawState.WaitingForBlock:
    case DrawState.NeedsCommit:
      line = t('nudge.locking')
      break
    default:
      line = null
  }

  return (
    <div>
      <h2 className="display text-balance text-2xl font-bold">{t(greetingKey(new Date(now).getHours()))}</h2>
      {view.address && <ProfileChip address={view.address} size={28} className="mt-2" />}
      {line && (
        <p className="mt-1 text-pretty text-sm" style={{ color: 'var(--muted)' }}>
          {line}
        </p>
      )}
    </div>
  )
}
