import { Flag, Plus, ShieldCheck, Users, Wallet } from 'lucide-react'
import { useReadContracts } from 'wagmi'
import { sharedSavingsAbi } from '@/abi/sharedSavings'
import { BalanceToggle } from '@/components/BalanceToggle'
import { useMoney } from '@/hooks/useMoney'
import { SHARED_ADDRESS } from '@/hooks/useSharedEvents'
import type { VaultData } from '@/hooks/useSharedWallets'
import { useI18n } from '@/i18n'
import { MASKED, useHideBalance } from '@/lib/prefs'
import { CHAIN_ID } from '@/lib/savings'

/** The wallet list reads at most this many wallets (the page size used by useSharedWallets). */
const PAGE = 50

/**
 * What all your shared wallets hold together, read from the same contract call the wallet cards use (getVault). Display only.
 * `known` stays false until every wallet has been read, so a total that is still loading never looks like a real zero.
 */
function useVaultTotals(ids: readonly bigint[]) {
  const q = useReadContracts({
    contracts: ids.map((id) => ({ address: SHARED_ADDRESS, abi: sharedSavingsAbi, chainId: CHAIN_ID, functionName: 'getVault', args: [id] }) as const),
    query: { enabled: ids.length > 0 && SHARED_ADDRESS !== ('' as string), refetchInterval: 6000 },
  })
  if (ids.length === 0) return { known: true, total: 0n, people: 0, reached: 0 }
  const rows = q.data
  if (!rows || rows.length !== ids.length || rows.some((r) => r.status !== 'success')) return { known: false, total: 0n, people: 0, reached: 0 }
  const vaults = rows.map((r) => r.result as unknown as VaultData)
  const everyone = new Set<string>()
  let total = 0n
  let reached = 0
  for (const v of vaults) {
    total += v.balance
    if (v.balance >= v.goalAmount) reached += 1
    for (const m of v.members) everyone.add(m.toLowerCase())
  }
  return { known: true, total, people: everyone.size, reached }
}

interface Props {
  ids: readonly bigint[]
  /** True while the list of wallet ids is still being read. */
  loading: boolean
  onCreate: () => void
}

/** The first card of the page: how much your shared wallets hold, how many wallets and people, and the button to create one. */
export function SharedOverview({ ids, loading, onCreate }: Props) {
  const { t } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()
  const totals = useVaultTotals(ids)
  const ready = !loading && totals.known

  const stat = (Icon: typeof Wallet, label: string, value: string) => (
    <div className="stat">
      <span className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--muted)' }}>
        <Icon className="size-3.5 shrink-0" aria-hidden />
        <span className="min-w-0 break-words">{label}</span>
      </span>
      <span className="display text-xl font-bold tabular-nums">{ready ? value : '...'}</span>
    </div>
  )

  return (
    <section className="card-hero flex flex-col p-5 sm:p-6" aria-label={t('sw.ov.title')} aria-busy={!ready}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="label flex min-w-0 items-center gap-2">
          <Users className="size-4 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden />
          <span className="truncate">{t('sw.ov.title')}</span>
        </h2>
        <BalanceToggle />
      </div>

      <div className="py-6">
        <p className="text-sm font-semibold" style={{ color: 'var(--ink-2)' }}>
          {t('sw.ov.total')}
        </p>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          {ready ? (
            <span className="display min-w-0 break-all text-4xl font-bold leading-none tabular-nums sm:text-5xl 2xl:text-6xl">{hidden ? MASKED : money.num(totals.total)}</span>
          ) : (
            <span className="inline-block h-10 w-40 rounded-xl motion-safe:animate-pulse sm:h-12" style={{ background: 'var(--surface-muted)' }} role="status" aria-label={t('common.updating')} />
          )}
          <span className="text-base font-semibold" style={{ color: 'var(--accent)' }}>
            USDC
          </span>
        </div>
        {money.showVnd && (
          <p className="mt-1.5 text-base font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
            ≈ {hidden ? MASKED : ready ? (money.vndOf(totals.total) ?? '...') : '...'}
          </p>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {stat(Wallet, t('sw.ov.wallets'), String(ids.length))}
        {stat(Users, t('sw.ov.people'), String(totals.people))}
        {stat(Flag, t('sw.ov.reached'), String(totals.reached))}
      </div>

      <button type="button" className="btn-primary mt-5" onClick={onCreate}>
        <Plus className="size-4 shrink-0" aria-hidden />
        <span className="truncate">{t('sv.create')}</span>
      </button>

      {ids.length >= PAGE && (
        <p className="mt-3 text-xs" style={{ color: 'var(--muted)' }}>
          {t('sw.ov.cap', { n: PAGE })}
        </p>
      )}
    </section>
  )
}

/** A short explanation of the rules, as the contract enforces them. */
export function SharedHowItWorks() {
  const { t } = useI18n()
  const items = [t('sw.how.1'), t('sw.how.2'), t('sw.how.3')]
  return (
    <section className="card p-5 sm:p-6" aria-label={t('sw.how.title')}>
      <h2 className="label flex items-center gap-2">
        <ShieldCheck className="size-4 shrink-0" style={{ color: 'var(--paid)' }} aria-hidden /> {t('sw.how.title')}
      </h2>
      <p className="mt-3 max-w-prose text-pretty text-sm" style={{ color: 'var(--muted)' }}>
        {t('sv.intro')}
      </p>
      <ol className="mt-4 space-y-3" role="list">
        {items.map((text, i) => (
          <li key={text} className="flex items-start gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums" style={{ background: 'var(--surface-muted)', color: 'var(--ink)', border: '1px solid var(--border)' }}>
              {i + 1}
            </span>
            <span className="min-w-0 text-pretty text-sm leading-relaxed" style={{ color: 'var(--ink-2)' }}>
              {text}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}
