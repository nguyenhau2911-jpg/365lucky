import { LogOut, Wallet } from 'lucide-react'
import { MASKED, useHideBalance } from '@/lib/prefs'
import { BalanceToggle } from '@/components/BalanceToggle'
import { useAccount, useDisconnect } from 'wagmi'
import { ShortHex } from '@/components/ShortHex'
import { useMoney } from '@/hooks/useMoney'
import { useI18n } from '@/i18n'
import { CHAIN_ID, SAVINGS_ADDRESS } from '@/lib/savings'
import { requireChain } from '@/onchain-facts'

interface Props {
  balance: bigint | undefined
  /** Called after you disconnect (used to close the settings sheet). */
  onDisconnected?: () => void
}

/** Wallet address, USDC balance (with VND), network, copy, explorer and disconnect, plus the contract link. */
export function WalletPanel({ balance, onDisconnected }: Props) {
  const { address } = useAccount()
  const { t } = useI18n()
  const m = useMoney()
  const { hidden } = useHideBalance()
  const { disconnect } = useDisconnect()

  return (
    <section className="card-hero order-1 p-5 sm:p-6" aria-label={t('settings.wallet')}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="label flex items-center gap-2">
          <Wallet className="size-3.5" aria-hidden /> {t('settings.wallet')}
        </h2>
        <span className="chip" style={{ color: 'var(--ink-2)' }}>
          <span className="size-2 rounded-full" style={{ background: address ? 'var(--mint)' : 'var(--subtle)' }} aria-hidden />
          {requireChain(CHAIN_ID).name}
        </span>
      </div>

      <div className="mt-4">
        <div className="flex items-center gap-1 text-xs" style={{ color: 'var(--muted)' }}>
          {t('settings.balance')}
          <BalanceToggle />
        </div>
        <div className="display mt-1 min-w-0 break-words text-3xl font-bold tabular-nums sm:text-4xl">
          {!address ? '\u2014' : balance !== undefined ? (hidden ? MASKED : m.both(balance, true)) : '...'}
        </div>
      </div>

      <dl className="mt-5 space-y-3 text-sm">
        <div className="flex items-center justify-between gap-4">
          <dt style={{ color: 'var(--muted)' }}>{t('settings.address')}</dt>
          <dd className="min-w-0 text-right">{address ? <ShortHex value={address} kind="address" /> : t('settings.notConnected')}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt style={{ color: 'var(--muted)' }}>{t('settings.network')}</dt>
          <dd className="font-semibold">{requireChain(CHAIN_ID).name}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt style={{ color: 'var(--muted)' }}>{t('settings.contract')}</dt>
          <dd className="min-w-0 text-right">
            <ShortHex value={SAVINGS_ADDRESS} kind="address" />
          </dd>
        </div>
      </dl>

      <button
        className="btn-ghost mt-5 w-full"
        disabled={!address}
        onClick={() => {
          disconnect()
          onDisconnected?.()
        }}
      >
        <LogOut className="size-4" /> {t('settings.disconnect')}
      </button>
    </section>
  )
}
