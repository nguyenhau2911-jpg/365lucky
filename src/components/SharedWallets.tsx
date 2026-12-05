import { useState, type ReactNode } from 'react'
import { ChevronRight, Plus, Users } from 'lucide-react'
import { SharedVaultCreate } from '@/components/SharedVaultCreate'
import { SharedVaultDetail } from '@/components/SharedVaultDetail'
import { useMoney } from '@/hooks/useMoney'
import { SHARED_ADDRESS, useSharedEvents } from '@/hooks/useSharedEvents'
import { useSharedVault, useSharedWallets } from '@/hooks/useSharedWallets'
import { useTxToasts } from '@/hooks/useTxToasts'
import { useI18n } from '@/i18n'
import { MASKED, useHideBalance } from '@/lib/prefs'

/** One row of the list. Wallets with no money and none of your own in them are shown smaller. */
function VaultRow({ id, onOpen }: { id: bigint; onOpen: () => void }) {
  const { t } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()
  const { vault, myContribution, isLoading } = useSharedVault(id)

  if (isLoading || !vault) {
    return <li className="inner h-16 animate-pulse" aria-hidden />
  }
  const quiet = vault.balance === 0n && myContribution === 0n
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={`inner flex w-full items-center justify-between gap-3 text-left ${quiet ? 'min-h-[52px] px-3 py-2 opacity-80' : 'min-h-[72px] p-3'}`}
      >
        <span className="min-w-0">
          <span className="block truncate font-semibold">{vault.name}</span>
          <span className="block truncate text-xs" style={{ color: 'var(--muted)' }}>
            {t('sv.card.members', { n: vault.members.length, k: vault.threshold })} · {t('sv.card.goal', { name: vault.goalName })}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-right text-sm font-bold tabular-nums">{quiet ? <span style={{ color: 'var(--subtle)' }}>{t('sv.card.quiet')}</span> : hidden ? MASKED : money.usdc(vault.balance)}</span>
          <ChevronRight className="size-4" style={{ color: 'var(--subtle)' }} aria-hidden />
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

  if (shown === 'new') {
    return <SharedVaultCreate wallets={wallets} onBack={() => setView('list')} onCreated={() => setCountBefore(wallets.vaultIds.length)} />
  }
  if (typeof shown === 'bigint') {
    return <SharedVaultDetail vaultId={shown} wallets={wallets} events={events} onBack={() => (setCountBefore(null), setView('list'))} />
  }

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="display flex items-center gap-2 text-lg font-bold">
            <Users className="size-5" style={{ color: 'var(--accent)' }} aria-hidden /> {t('sv.title')}
          </h2>
          <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
            {t('sv.intro')}
          </p>
        </div>
        <button type="button" className="btn-primary !w-auto inline-flex items-center gap-1 px-5" onClick={() => setView('new')}>
          <Plus className="size-4" aria-hidden /> {t('sv.create')}
        </button>
      </div>

      <div className="mt-5">
        {wallets.isLoading ? (
          <ul className="space-y-2" aria-busy="true">
            <li className="inner h-16 animate-pulse" />
            <li className="inner h-16 animate-pulse" />
          </ul>
        ) : wallets.vaultIds.length === 0 ? (
          <p className="inner p-4 text-sm" style={{ color: 'var(--muted)' }}>
            {t('sv.empty')}
          </p>
        ) : (
          <>
            <h3 className="label mb-2">{t('sv.mine')}</h3>
            <ul className="space-y-2" role="list">
              {wallets.vaultIds.map((id) => (
                <VaultRow key={id.toString()} id={id} onOpen={() => setView(id)} />
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  )
}
