import { ArrowLeft, CheckCircle2, Info, Target, Users } from 'lucide-react'
import { BalanceToggle } from '@/components/BalanceToggle'
import { FriendlyTime } from '@/components/FriendlyTime'
import { SharedDeposit } from '@/components/SharedDeposit'
import { SharedHistory } from '@/components/SharedHistory'
import { SharedProposals } from '@/components/SharedProposals'
import { ShortHex } from '@/components/ShortHex'
import { useMoney } from '@/hooks/useMoney'
import type { useSharedEvents } from '@/hooks/useSharedEvents'
import { useSharedVault, type SharedWallets } from '@/hooks/useSharedWallets'
import { useI18n } from '@/i18n'
import { MASKED, useHideBalance } from '@/lib/prefs'
import { goalPct } from '@/lib/sharedVault'

interface Props {
  vaultId: bigint
  wallets: SharedWallets
  events: ReturnType<typeof useSharedEvents>
  onBack: () => void
}

/** One shared wallet: balance and goal, members and contributions, deposit, proposals and history. */
export function SharedVaultDetail({ vaultId, wallets, events, onBack }: Props) {
  const { t } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()
  const { vault, isMember, proposals, isLoading, myContribution } = useSharedVault(vaultId)

  const back = (
    <button type="button" onClick={onBack} className="inline-flex min-h-[44px] items-center gap-1 pr-2 text-sm font-semibold" style={{ color: 'var(--link)' }}>
      <ArrowLeft className="size-4" aria-hidden /> {t('sv.back')}
    </button>
  )

  if (isLoading || !vault) {
    return (
      <section className="card space-y-3 p-5" aria-busy="true">
        {back}
        <div className="h-8 w-2/3 animate-pulse rounded-lg" style={{ background: 'var(--surface-muted)' }} />
        <div className="h-24 animate-pulse rounded-xl" style={{ background: 'var(--surface-muted)' }} />
        <p className="sr-only">{t('sv.loading')}</p>
      </section>
    )
  }

  const pct = goalPct(vault.balance, vault.goalAmount)
  const reached = vault.balance >= vault.goalAmount
  const me = wallets.address?.toLowerCase()

  return (
    <div className="space-y-5">
      <section className="card p-5 sm:p-6">
        {back}
        <h2 className="display mt-1 flex items-center gap-2 text-xl font-bold">
          <Users className="size-5 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden /> <span className="min-w-0 break-words">{vault.name}</span>
        </h2>

        <div className="mt-4 flex items-center justify-between gap-2">
          <span className="label">{t('sv.d.balance')}</span>
          <BalanceToggle />
        </div>
        <p className="display mt-1 text-4xl font-bold tabular-nums">{hidden ? MASKED : money.both(vault.balance)}</p>

        <div className="mt-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Target className="size-4" style={{ color: 'var(--accent)' }} aria-hidden /> {t('sv.d.goal', { name: vault.goalName })}
          </p>
          <div
            className="mt-2 h-3 overflow-hidden rounded-full"
            style={{ background: 'var(--surface-muted)' }}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-label={t('sv.d.goal', { name: vault.goalName })}
          >
            <div className="h-full rounded-full" style={{ width: `${pct}%`, background: reached ? 'var(--paid)' : 'var(--accent)' }} />
          </div>
          <p className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
            <span>
              {hidden ? MASKED : money.usdc(vault.balance)} / {money.both(vault.goalAmount)}
            </span>
            <span className="inline-flex items-center gap-1 font-bold" style={{ color: reached ? 'var(--paid)' : 'var(--ink-2)' }}>
              {reached && <CheckCircle2 className="size-3.5" aria-hidden />}
              {reached ? t('sv.d.reached') : `${pct}%`}
            </span>
          </p>
        </div>
        <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>
          {t('sv.d.threshold', { k: vault.threshold, n: vault.members.length })}
        </p>
        {!isMember && (
          <p role="note" className="mt-3 flex items-start gap-2 text-sm" style={{ color: 'var(--pending)' }}>
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('sv.d.notMember')}
          </p>
        )}
      </section>

      <section className="card p-5 sm:p-6" aria-label={t('sv.d.members')}>
        <h3 className="label">{t('sv.d.members')}</h3>
        <ul className="mt-3 space-y-2" role="list">
          {vault.members.map((m, i) => (
            <li key={m} className="inner flex flex-wrap items-center justify-between gap-2 p-3">
              <span className="flex min-w-0 flex-wrap items-center gap-2">
                <ShortHex value={m} kind="address" />
                {m.toLowerCase() === me && (
                  <span className="rounded-full px-2 py-0.5 text-xs font-bold" style={{ background: 'var(--today)', color: 'var(--on-status)' }}>
                    {t('sv.d.you')}
                  </span>
                )}
              </span>
              <span className="text-sm font-semibold tabular-nums">
                <span className="mr-1 text-xs font-normal" style={{ color: 'var(--muted)' }}>
                  {t('sv.d.contributed')}
                </span>
                {hidden ? MASKED : money.both(vault.contributions[i])}
              </span>
            </li>
          ))}
        </ul>
        {isMember && (
          <p className="mt-2 text-xs tabular-nums" style={{ color: 'var(--subtle)' }}>
            {t('sv.d.you')}: {hidden ? MASKED : money.both(myContribution)}
          </p>
        )}
      </section>

      {isMember && <SharedDeposit vaultId={vaultId} wallets={wallets} />}
      <SharedProposals vaultId={vaultId} vault={vault} proposals={proposals} isMember={isMember} wallets={wallets} />
      <SharedHistory vaultId={vaultId} events={events.events} scanning={events.scanning} error={events.error} progress={events.progress} onRetry={() => void events.refresh()} />

      <section className="card space-y-2 p-5 text-sm sm:p-6" aria-label={t('sv.d.owner')}>
        <p className="flex items-start gap-2" style={{ color: 'var(--muted)' }}>
          <Info className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--pending)' }} aria-hidden /> {t('sv.d.upgradeWarn')}
        </p>
        {wallets.owner && (
          <p className="flex flex-wrap items-center gap-2" style={{ color: 'var(--subtle)' }}>
            {t('sv.d.owner')}: <ShortHex value={wallets.owner} kind="address" />
          </p>
        )}
        {wallets.pendingUpgrade && (
          <p role="alert" style={{ color: 'var(--danger)' }}>
            {t('sv.d.pendingUpgrade', { when: '' })} <FriendlyTime at={wallets.pendingUpgrade.readyAt * 1000} />
          </p>
        )}
      </section>
    </div>
  )
}
