import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Avatar } from '@/components/Avatar'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { ALL_BACKGROUNDS, AVATAR_GROUPS, BACKGROUNDS, groupOfAvatar, isLegacyBackground, LEGACY_AVATARS, type AvatarGroupId, type AvatarId, type BackgroundId } from '@/lib/profile'

interface Props {
  avatar: AvatarId
  bg: BackgroundId
  onAvatar: (id: AvatarId) => void
  onBg: (id: BackgroundId) => void
}

const GROUPS: { id: AvatarGroupId; ids: readonly AvatarId[] }[] = [...AVATAR_GROUPS.map((g) => ({ id: g.id as AvatarGroupId, ids: g.ids as readonly AvatarId[] })), { id: 'legacy', ids: LEGACY_AVATARS }]

/**
 * The avatar picker: 24 pictures in four tabs (4 columns on a phone, 6 on a wide screen), a fifth small tab for the
 * pictures that were offered before, and eight background colours. Every tap target is at least 44px.
 */
export function AvatarPicker({ avatar, bg, onAvatar, onBg }: Props) {
  const { t } = useI18n()
  const base = useId()
  const [tab, setTab] = useState<AvatarGroupId>(() => groupOfAvatar(avatar))
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const bgLabel = `${base}-bg`
  const group = GROUPS.find((g) => g.id === tab) ?? GROUPS[0]

  // Left and right arrows move between tabs, as people expect from a tab list.
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = GROUPS[(index + step + GROUPS.length) % GROUPS.length]
    setTab(next.id)
    tabRefs.current[next.id]?.focus()
  }

  // The colour you already have stays selectable even if it is from the first set of colours.
  const colours = isLegacyBackground(bg) ? [...BACKGROUNDS, ...ALL_BACKGROUNDS.filter((b) => b.id === bg)] : BACKGROUNDS

  return (
    <>
      <div>
        <div className="label mb-2">{t('profile.avatar')}</div>
        <div className="-mx-1 overflow-x-auto px-1" role="tablist" aria-label={t('profile.groupLabel')}>
          <div className="flex min-w-max gap-1.5">
            {GROUPS.map((g, i) => (
              <button
                key={g.id}
                ref={(el) => {
                  tabRefs.current[g.id] = el
                }}
                type="button"
                role="tab"
                id={`${base}-tab-${g.id}`}
                aria-selected={tab === g.id}
                aria-controls={`${base}-panel`}
                tabIndex={tab === g.id ? 0 : -1}
                onClick={() => setTab(g.id)}
                onKeyDown={(e) => onTabKey(e, i)}
                className="min-h-[44px] whitespace-nowrap rounded-xl px-3 text-sm font-semibold"
                style={{ background: tab === g.id ? 'var(--accent)' : 'var(--surface-muted)', color: tab === g.id ? 'var(--on-accent)' : 'var(--ink-2)' }}
              >
                {t(`profile.group.${g.id}` as MessageKey)}
              </button>
            ))}
          </div>
        </div>

        <div id={`${base}-panel`} role="tabpanel" aria-labelledby={`${base}-tab-${group.id}`} className="mt-3">
          <h4 className="mb-2 text-sm font-bold">
            {t(`profile.groupTitle.${group.id}` as MessageKey)} <span className="font-normal tabular-nums" style={{ color: 'var(--subtle)' }}>({group.ids.length})</span>
          </h4>
          {group.id === 'legacy' && (
            <p className="mb-2 text-xs" style={{ color: 'var(--subtle)' }}>
              {t('profile.legacyNote')}
            </p>
          )}
          <div className="grid grid-cols-4 gap-2 md:grid-cols-6" role="radiogroup" aria-label={t(`profile.groupTitle.${group.id}` as MessageKey)}>
            {group.ids.map((id) => {
              const selected = avatar === id
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={t(`profile.avatar.${id}` as MessageKey)}
                  title={t(`profile.avatar.${id}` as MessageKey)}
                  onClick={() => onAvatar(id)}
                  className="flex min-h-[56px] items-center justify-center rounded-2xl p-1"
                  style={{ background: selected ? 'var(--surface-muted)' : 'transparent', outline: selected ? '3px solid var(--accent)' : '1px solid var(--border)', outlineOffset: selected ? 1 : -1, boxShadow: selected ? '0 0 0 4px rgba(247, 198, 90, 0.25)' : undefined }}
                >
                  <Avatar id={id} bg={bg} size={44} />
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div>
        <div className="label mb-2" id={bgLabel}>
          {t('profile.bg')}
        </div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby={bgLabel}>
          {colours.map((b) => (
            <button
              key={b.id}
              type="button"
              role="radio"
              aria-checked={bg === b.id}
              aria-label={t(`profile.bgName.${b.id}` as MessageKey)}
              title={t(`profile.bgName.${b.id}` as MessageKey)}
              onClick={() => onBg(b.id)}
              className="flex size-11 items-center justify-center rounded-full"
              style={{ outline: bg === b.id ? '3px solid var(--accent)' : '1px solid var(--border)', outlineOffset: 2 }}
            >
              <span className="size-8 rounded-full" style={{ background: b.color }} />
            </button>
          ))}
        </div>
      </div>
    </>
  )
}
