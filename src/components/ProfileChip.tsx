import { Avatar } from '@/components/Avatar'
import { useProfile } from '@/hooks/useProfile'
import { useI18n } from '@/i18n'
import { displayName } from '@/lib/profile'

interface Props {
  address: string
  /** Pixel size of the picture. */
  size?: number
  /** Hide the name and show the picture only (small screens). */
  pictureOnly?: boolean
  className?: string
  /** Makes the chip a button, for example to open the profile in Settings. */
  onClick?: () => void
}

/** Your picture and name, or the shortened wallet address when no name was set. */
export function ProfileChip({ address, size = 28, pictureOnly = false, className = '', onClick }: Props) {
  const { t } = useI18n()
  const { profile } = useProfile(address)
  const name = displayName(address, profile)
  const inner = (
    <>
      <Avatar id={profile?.avatar} bg={profile?.bg} size={size} />
      <span className={`min-w-0 truncate text-sm font-semibold ${pictureOnly ? 'sr-only' : 'max-w-[10rem]'}`}>{name}</span>
    </>
  )
  const base = `inline-flex min-w-0 items-center gap-2 ${className}`
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${base} min-h-[44px] rounded-xl px-1.5`} aria-label={t('profile.chip', { name })} title={name}>
        {inner}
      </button>
    )
  }
  return (
    <span className={base} title={name}>
      {inner}
    </span>
  )
}
