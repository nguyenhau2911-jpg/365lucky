import { ArrowDownToLine, ArrowUpFromLine, PiggyBank, Wallet } from 'lucide-react'
import { BalanceToggle } from '@/components/BalanceToggle'
import { useMoney } from '@/hooks/useMoney'
import { useI18n } from '@/i18n'
import { MASKED, useHideBalance } from '@/lib/prefs'

interface Props {
  /** What the splurge wallet holds, in raw USDC. */
  balance: bigint
  /** What the connected wallet holds, in raw USDC. */
  wallet: bigint
  /** False while the amount has not been read from the chain yet, so a loading amount never looks like zero. */
  balanceKnown: boolean
  walletKnown: boolean
  mode: 'deposit' | 'withdraw'
  /** Picks the Deposit or Withdraw form below. It only switches the form: nothing is sent from here. */
  onPick: (mode: 'deposit' | 'withdraw') => void
}

/** The balance overview: the amount saved in the splurge wallet, the wallet balance and the two main actions. */
export function FreeHero({ balance, wallet, balanceKnown, walletKnown, mode, onPick }: Props) {
  const { t } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()

  return (
    <section className="card-hero flex flex-col p-5 sm:p-6" aria-label={t('free.title')}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="label flex min-w-0 items-center gap-2">
          <PiggyBank className="size-4 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden />
          <span className="truncate">{t('free.title')}</span>
        </h2>
        <BalanceToggle />
      </div>

      <div className="my-auto flex flex-col py-6">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          {balanceKnown ? (
            <span className="display min-w-0 break-all text-4xl font-bold leading-none tabular-nums sm:text-5xl 2xl:text-6xl">{hidden ? MASKED : money.num(balance)}</span>
          ) : (
            <span className="inline-block h-10 w-40 rounded-xl motion-safe:animate-pulse sm:h-12" style={{ background: 'var(--surface-muted)' }} role="status" aria-label={t('common.updating')} />
          )}
          <span className="text-base font-semibold" style={{ color: 'var(--accent)' }}>
            USDC
          </span>
        </div>
        {money.showVnd && (
          <p className="mt-1.5 text-base font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
            ≈ {hidden ? MASKED : balanceKnown ? (money.vndOf(balance) ?? '...') : '...'}
          </p>
        )}

        <p className="chip mt-4 max-w-full self-start" style={{ whiteSpace: 'normal' }}>
          <Wallet className="size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0">
            {t('free.walletBalance')}
            <span className="ml-1.5 font-bold tabular-nums" style={{ color: 'var(--ink)' }}>
              {hidden ? `${MASKED} USDC` : walletKnown ? money.usdc(wallet) : '...'}
            </span>
          </span>
        </p>

      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          className="btn-primary"
          aria-pressed={mode === 'deposit'}
          onClick={() => onPick('deposit')}
        >
          <ArrowDownToLine className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{t('free.deposit')}</span>
        </button>
        <button type="button" className="btn-ghost !min-h-[48px] !rounded-2xl" aria-pressed={mode === 'withdraw'} style={mode === 'withdraw' ? { borderColor: 'var(--accent)', color: 'var(--ink)' } : undefined} onClick={() => onPick('withdraw')}>
          <ArrowUpFromLine className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{t('free.withdraw')}</span>
        </button>
      </div>

      <p className="mt-4 max-w-prose text-pretty text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
        {t('free.intro')}
      </p>
    </section>
  )
}
