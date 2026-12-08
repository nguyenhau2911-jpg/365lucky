import { TokenUSDC } from '@web3icons/react'
import { MASKED, useHideBalance } from '@/lib/prefs'
import { BalanceToggle } from '@/components/BalanceToggle'
import { useMoney } from '@/hooks/useMoney'
import { useI18n } from '@/i18n'

/** Your wallet's USDC balance with its VND equivalent. */
export function BalanceChip({ balance, className = '' }: { balance: bigint | undefined; className?: string }) {
  const { t } = useI18n()
  const m = useMoney()
  const { hidden } = useHideBalance()
  if (balance === undefined) return null
  const vnd = m.vndOf(balance)
  return (
    <div className={`card items-center gap-2 px-3 py-1.5 ${className}`} title={t('header.balanceTitle')}>
      <TokenUSDC variant="branded" size={18} />
      <div className="leading-tight">
        <div className="text-sm font-semibold tabular-nums">{hidden ? `${MASKED} USDC` : m.usdc(balance)}</div>
        {vnd !== undefined && (
          <div className="text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
            ≈ {hidden ? MASKED : vnd}
          </div>
        )}
      </div>
      <BalanceToggle className="-mr-1.5 sm:!size-11" />
    </div>
  )
}
