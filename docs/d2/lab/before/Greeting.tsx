import { CalendarCheck, CheckCircle2, Clock, Flame, Lock, Sparkles, Target, Trophy, type LucideIcon } from 'lucide-react'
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

/** Today's state as a short chip (icon + words, never colour alone) and one line about what to do next. */
function describe(state: number): { chip: MessageKey; line: MessageKey | null; icon: LucideIcon; tone: 'gold' | 'mint' | 'plain' } {
  switch (state) {
    case DrawState.ReadyToDraw:
      return { chip: 'hero.state.ready', line: 'nudge.canDraw', icon: Sparkles, tone: 'gold' }
    case DrawState.DepositDue:
      return { chip: 'hero.state.due', line: 'nudge.due.later', icon: Clock, tone: 'gold' }
    case DrawState.DoneToday:
      return { chip: 'hero.state.done', line: 'nudge.done', icon: CheckCircle2, tone: 'mint' }
    case DrawState.Completed:
      return { chip: 'hero.state.completed', line: 'nudge.completed', icon: Trophy, tone: 'mint' }
    case DrawState.NoPlan:
      return { chip: 'hero.state.none', line: 'nudge.noPlan', icon: CalendarCheck, tone: 'plain' }
    case DrawState.WaitingForBlock:
    case DrawState.NeedsCommit:
      return { chip: 'hero.state.locking', line: 'nudge.locking', icon: Lock, tone: 'gold' }
    default:
      return { chip: 'hero.state.none', line: null, icon: CalendarCheck, tone: 'plain' }
  }
}

/**
 * The top of the first card on the home page: a time-of-day greeting, who you are, today's state, and three quick numbers.
 * It only reads data the page already has. The main action sits right below it in the same card.
 */
export function Greeting({ view, todayDay }: { view: SavingsView; todayDay: number }) {
  const { t } = useI18n()
  const now = useNow(30)
  const { chip, line, icon: Icon, tone } = describe(view.drawState)
  const stats = computeSavingsStats({ plan: view.plan, draws: view.draws, remainingSet: view.remainingSet, targetRaw: view.targetRaw, vndPerUsdc: view.vndPerUsdc, todayDay })

  return (
    <div className="fade-up">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="display text-balance text-lg font-semibold sm:text-xl" style={{ color: 'var(--ink-2)' }}>
            {t(greetingKey(new Date(now).getHours()))}
          </h2>
          {view.address && <ProfileChip address={view.address} size={32} className="mt-1" />}
        </div>
        <span className={`chip shrink-0 ${tone === 'mint' ? 'chip-mint' : tone === 'gold' ? 'chip-gold' : ''}`}>
          <Icon className="size-3.5" aria-hidden />
          {t(chip)}
        </span>
      </div>
      {line && (
        <p className="display mt-3 text-pretty text-xl font-bold leading-snug sm:text-2xl">{t(line)}</p>
      )}
      {stats.active && (
        <dl className="mt-4 grid grid-cols-3 gap-2">
          <div className="stat">
            <dt className="flex items-center gap-1 text-xs font-medium" style={{ color: 'var(--muted)' }}>
              <Flame className="size-3.5" style={{ color: stats.streak > 0 ? 'var(--flame)' : 'var(--subtle)' }} aria-hidden />
              {t('stats.streak')}
            </dt>
            <dd className="display text-xl font-bold tabular-nums">
              {stats.streak}
              <span className="ml-1 text-xs font-normal" style={{ color: 'var(--subtle)' }}>
                {t('stats.unitDays')}
              </span>
            </dd>
          </div>
          <div className="stat">
            <dt className="flex items-center gap-1 text-xs font-medium" style={{ color: 'var(--muted)' }}>
              <Target className="size-3.5" style={{ color: 'var(--mint)' }} aria-hidden />
              {t('hero.goal')}
            </dt>
            <dd className="display text-xl font-bold tabular-nums">{stats.pct.toFixed(stats.pct >= 10 ? 0 : 1)}%</dd>
          </div>
          <div className="stat">
            <dt className="flex items-center gap-1 text-xs font-medium" style={{ color: 'var(--muted)' }}>
              <Sparkles className="size-3.5" style={{ color: 'var(--accent)' }} aria-hidden />
              {t('stats.turnsLeft')}
            </dt>
            <dd className="display text-xl font-bold tabular-nums">{stats.turnsLeft}</dd>
          </div>
        </dl>
      )}
    </div>
  )
}
