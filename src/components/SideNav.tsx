import type { LucideIcon } from 'lucide-react'
import { Coins, Dices, ExternalLink, PanelLeftClose, PanelLeftOpen, PiggyBank, Send, Settings, Trophy, Users, X } from 'lucide-react'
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
  /** Desktop only: fold the sidebar to a column of icons (72px wide). */
  collapsed?: boolean
  onToggleCollapsed?: () => void
}

function NavButton({ icon: Icon, label, active, onClick, compact = false }: { icon: LucideIcon; label: string; active: boolean; onClick: () => void; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      aria-label={compact ? label : undefined}
      title={compact ? label : undefined}
      className={`flex min-h-[44px] w-full items-center rounded-xl text-left text-sm transition-colors hover:bg-[var(--surface-muted)] ${compact ? 'justify-center px-0' : 'gap-3 px-3'}`}
      style={{
        background: active ? 'var(--surface-muted)' : 'transparent',
        color: active ? 'var(--ink)' : 'var(--ink-2)',
        fontWeight: active ? 700 : 500,
      }}
    >
      <Icon className="size-[18px] shrink-0" style={{ color: active ? 'var(--ink)' : 'var(--subtle)' }} aria-hidden />
      {!compact && <span className="truncate">{label}</span>}
    </button>
  )
}

/** Desktop left navigation: logo, grouped pages, network status, faucet and settings. It can fold to icons only. */
export function SideNav({ page, onNavigate, variant = 'sidebar', onClose, collapsed = false, onToggleCollapsed }: Props) {
  const { t } = useI18n()
  const compact = variant === 'sidebar' && collapsed
  const toggleLabel = collapsed ? t('nav.expand') : t('nav.collapse')

  return (
    <nav
      aria-label={t('nav.menu')}
      className={
        variant === 'drawer'
          ? 'flex h-full min-h-dvh w-full flex-col border-r px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-5'
          : `side-nav sticky top-8 z-30 flex h-[calc(100dvh-2rem)] shrink-0 flex-col border-r transition-[width] duration-200 ${compact ? 'w-[72px] px-2' : 'w-[248px] px-3'}`
      }
      style={{ background: 'var(--surface-strong)', borderColor: 'var(--border)' }}
    >
      <div className={`side-head flex items-center ${compact ? 'justify-center' : 'gap-3 px-2'}`}>
        <Logo size={40} />
        {!compact && (
          <div className="min-w-0 leading-tight">
            <div className="display text-lg font-bold">365 Lucky</div>
            <div className="truncate text-xs font-semibold" style={{ color: 'var(--subtle)' }}>
              {t('header.tagline')}
            </div>
          </div>
        )}
        {variant === 'drawer' && onClose && (
          <button type="button" className="ml-auto inline-flex size-11 items-center justify-center rounded-xl" style={{ color: 'var(--muted)' }} onClick={onClose} aria-label={t('nav.closeMenu')}>
            <X className="size-5" aria-hidden />
          </button>
        )}
      </div>
      {/* The fold button sits on the sidebar's edge, level with the logo, so it takes no height from the list below. */}
      {variant === 'sidebar' && onToggleCollapsed && (
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-expanded={!collapsed}
          aria-label={toggleLabel}
          title={toggleLabel}
          className="side-handle absolute -right-[22px] flex size-11 items-center justify-center rounded-full"
        >
          <span className="flex size-7 items-center justify-center rounded-full border" style={{ background: 'var(--surface-strong)', borderColor: 'var(--border)', color: 'var(--muted)' }}>
            {collapsed ? <PanelLeftOpen className="size-4" aria-hidden /> : <PanelLeftClose className="size-4" aria-hidden />}
          </span>
        </button>
      )}

      <div className="side-groups flex-1 overflow-y-auto overflow-x-hidden">
        {GROUPS.map((group) => (
          <div key={group.title}>
            {compact ? <div className="mx-3 mb-2 border-t" style={{ borderColor: 'var(--border)' }} role="presentation" /> : <div className="label px-3 pb-1.5 !text-xs">{t(group.title)}</div>}
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavButton key={item.page} icon={item.icon} label={t(item.label)} active={page === item.page} onClick={() => onNavigate(item.page)} compact={compact} />
              ))}
            </div>
          </div>
        ))}

        <div>
          {compact ? <div className="mx-3 mb-2 border-t" style={{ borderColor: 'var(--border)' }} role="presentation" /> : <div className="label px-3 pb-1.5 !text-xs">{t('nav.group.testnet')}</div>}
          <a
            href={FAUCET_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={compact ? t('nav.faucet') : undefined}
            title={compact ? t('nav.faucet') : undefined}
            className={`flex min-h-[44px] w-full items-center rounded-xl text-sm font-medium transition-colors hover:bg-[var(--surface-muted)] ${compact ? 'justify-center' : 'gap-3 px-3'}`}
            style={{ color: 'var(--ink-2)' }}
          >
            <ExternalLink className="size-[18px] shrink-0" style={{ color: 'var(--subtle)' }} aria-hidden />
            {!compact && <span className="truncate">{t('nav.faucet')}</span>}
          </a>
        </div>
      </div>

      <div className="side-foot border-t" style={{ borderColor: 'var(--border)' }}>
        <NavButton icon={Settings} label={t('nav.settings')} active={page === 'settings'} onClick={() => onNavigate('settings')} compact={compact} />
      </div>
    </nav>
  )
}
