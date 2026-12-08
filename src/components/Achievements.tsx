import { Award, Crown, Flame, Medal, Share2, Sprout, Trophy, Zap, type LucideIcon } from 'lucide-react'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import type { Achievement, AchievementId } from '@/lib/achievements'

const ICONS: Record<AchievementId, LucideIcon> = {
  first: Sprout,
  streak7: Flame,
  streak30: Zap,
  streak100: Crown,
  p25: Medal,
  p50: Award,
  p75: Trophy,
  p100: Trophy,
}

/** Each badge has its own colour, so earned ones stand out at a glance. The icon and the words carry the meaning too. */
const HUES: Record<AchievementId, string> = {
  first: 'var(--mint)',
  streak7: 'var(--flame)',
  streak30: 'var(--violet)',
  streak100: 'var(--accent)',
  p25: 'var(--sky)',
  p50: 'var(--violet)',
  p75: 'var(--rose)',
  p100: 'var(--accent)',
}

interface Props {
  list: Achievement[]
  onShare: (id: AchievementId) => void
}

/** Badge grid. A locked badge says how far you are; an earned one can be shared as a picture. */
export function Achievements({ list, onShare }: Props) {
  const { t } = useI18n()
  return (
    <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
      {list.map((badge) => {
        const Icon = ICONS[badge.id]
        const name = t(`ach.${badge.id}.title` as MessageKey)
        const hue = HUES[badge.id]
        const pct = badge.target > 0 ? Math.min(100, Math.round((badge.current / badge.target) * 100)) : 0
        return (
          <li
            key={badge.id}
            className="inner flex items-center gap-3 p-3"
            style={badge.unlocked ? { borderColor: hue } : undefined}
          >
            <span
              className="flex size-11 shrink-0 items-center justify-center rounded-full"
              style={badge.unlocked ? { background: hue, color: 'var(--on-status)', boxShadow: `0 0 0 3px color-mix(in srgb, ${hue} 25%, transparent)` } : { background: 'var(--surface-muted)', color: 'var(--subtle)' }}
            >
              <Icon className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{name}</p>
              <p className="text-pretty text-xs" style={{ color: 'var(--muted)' }}>
                {badge.unlocked ? t(`ach.${badge.id}.desc` as MessageKey) : t('ach.progress', { current: badge.current, target: badge.target })}
              </p>
              {!badge.unlocked && (
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'var(--surface-muted)' }} aria-hidden>
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, background: hue }} />
                </div>
              )}
            </div>
            {badge.unlocked ? (
              <button
                type="button"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl"
                style={{ color: 'var(--link)' }}
                onClick={() => onShare(badge.id)}
                aria-label={`${t('ach.share')}: ${name}`}
              >
                <Share2 className="size-4" aria-hidden />
              </button>
            ) : (
              <span className="shrink-0 text-xs font-medium" style={{ color: 'var(--subtle)' }}>
                {t('ach.locked')}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
