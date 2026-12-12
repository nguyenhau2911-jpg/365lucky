import { CalendarCheck, CheckCircle2, Clock, Flame, Lock, Sparkles, Trophy, type LucideIcon } from 'lucide-react'
import { ProfileChip } from '@/components/ProfileChip'
import { useNow } from '@/hooks/useNow'
import type { SavingsView } from '@/hooks/useSavings'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { DrawState } from '@/lib/savings'
import { computeSavingsStats } from '@/lib/stats'

function greetingKey(hour: number): MessageKey {
  if (hour >= 5 && hour < 12) return 'greet.morning'
  if (hour >= 12 && hour < 18) return 'greet.afternoon'
  if (hour >= 18 && hour < 22) return 'greet.evening'
  return 'greet.night'
}

/** Today's state as a short chip: an icon and words, never colour alone. */
function describe(state: number): { chip: MessageKey; icon: LucideIcon; tone: 'gold' | 'mint' | 'plain' } {
  switch (state) {
    case DrawState.ReadyToDraw:
      return { chip: 'hero.state.ready', icon: Sparkles, tone: 'gold' }
    case DrawState.DepositDue:
      return { chip: 'hero.state.due', icon: Clock, tone: 'gold' }
    case DrawState.DoneToday:
      return { chip: 'hero.state.done', icon: CheckCircle2, tone: 'mint' }
    case DrawState.Completed:
      return { chip: 'hero.state.completed', icon: Trophy, tone: 'mint' }
    case DrawState.WaitingForBlock:
    case DrawState.NeedsCommit:
      return { chip: 'hero.state.locking', icon: Lock, tone: 'gold' }
    default:
      return { chip: 'hero.state.none', icon: CalendarCheck, tone: 'plain' }
  }
}

/**
 * The top of the first card on the home page: a time-of-day greeting, who you are, today's state, and one line that says
 * where you are in the 365 days. It only reads data the page already has; the numbers are in the progress card.
 */
export function Greeting({ view, todayDay }: { view: SavingsView; todayDay: number }) {
  const { t } = useI18n()
  const now = useNow(30)
  const { chip, icon: Icon, tone } = describe(view.drawState)
  const stats = computeSavingsStats({ plan: view.plan, draws: view.draws, remainingSet: view.remainingSet, targetRaw: view.targetRaw, vndPerUsdc: view.vndPerUsdc, todayDay })

  return (
    <div className="fade-up">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <p className="display shrink-0 text-base font-semibold" style={{ color: 'var(--muted)' }}>
            {t(greetingKey(new Date(now).getHours()))}
          </p>
          {view.address && <ProfileChip address={view.address} size={32} className="min-w-0" />}
        </div>
        {/* Until the plan has been read (still loading, or the network failed) there is no state to show; "Not started" would be a guess. */}
        {view.plan !== undefined && (
          <span className={`chip shrink-0 ${tone === 'mint' ? 'chip-mint' : tone === 'gold' ? 'chip-gold' : ''}`}>
            <Icon className="size-3.5" aria-hidden />
            {t(chip)}
          </span>
        )}
      </div>
      {stats.active && (
        <div className="mt-3">
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm tabular-nums" style={{ color: 'var(--ink-2)' }}>
          <span className="font-semibold">{t('hero.dayOf', { n: stats.daysElapsed, total: 365 })}</span>
          <span style={{ color: 'var(--muted)' }}>{t('hero.drawn', { n: view.draws.length })}</span>
          <span className="inline-flex items-center gap-1" style={{ color: 'var(--muted)' }}>
            <Flame className="size-3.5" style={{ color: stats.streak > 0 ? 'var(--flame)' : 'var(--subtle)' }} aria-hidden />
            {t('hero.streak', { n: stats.streak })}
          </span>
          </p>
          {/* How far through the 365 days: a thin bar under the line, so the page opens with where you are. */}
          <div className="progress-track mt-2 !h-1.5" aria-hidden>
            <div className="progress-fill" style={{ width: `${Math.min(100, (stats.daysElapsed / 365) * 100)}%`, background: 'var(--sky)' }} />
          </div>
        </div>
      )}
    </div>
  )
}
