import { useState, type ReactNode } from 'react'
import { CheckCircle2, ChevronRight, CircleDashed, Target, TrendingUp, Users, ShieldCheck } from 'lucide-react'
import { SendStatus } from '@/components/SendStatus'
import { SharedHowItWorks, SharedOverview } from '@/components/SharedOverview'
import { SharedVaultCreate } from '@/components/SharedVaultCreate'
import { SharedVaultDetail } from '@/components/SharedVaultDetail'
import { useMoney } from '@/hooks/useMoney'
import { SHARED_ADDRESS, useSharedEvents } from '@/hooks/useSharedEvents'
import { useSharedVault, useSharedWallets } from '@/hooks/useSharedWallets'
import { useTxToasts } from '@/hooks/useTxToasts'
import { useI18n } from '@/i18n'
import { MASKED, useHideBalance } from '@/lib/prefs'
import { goalPct } from '@/lib/sharedVault'

/** One wallet as a card: name, status, balance, progress to the goal, members and the way in to the details. */
function VaultCard({ id, onOpen }: { id: bigint; onOpen: () => void }) {
  const { t } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()
  const { vault, myContribution, isLoading } = useSharedVault(id)

  if (isLoading || !vault) {
    return <li className="inner h-52 motion-safe:animate-pulse" aria-hidden />
  }
  const quiet = vault.balance === 0n && myContribution === 0n
  const reached = vault.balance >= vault.goalAmount
  const pct = goalPct(vault.balance, vault.goalAmount)
  const status = reached
    ? { cls: 'chip chip-mint', Icon: CheckCircle2, text: t('sv.d.reached') }
    : quiet
      ? { cls: 'chip', Icon: CircleDashed, text: t('sv.card.quiet') }
      : { cls: 'chip chip-gold', Icon: TrendingUp, text: t('sw.card.saving') }

  return (
    <li>
      <button type="button" onClick={onOpen} className="inner sw-card-btn flex h-full w-full flex-col gap-3 p-4 text-left" aria-label={`${vault.name}. ${t('sw.card.view')}`}>
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0">
            <span className="block truncate text-base font-bold">{vault.name}</span>
            <span className="block text-xs tabular-nums" style={{ color: 'var(--subtle)' }}>
              {t('sw.card.id', { id: id.toString() })}
            </span>
          </span>
          <span className={`${status.cls} shrink-0`}>
            <status.Icon className="size-3.5" aria-hidden />
            {status.text}
          </span>
        </span>

        <span className="block">
          <span className="flex flex-wrap items-baseline gap-x-1.5">
            <span className="display text-2xl font-bold leading-none tabular-nums">{hidden ? MASKED : money.num(vault.balance)}</span>
            <span className="text-sm font-semibold" style={{ color: 'var(--accent)' }}>
              USDC
            </span>
          </span>
          {money.showVnd && (
            <span className="mt-1 block text-sm font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
              ≈ {hidden ? MASKED : (money.vndOf(vault.balance) ?? '...')}
            </span>
          )}
        </span>

        <span className="block">
          <span className="sw-track block" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t('sv.card.goal', { name: vault.goalName })}>
            <span className="sw-fill block" data-done={reached ? '1' : '0'} style={{ width: `${pct}%` }} />
          </span>
          <span className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
            <span className="inline-flex min-w-0 items-center gap-1">
              <Target className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{vault.goalName}</span>
            </span>
            <span className="font-bold" style={{ color: reached ? 'var(--paid)' : 'var(--ink-2)' }}>
              {pct.toLocaleString(money.numberLocale, { maximumFractionDigits: 1 })}%
            </span>
          </span>
        </span>

        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" style={{ color: 'var(--muted)' }}>
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" aria-hidden /> {t('sw.card.people', { n: vault.members.length })}
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <ShieldCheck className="size-3.5" aria-hidden /> {t('sw.card.sig', { k: vault.threshold, n: vault.members.length })}
          </span>
        </span>

        <span className="mt-auto inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold" style={{ color: 'var(--link)' }}>
          {t('sw.card.view')} <ChevronRight className="size-4" aria-hidden />
        </span>
      </button>
    </li>
  )
}

/** The "Ví chung" page: your shared wallets, create a new one, open one to deposit, propose and approve. */
export function SharedWallets({ connected, connectPrompt }: { connected: boolean; connectPrompt: ReactNode }) {
  const { t } = useI18n()
  const wallets = useSharedWallets()
  const events = useSharedEvents()
  useTxToasts({ tx: wallets.tx, scope: 'tx:shared', onRetry: () => void wallets.retry() })

  const [view, setView] = useState<'list' | 'new' | bigint>('list')
  // How many wallets you had when you pressed create, to open the new one once it shows up.
  const [countBefore, setCountBefore] = useState<number | null>(null)
  const created = view === 'new' && countBefore !== null && wallets.vaultIds.length > countBefore
  const shown = created ? wallets.vaultIds[0] : view

  if (SHARED_ADDRESS === ('' as string)) {
    return (
      <section className="card p-5" role="alert" style={{ color: 'var(--danger)' }}>
        {t('sv.missing')}
      </section>
    )
  }
  if (!connected) return <>{connectPrompt}</>

  // Where the transaction stands (waiting for the wallet, processing, done, failed or cancelled), on every view of this page.
  const status = <SendStatus tx={wallets.tx} onRetry={() => void wallets.retry()} onClose={wallets.dismiss} />

  if (shown === 'new') {
    return (
      <div className="space-y-5">
        {status}
        <SharedVaultCreate wallets={wallets} onBack={() => setView('list')} onCreated={() => setCountBefore(wallets.vaultIds.length)} />
      </div>
    )
  }
  if (typeof shown === 'bigint') {
    return (
      <div className="space-y-5">
        {status}
        <SharedVaultDetail vaultId={shown} wallets={wallets} events={events} onBack={() => (setCountBefore(null), setView('list'))} />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {status}
      <div className={`sw-grid${wallets.isLoading || wallets.vaultIds.length > 0 ? ' sw-mine-first' : ''}`}>
        <div className="sw-col sw-left">
          <div className="sw-o1">
            <SharedOverview ids={wallets.vaultIds} loading={wallets.isLoading} onCreate={() => setView('new')} />
          </div>
        </div>
        <div className="sw-col sw-right">
          <div className="sw-o2">
            <SharedHowItWorks />
          </div>
        </div>

        <section className="card sw-mine sw-o3 sw-row2 p-5 sm:p-6" aria-label={t('sv.mine')}>
          <h2 className="label mb-4">{t('sv.mine')}</h2>
          {wallets.isLoading ? (
            <div className="sw-cards-shell">
              <ul className="sw-cards" aria-busy="true">
                <li className="inner h-52 motion-safe:animate-pulse" />
                <li className="inner h-52 motion-safe:animate-pulse" style={{ opacity: 0.7 }} />
                <li className="inner h-52 motion-safe:animate-pulse" style={{ opacity: 0.45 }} />
              </ul>
            </div>
          ) : wallets.vaultIds.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl px-4 py-10 text-center" style={{ background: 'var(--surface-strong)', border: '1px dashed var(--border-strong)' }}>
              <span className="flex size-12 items-center justify-center rounded-full" style={{ background: 'var(--surface-muted)', color: 'var(--ink)' }}>
                <Users className="size-6" aria-hidden />
              </span>
              <p className="max-w-sm text-pretty text-sm" style={{ color: 'var(--ink-2)' }}>
                {t('sv.empty')}
              </p>
            </div>
          ) : (
            <div className="sw-cards-shell">
              <ul className="sw-cards" role="list">
                {wallets.vaultIds.map((id) => (
                  <VaultCard key={id.toString()} id={id} onOpen={() => setView(id)} />
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
