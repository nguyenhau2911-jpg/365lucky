import { useId } from 'react'
import { AlertTriangle, Info } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { AvatarPicker } from '@/components/AvatarPicker'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { CHOICE_MODES, type ChoiceDraft, type ChoiceMode } from '@/lib/groupProfiles'
import { cleanName, graphemeCount, NAME_MAX, shortAddress, validateName, type NameError, type Profile } from '@/lib/profile'

interface Props {
  draft: ChoiceDraft
  onChange: (next: ChoiceDraft) => void
  profile: Profile | null
  address: string | undefined
  /** A problem to show under the form (after trying to continue). */
  error: NameError | 'noProfile' | null
}

/** "Dùng tên và hình này trong nhóm?": use my profile, a name just for this group, or the wallet address only (the default). */
export function IdentityChoice({ draft, onChange, profile, address, error }: Props) {
  const { t } = useI18n()
  const group = useId()
  const errorId = useId()
  const nameCheck = validateName(draft.name)
  const nameError = draft.mode === 'custom' && !nameCheck.ok && cleanName(draft.name).length > 0 ? nameCheck.error : null
  const shown = error ?? nameError

  const optionKey: Record<ChoiceMode, MessageKey> = { profile: 'gi.opt.profile', custom: 'gi.opt.custom', address: 'gi.opt.address' }
  const hint = (mode: ChoiceMode): string =>
    mode === 'profile' ? (profile ? t('gi.opt.profileHint') : t('gi.opt.noProfile')) : mode === 'custom' ? t('gi.opt.customHint') : t('gi.opt.addressHint', { address: address ? shortAddress(address) : '0x...' })
  // The default is last in the data but first for the eye: safest option on top.
  const order: ChoiceMode[] = ['address', 'profile', 'custom']

  return (
    <fieldset className="space-y-3">
      <legend className="label mb-1">{t('gi.title')}</legend>
      {order.filter((m) => CHOICE_MODES.includes(m)).map((mode) => {
        const disabled = mode === 'profile' && !profile
        const checked = draft.mode === mode
        return (
          <div key={mode} className="inner p-3" style={{ outline: checked ? '2px solid var(--accent)' : undefined, outlineOffset: -2, opacity: disabled ? 0.7 : 1 }}>
            <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
              <input type="radio" name={group} checked={checked} disabled={disabled} onChange={() => onChange({ ...draft, mode })} className="mt-1 size-5 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t(optionKey[mode])}</span>
                <span className="block text-pretty text-xs" style={{ color: 'var(--muted)' }}>
                  {hint(mode)}
                </span>
                {mode === 'profile' && profile && (
                  <span className="mt-2 flex items-center gap-2 text-sm font-semibold">
                    <Avatar id={profile.avatar} bg={profile.bg} size={28} /> {profile.name}
                  </span>
                )}
              </span>
            </label>
            {mode === 'custom' && checked && (
              <div className="mt-3 space-y-3 pl-8">
                <div>
                  <input
                    value={draft.name}
                    onChange={(e) => onChange({ ...draft, name: e.target.value })}
                    placeholder={t('profile.namePh')}
                    aria-label={t('profile.name')}
                    aria-invalid={shown !== null}
                    aria-describedby={shown ? errorId : undefined}
                    autoComplete="off"
                    spellCheck={false}
                    className="inner min-h-[48px] w-full bg-transparent px-3 text-base outline-none"
                    style={{ color: 'var(--ink)' }}
                  />
                  <p className="mt-1 text-right text-xs tabular-nums" style={{ color: 'var(--subtle)' }}>
                    {t('profile.count', { n: graphemeCount(cleanName(draft.name)), max: NAME_MAX })}
                  </p>
                </div>
                <AvatarPicker avatar={draft.avatar} bg={draft.bg} onAvatar={(avatar) => onChange({ ...draft, avatar })} onBg={(bg) => onChange({ ...draft, bg })} />
              </div>
            )}
          </div>
        )
      })}

      <p id={errorId} role="alert" className="min-h-[1.25rem] text-sm" style={{ color: 'var(--danger)' }}>
        {shown && (
          <span className="flex items-start gap-1.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {shown === 'noProfile' ? t('gi.err.noProfile') : t(`profile.err.${shown}` as MessageKey)}
          </span>
        )}
      </p>
      <p className="flex items-start gap-2 text-pretty text-xs" style={{ color: 'var(--muted)' }}>
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {t('gi.note')}
      </p>
      <p className="text-pretty text-xs" style={{ color: 'var(--pending)' }}>
        {t('gi.mock')}
      </p>
    </fieldset>
  )
}
