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

interface Props {
  list: Achievement[]
  onShare: (id: AchievementId) => void
}

/** Badge grid. A locked badge says how far you are; an earned one can be shared as a picture. */
export function Achievements({ list, onShare }: Props) {
  const { t } = useI18n()
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {list.map((badge) => {
        const Icon = ICONS[badge.id]
        const name = t(`ach.${badge.id}.title` as MessageKey)
        return (
          <li
            key={badge.id}
            className="inner flex items-center gap-3 p-3"
            style={badge.unlocked ? { borderColor: 'var(--accent)' } : undefined}
          >
            <span
              className="flex size-11 shrink-0 items-center justify-center rounded-full"
              style={badge.unlocked ? { background: 'var(--accent-gradient)', color: 'var(--on-accent)' } : { background: 'var(--surface-muted)', color: 'var(--subtle)' }}
            >
              <Icon className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{name}</p>
              <p className="text-pretty text-xs" style={{ color: 'var(--muted)' }}>
                {badge.unlocked ? t(`ach.${badge.id}.desc` as MessageKey) : t('ach.progress', { current: badge.current, target: badge.target })}
              </p>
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
