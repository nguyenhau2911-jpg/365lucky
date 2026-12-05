import type { LucideIcon } from 'lucide-react'
import { Coins, Dices, ExternalLink, PiggyBank, Send, Settings, Trophy, Users, X } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'

export type Page = 'savings' | 'free' | 'shared' | 'group' | 'send' | 'rank' | 'settings'

interface Item {
  page: Page
  icon: LucideIcon
  label: MessageKey
}

const GROUPS: { title: MessageKey; items: Item[] }[] = [
  {
    title: 'nav.group.wallets',
    items: [
      { page: 'savings', icon: Coins, label: 'nav.savings365' },
      { page: 'free', icon: PiggyBank, label: 'nav.free' },
      { page: 'shared', icon: Users, label: 'nav.shared' },
      { page: 'group', icon: Dices, label: 'nav.group' },
      { page: 'send', icon: Send, label: 'nav.send' },
    ],
  },
  {
    title: 'nav.group.community',
    items: [{ page: 'rank', icon: Trophy, label: 'nav.rank' }],
  },
]

import { FAUCET_URL } from '@/lib/links'

interface Props {
  page: Page
  onNavigate: (page: Page) => void
  /** "drawer" is the same menu opened from the menu button on narrow screens. */
  variant?: 'sidebar' | 'drawer'
  onClose?: () => void
}

function NavButton({ icon: Icon, label, active, onClick }: { icon: LucideIcon; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm transition-colors hover:bg-[var(--surface-muted)]"
      style={{
        background: active ? 'var(--surface-muted)' : 'transparent',
        color: active ? 'var(--ink)' : 'var(--ink-2)',
        fontWeight: active ? 700 : 500,
      }}
    >
      <Icon className="size-[18px] shrink-0" style={{ color: active ? 'var(--ink)' : 'var(--subtle)' }} />
      <span className="truncate">{label}</span>
    </button>
  )
}

/** Desktop left navigation: logo, grouped pages, network status, faucet and settings. */
export function SideNav({ page, onNavigate, variant = 'sidebar', onClose }: Props) {
  const { t } = useI18n()

  return (
    <nav
      aria-label={t('nav.menu')}
      className={
        variant === 'drawer'
          ? 'flex h-full min-h-dvh w-full flex-col border-r px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-5'
          : 'sticky top-8 flex h-[calc(100dvh-2rem)] w-[248px] shrink-0 flex-col border-r px-3 pb-3 pt-5'
      }
      style={{ background: 'var(--surface-strong)', borderColor: 'var(--border)' }}
    >
      <div className="flex items-center gap-3 px-2 pb-5">
        <Logo size={40} />
        <div className="leading-tight">
          <div className="display text-lg font-bold">365 Lucky</div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.1em]" style={{ color: 'var(--subtle)' }}>
            {t('header.tagline')}
          </div>
        </div>
        {variant === 'drawer' && onClose && (
          <button type="button" className="ml-auto inline-flex size-11 items-center justify-center rounded-xl" style={{ color: 'var(--muted)' }} onClick={onClose} aria-label={t('nav.closeMenu')}>
            <X className="size-5" aria-hidden />
          </button>
        )}
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto">
        {GROUPS.map((group) => (
          <div key={group.title}>
            <div className="label px-3 pb-1.5">{t(group.title)}</div>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavButton key={item.page} icon={item.icon} label={t(item.label)} active={page === item.page} onClick={() => onNavigate(item.page)} />
              ))}
            </div>
          </div>
        ))}

        <div>
          <div className="label px-3 pb-1.5">{t('nav.group.testnet')}</div>
          <a
            href={FAUCET_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors hover:bg-[var(--surface-muted)]"
            style={{ color: 'var(--ink-2)' }}
          >
            <ExternalLink className="size-[18px] shrink-0" style={{ color: 'var(--subtle)' }} />
            <span className="truncate">{t('nav.faucet')}</span>
          </a>
        </div>
      </div>

      <div className="space-y-1 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
        <NavButton icon={Settings} label={t('nav.settings')} active={page === 'settings'} onClick={() => onNavigate('settings')} />
      </div>
    </nav>
  )
}
