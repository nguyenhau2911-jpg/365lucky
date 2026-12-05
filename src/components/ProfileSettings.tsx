import { useId, useState } from 'react'
import { AlertTriangle, ChevronDown, Info, Trash2, UserRound } from 'lucide-react'
import { useAccount } from 'wagmi'
import { Avatar } from '@/components/Avatar'
import { AvatarPicker } from '@/components/AvatarPicker'
import { ProfileChip } from '@/components/ProfileChip'
import { useProfile } from '@/hooks/useProfile'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { cleanName, DEFAULT_AVATAR, DEFAULT_BG, graphemeCount, NAME_MAX, shortAddress, validateName, type AvatarId, type BackgroundId } from '@/lib/profile'
import { toast } from '@/lib/toast'

/** The editor for one wallet's profile. Remounted per address so drafts never leak between wallets. */
function ProfileEditor({ address }: { address: string }) {
  const { t } = useI18n()
  const { profile, save, remove } = useProfile(address)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(profile?.name ?? '')
  const [avatar, setAvatar] = useState<AvatarId>(profile?.avatar ?? DEFAULT_AVATAR)
  const [bg, setBg] = useState<BackgroundId>(profile?.bg ?? DEFAULT_BG)
  const [touched, setTouched] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const errorId = useId()
  const panelId = useId()

  const result = validateName(name)
  const cleaned = cleanName(name)
  const showError = !result.ok && (touched || cleaned.length > 0)
  const unchanged = profile !== null && result.ok && profile.name === result.name && profile.avatar === avatar && profile.bg === bg
  const previewName = result.ok ? result.name : shortAddress(address)

  const doSave = () => {
    setTouched(true)
    if (!result.ok) return
    save({ name: result.name, avatar, bg })
    setName(result.name)
    toast.minor(t('profile.saved'))
  }
  const doDelete = () => {
    if (!confirmDelete) return setConfirmDelete(true)
    remove()
    setName('')
    setAvatar(DEFAULT_AVATAR)
    setBg(DEFAULT_BG)
    setTouched(false)
    setConfirmDelete(false)
    toast.minor(t('profile.deleted'))
  }

  return (
    <section className="space-y-3" aria-label={t('profile.title')}>
      <div className="label">{t('profile.title')}</div>
      <button type="button" className="inner flex min-h-[64px] w-full items-center gap-3 px-3 py-2 text-left" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)}>
        <ProfileChip address={address} size={44} className="flex-1" />
        <span className="shrink-0 text-xs font-semibold" style={{ color: 'var(--link)' }}>
          {open ? t('profile.collapse') : t('profile.edit')}
        </span>
        <ChevronDown className="size-4 shrink-0 transition-transform" style={{ color: 'var(--subtle)', transform: open ? 'rotate(180deg)' : 'none' }} aria-hidden />
      </button>
      {!profile && !open && (
        <p className="px-1 text-xs" style={{ color: 'var(--subtle)' }}>
          {t('profile.none')}
        </p>
      )}

      {open && (
        <div id={panelId} className="space-y-4">
          <div>
            <label htmlFor="profile-name" className="label">
              {t('profile.name')}
            </label>
            <input
              id="profile-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setTouched(true)}
              placeholder={t('profile.namePh')}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={showError}
              aria-describedby={showError ? errorId : undefined}
              className="inner mt-1 min-h-[48px] w-full bg-transparent px-3 text-base outline-none"
              style={{ color: 'var(--ink)', borderColor: showError ? 'var(--danger)' : undefined }}
            />
            <div className="mt-1 flex items-start justify-between gap-3">
              <p id={errorId} role="alert" className="flex min-h-[1.25rem] items-start gap-1.5 text-sm" style={{ color: 'var(--danger)' }}>
                {showError && !result.ok && (
                  <>
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {t(`profile.err.${result.error}` as MessageKey)}
                  </>
                )}
              </p>
              <span className="shrink-0 text-xs tabular-nums" style={{ color: graphemeCount(cleaned) > NAME_MAX ? 'var(--danger)' : 'var(--subtle)' }}>
                {t('profile.count', { n: graphemeCount(cleaned), max: NAME_MAX })}
              </span>
            </div>
          </div>

          <AvatarPicker avatar={avatar} bg={bg} onAvatar={setAvatar} onBg={setBg} />

          <div className="inner flex flex-wrap items-center gap-4 p-3" aria-live="polite">
            <Avatar id={avatar} bg={bg} size={96} />
            <div className="min-w-0 flex-1">
              <div className="label">{t('profile.preview')}</div>
              <div className="flex items-center gap-2">
                <Avatar id={avatar} bg={bg} size={32} />
                <span className="truncate font-semibold">{previewName}</span>
              </div>
              <div className="truncate text-xs" style={{ color: 'var(--subtle)' }}>
                {result.ok ? shortAddress(address) : t('profile.previewHint')}
              </div>
              <div className="text-xs" style={{ color: 'var(--subtle)' }}>
                {t('profile.previewSizes')}
              </div>
            </div>
          </div>

          <p className="flex items-start gap-2 text-pretty text-sm" style={{ color: 'var(--ink-2)' }}>
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('profile.reminder')}
          </p>
          <p className="px-1 text-xs" style={{ color: 'var(--subtle)' }}>
            {t('profile.localOnly')}
          </p>

          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary !w-auto px-6" disabled={!result.ok || unchanged} onClick={doSave}>
              {t('profile.save')}
            </button>
            {profile && (
              <button type="button" className="btn-ghost inline-flex items-center gap-2" onClick={doDelete} onBlur={() => setConfirmDelete(false)}>
                <Trash2 className="size-4" aria-hidden /> {confirmDelete ? t('profile.deleteConfirm') : t('profile.delete')}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

/** "Hồ sơ" in Settings. Profiles belong to a wallet address, so a wallet must be connected. */
export function ProfileSettings() {
  const { t } = useI18n()
  const { address } = useAccount()
  if (!address) {
    return (
      <section className="space-y-2" aria-label={t('profile.title')}>
        <div className="label">{t('profile.title')}</div>
        <p className="inner flex items-center gap-2 p-3 text-sm" style={{ color: 'var(--muted)' }}>
          <UserRound className="size-4 shrink-0" aria-hidden /> {t('profile.connect')}
        </p>
      </section>
    )
  }
  return <ProfileEditor key={address.toLowerCase()} address={address} />
}
