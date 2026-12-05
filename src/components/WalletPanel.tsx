import { LogOut } from 'lucide-react'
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
    <div className="space-y-5">
      <div>
        <div className="label mb-2">{t('settings.wallet')}</div>
        <div className="inner space-y-3 p-4">
          <div>
            <div className="text-xs" style={{ color: 'var(--muted)' }}>
              {t('settings.address')}
            </div>
            <div className="mt-0.5 text-sm">{address ? <ShortHex value={address} kind="address" /> : t('settings.notConnected')}</div>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-1" style={{ color: 'var(--muted)' }}>
              {t('settings.balance')}
              <BalanceToggle />
            </span>
            <span className="text-right font-semibold tabular-nums">
              {balance !== undefined ? (hidden ? MASKED : m.both(balance, true)) : '...'}
            </span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span style={{ color: 'var(--muted)' }}>{t('settings.network')}</span>
            <span className="font-semibold">{requireChain(CHAIN_ID).name}</span>
          </div>
          <button
            className="btn-ghost w-full"
            disabled={!address}
            onClick={() => {
              disconnect()
              onDisconnected?.()
            }}
          >
            <LogOut className="size-4" /> {t('settings.disconnect')}
          </button>
        </div>
      </div>

      <div>
        <div className="label mb-2">{t('settings.contract')}</div>
        <div className="inner p-3 text-sm">
          <ShortHex value={SAVINGS_ADDRESS} kind="address" />
        </div>
      </div>
    </div>
  )
}
