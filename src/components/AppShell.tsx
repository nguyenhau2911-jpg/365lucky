import { ConnectKitButton } from 'connectkit'
import { AnimatePresence, motion } from 'framer-motion'
import { Loader2, Menu } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useAccount } from 'wagmi'
import { BalanceChip } from '@/components/BalanceChip'
import { Logo } from '@/components/Logo'
import { NotificationBell } from '@/components/NotificationBell'
import { ProfileChip } from '@/components/ProfileChip'
import { SideNav, type Page } from '@/components/SideNav'
import { useI18n } from '@/i18n'
import { useSidebarCollapsed } from '@/lib/prefs'
import type { MessageKey } from '@/i18n/en'

const TITLES: Record<Page, { group: MessageKey | null; title: MessageKey }> = {
  savings: { group: 'nav.group.wallets', title: 'nav.savings365' },
  free: { group: 'nav.group.wallets', title: 'free.title' },
  send: { group: 'nav.group.wallets', title: 'send.title' },
  shared: { group: 'nav.group.wallets', title: 'nav.shared' },
  group: { group: 'nav.group.wallets', title: 'nav.group' },
  rank: { group: 'nav.group.community', title: 'nav.rank' },
  settings: { group: null, title: 'nav.settings' },
}

interface Props {
  page: Page
  onNavigate: (page: Page) => void
  balance: bigint | undefined
  /** Narrow screen: one column, with the menu behind a button instead of a side column. */
  phone: boolean
  /** True while fresh data is loading; the old data stays on screen meanwhile. */
  updating: boolean
  children: ReactNode
}

/**
 * The frame around every page. Screens 1024px and wider get a fixed left navigation (it can fold to icons). Narrower
 * screens get a single column with a menu button that opens the same navigation as a drawer. Nothing is hidden on narrow screens: the main card,
 * balance, progress and history all stay on the page.
 */
export function AppShell({ page, onNavigate, balance, phone, updating, children }: Props) {
  const { t } = useI18n()
  const { group, title } = TITLES[page]
  const [menuOpen, setMenuOpen] = useState(false)
  const { address } = useAccount()
  const sidebar = useSidebarCollapsed()
  // The home page already shows your picture and name in its first card, so the header only repeats them on the other pages.
  const profileChip = (pictureOnly: boolean) => (address && page !== 'savings' ? <ProfileChip address={address} size={32} pictureOnly={pictureOnly} onClick={() => onNavigate('settings')} /> : null)

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [menuOpen])

  const heading = (
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        {group && (
          <div className="text-xs font-medium" style={{ color: 'var(--subtle)' }}>
            {t(group)}
          </div>
        )}
        <h1 className="display text-balance text-2xl font-bold leading-tight sm:text-3xl">{t(title)}</h1>
      </div>
      {updating && (
        <span className="inline-flex shrink-0 items-center gap-1.5 pb-1 text-xs" style={{ color: 'var(--muted)' }} role="status">
          <Loader2 className="size-3.5 animate-spin" aria-hidden /> {t('common.updating')}
        </span>
      )}
    </div>
  )

  if (phone) {
    return (
      <div className="min-h-dvh w-full">
        <main className="mx-auto w-full max-w-2xl space-y-4 px-4 pb-52 pt-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                className="btn-ghost !size-11 !min-h-0 !p-0 shrink-0"
                onClick={() => setMenuOpen(true)}
                aria-label={t('nav.menu')}
                aria-expanded={menuOpen}
                aria-controls="app-drawer"
              >
                <Menu className="size-5" aria-hidden />
              </button>
              <Logo size={32} />
              <span className="display truncate text-lg font-bold">365 Lucky</span>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {profileChip(true)}
              <NotificationBell />
              <ConnectKitButton />
            </div>
          </div>
          {heading}
          <BalanceChip balance={balance} className="flex w-full justify-between" />
          {children}
        </main>

        <AnimatePresence>
          {menuOpen && (
            <>
              <motion.div
                key="backdrop"
                className="fixed inset-0 z-[55]"
                style={{ background: 'rgba(5, 8, 18, 0.65)' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMenuOpen(false)}
                aria-hidden
              />
              <motion.div
                key="drawer"
                id="app-drawer"
                className="fixed inset-y-0 left-0 z-[56] w-[min(300px,85vw)] overflow-y-auto"
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'tween', duration: 0.2 }}
              >
                <SideNav
                  variant="drawer"
                  page={page}
                  onNavigate={(next) => {
                    onNavigate(next)
                    setMenuOpen(false)
                  }}
                  onClose={() => setMenuOpen(false)}
                />
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    )
  }

  return (
    <div className="flex min-h-dvh w-full">
      <SideNav page={page} onNavigate={onNavigate} collapsed={sidebar.collapsed} onToggleCollapsed={sidebar.toggle} />
      <main className="min-w-0 flex-1 px-4 pb-32 pt-7 sm:px-6 lg:px-8">
        {/* The content never gets wider than 1480px and sits in the middle of the space beside the sidebar. */}
        <div className="page-container mx-auto w-full max-w-[1480px] space-y-6">
          <header className="flex flex-wrap items-end justify-between gap-4">
            {heading}
            <div className="flex items-center gap-3">
              <BalanceChip balance={balance} className="flex" />
              {profileChip(false)}
              <ConnectKitButton />
              <NotificationBell />
            </div>
          </header>
          {children}
        </div>
      </main>
    </div>
  )
}
