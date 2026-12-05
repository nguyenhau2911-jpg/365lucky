import { UserRound } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { ShortHex } from '@/components/ShortHex'
import { useI18n } from '@/i18n'
import type { MemberView } from '@/lib/groupProfiles'

interface Props {
  view: MemberView
  /** Pixel size of the picture. */
  size?: number
  className?: string
}

/**
 * A group member with picture, name and the shortened wallet address.
 * When they share no name (the default) only the address shows, next to a plain person icon.
 */
export function MemberIdentity({ view, size = 36, className = '' }: Props) {
  const { t } = useI18n()
  const { identity, address } = view
  return (
    <span className={`inline-flex min-w-0 items-center gap-2.5 ${className}`}>
      {identity ? (
        <Avatar id={identity.avatar} bg={identity.bg} size={size} />
      ) : (
        <span className="flex shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size, background: 'var(--surface-muted)', color: 'var(--subtle)' }} aria-hidden>
          <UserRound style={{ width: size * 0.55, height: size * 0.55 }} />
        </span>
      )}
      <span className="min-w-0 leading-tight">
        {identity && <span className="block max-w-[14rem] truncate font-semibold">{identity.name}</span>}
        <span className={`flex flex-wrap items-center gap-x-1.5 ${identity ? 'text-xs' : 'text-sm font-semibold'}`} style={identity ? { color: 'var(--muted)' } : undefined}>
          <ShortHex value={address} kind="address" />
          {view.isMe && (
            <span className="rounded-full px-2 py-0.5 text-xs font-bold" style={{ background: 'var(--today)', color: 'var(--on-status)' }}>
              {t('gf.you')}
            </span>
          )}
          {view.isDemo && (
            <span className="rounded-full px-2 py-0.5 text-xs font-bold" style={{ background: 'var(--surface-muted)', color: 'var(--pending)', border: '1px solid var(--pending)' }}>
              {t('gi.demoBadge')}
            </span>
          )}
        </span>
      </span>
    </span>
  )
}
