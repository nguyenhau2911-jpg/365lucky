import type { CSSProperties } from 'react'
import { Award, Check, Crown, Flame, Medal, Share2, Sprout, Trophy, Zap, type LucideIcon } from 'lucide-react'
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

/** Each badge has its own colour, so earned ones stand out at a glance. The icon, the check mark and the words carry the meaning too. */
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

/** Badge grid. An earned badge is filled with its colour and says what it is for; one still to earn is outlined, and shows how far you are. */
export function Achievements({ list, onShare }: Props) {
  const { t } = useI18n()
  const earned = list.filter((a) => a.unlocked).length
  const share = list.length > 0 ? Math.round((earned / list.length) * 100) : 0
  return (
    <div className="ach-shell">
      <div className="mb-3 flex items-center gap-3">
        <p className="shrink-0 text-sm font-semibold tabular-nums">{t('ach.summary', { n: earned, total: list.length })}</p>
        <div className="progress-track !h-2 flex-1" role="progressbar" aria-valuemin={0} aria-valuemax={list.length} aria-valuenow={earned} aria-label={t('ach.summary', { n: earned, total: list.length })}>
          <div className="progress-fill" style={{ width: `${share}%`, background: 'var(--paid)' }} />
        </div>
      </div>
      <ul className="ach-list">
        {list.map((badge) => {
          const Icon = ICONS[badge.id]
          const name = t(`ach.${badge.id}.title` as MessageKey)
          const hue = HUES[badge.id]
          const pct = badge.target > 0 ? Math.min(100, Math.round((badge.current / badge.target) * 100)) : 0
          return (
            <li key={badge.id} className="ach-item inner" data-unlocked={badge.unlocked ? '1' : '0'} style={{ '--hue': hue } as CSSProperties}>
              <span className="ach-icon" aria-hidden>
                <Icon className="size-[18px]" />
                {badge.unlocked && (
                  <span className="ach-check">
                    <Check className="size-2.5" strokeWidth={4} />
                  </span>
                )}
              </span>
              <div className="ach-text">
                <p className="text-sm font-semibold leading-snug">{name}</p>
                {badge.unlocked && (
                  <p className="text-pretty text-xs leading-snug" style={{ color: 'var(--muted)' }}>
                    {t(`ach.${badge.id}.desc` as MessageKey)}
                  </p>
                )}
              </div>
              {badge.unlocked ? (
                <button
                  type="button"
                  className="ach-side inline-flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-[var(--surface-muted)]"
                  style={{ color: 'var(--link)' }}
                  onClick={() => onShare(badge.id)}
                  aria-label={`${t('ach.share')}: ${name}`}
                >
                  <Share2 className="size-4" aria-hidden />
                </button>
              ) : (
                <div className="ach-progress">
                  <div
                    className="progress-track !h-1.5 min-w-[44px] flex-1"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={badge.target}
                    aria-valuenow={badge.current}
                    aria-label={`${name}: ${t('ach.progress', { current: badge.current, target: badge.target })}`}
                  >
                    <div className="progress-fill" style={{ width: `${pct}%`, background: 'var(--hue)' }} />
                  </div>
                  <span className="shrink-0 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                    {badge.current}/{badge.target}
                  </span>
                  <span className="sr-only">{t('ach.locked')}</span>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
