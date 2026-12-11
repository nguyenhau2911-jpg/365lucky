import { ArrowLeft, CheckCircle2, Eye, Info, Target, UserCheck, Users } from 'lucide-react'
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
  const { vault, isMember, proposals, isLoading } = useSharedVault(vaultId)

  const back = (
    <button type="button" onClick={onBack} className="-ml-1 inline-flex min-h-[44px] items-center gap-1 pr-2 text-sm font-semibold" style={{ color: 'var(--link)' }}>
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
  // Each member's share of everything deposited so far (display only).
  const totalIn = vault.contributions.reduce((sum, c) => sum + c, 0n)
  const shareOf = (c: bigint) => (totalIn > 0n ? Number((c * 1000n) / totalIn) / 10 : 0)
  // Percentages follow the language: 31,3 in Vietnamese, 31.3 in English.
  const pctText = (n: number) => n.toLocaleString(money.numberLocale, { maximumFractionDigits: 1 })

  return (
    <div className="sw-grid">
      <div className="sw-col sw-left">
        <section className="card-hero sw-o1 p-5 sm:p-6" aria-label={vault.name}>
          {back}
          <div className="mt-1 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
            <h2 className="display flex min-w-0 items-center gap-2 text-xl font-bold">
              <Users className="size-5 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden /> <span className="min-w-0 break-words">{vault.name}</span>
            </h2>
            <span className="flex flex-wrap items-center gap-2">
              <span className="chip tabular-nums">{t('sw.card.id', { id: vaultId.toString() })}</span>
              {isMember ? (
                <span className="chip chip-mint">
                  <UserCheck className="size-3.5" aria-hidden /> {t('sw.d.member')}
                </span>
              ) : (
                <span className="chip">
                  <Eye className="size-3.5" aria-hidden /> {t('sw.d.viewOnly')}
                </span>
              )}
            </span>
          </div>

          <div className="mt-5 flex items-center justify-between gap-2">
            <span className="label">{t('sv.d.balance')}</span>
            <BalanceToggle />
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="display min-w-0 break-all text-4xl font-bold leading-none tabular-nums sm:text-5xl 2xl:text-6xl">{hidden ? MASKED : money.num(vault.balance)}</span>
            <span className="text-base font-semibold" style={{ color: 'var(--accent)' }}>
              USDC
            </span>
          </div>
          {money.showVnd && (
            <p className="mt-1.5 text-base font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
              ≈ {hidden ? MASKED : (money.vndOf(vault.balance) ?? '...')}
            </p>
          )}

          <div className="mt-6">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Target className="size-4 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden /> <span className="min-w-0 break-words">{t('sv.d.goal', { name: vault.goalName })}</span>
            </p>
            <div
              className="sw-track mt-2 !h-3"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
              aria-label={t('sv.d.goal', { name: vault.goalName })}
            >
              <div className="sw-fill" data-done={reached ? '1' : '0'} style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
              <span>
                {hidden ? MASKED : money.usdc(vault.balance)} / {money.both(vault.goalAmount)}
              </span>
              <span className="inline-flex items-center gap-1 font-bold" style={{ color: reached ? 'var(--paid)' : 'var(--ink-2)' }}>
                {reached && <CheckCircle2 className="size-3.5" aria-hidden />}
                {reached ? t('sv.d.reached') : `${pctText(pct)}%`}
              </span>
            </p>
            {!reached && !hidden && (
              <p className="mt-1 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                {t('sw.d.remaining', { amount: money.usdc(vault.goalAmount - vault.balance) })}
              </p>
            )}
          </div>

          <p className="mt-4 max-w-prose text-pretty text-sm" style={{ color: 'var(--muted)' }}>
            {t('sv.d.threshold', { k: vault.threshold, n: vault.members.length })}
          </p>
          {!isMember && (
            <p role="note" className="mt-3 flex items-start gap-2 text-sm" style={{ color: 'var(--pending)' }}>
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('sv.d.notMember')}
            </p>
          )}
        </section>

        <div className="sw-o4">
          <SharedProposals vaultId={vaultId} vault={vault} proposals={proposals} isMember={isMember} wallets={wallets} />
        </div>
      </div>

      <div className="sw-col sw-right">
        {isMember && (
          <div className="sw-o2">
            <SharedDeposit vaultId={vaultId} wallets={wallets} />
          </div>
        )}
        <section className="card sw-o3 p-5 sm:p-6" aria-label={t('sv.d.members')}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="label">{t('sv.d.members')}</h3>
            <span className="chip tabular-nums">{t('sw.m.count', { n: vault.members.length })}</span>
          </div>
          <ul className="mt-3 space-y-2" role="list">
            {vault.members.map((m, i) => {
              const c = vault.contributions[i]
              const share = shareOf(c)
              return (
                <li key={m} className="inner p-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums" style={{ background: 'var(--surface-muted)', color: 'var(--ink)' }}>
                        {i + 1}
                      </span>
                      <ShortHex value={m} kind="address" />
                      {m.toLowerCase() === me && (
                        <span className="rounded-full px-2 py-0.5 text-xs font-bold" style={{ background: 'var(--today)', color: 'var(--on-status)' }}>
                          {t('sv.d.you')}
                        </span>
                      )}
                    </span>
                    <span className="text-sm font-semibold tabular-nums">
                      <span className="sr-only">{t('sv.d.contributed')}: </span>
                      {hidden ? MASKED : money.both(c)}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                    <span className="sw-track !h-1.5 flex-1" aria-hidden>
                      <span className="sw-fill block" style={{ width: `${share}%` }} />
                    </span>
                    <span className="shrink-0">{t('sw.m.share', { pct: hidden ? MASKED : pctText(share) })}</span>
                  </div>
                </li>
              )
            })}
          </ul>
          {isMember && (
            <p className="mt-3 flex items-start gap-2 text-pretty text-xs" style={{ color: 'var(--muted)' }}>
              <UserCheck className="mt-0.5 size-3.5 shrink-0" style={{ color: 'var(--paid)' }} aria-hidden /> {t('sw.m.perms')}
            </p>
          )}
        </section>
      </div>

      <div className="sw-o5 sw-row2">
        <SharedHistory vaultId={vaultId} events={events.events} scanning={events.scanning} error={events.error} progress={events.progress} onRetry={() => void events.refresh()} />
      </div>

      <section className="card sw-o6 sw-row3 space-y-2 p-5 text-sm sm:p-6" aria-label={t('sv.d.owner')}>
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
