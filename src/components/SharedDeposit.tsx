import { useState } from 'react'
import { ArrowDownToLine, Check, ShieldCheck, Wallet } from 'lucide-react'
import { useMoney } from '@/hooks/useMoney'
import type { SharedWallets } from '@/hooks/useSharedWallets'
import { useI18n } from '@/i18n'
import { MASKED, useHideBalance } from '@/lib/prefs'
import { amountTextToRaw } from '@/lib/sharedVault'

/** Deposit USDC into one shared wallet: allow exactly the amount, then deposit. Members only. */
export function SharedDeposit({ vaultId, wallets }: { vaultId: bigint; wallets: SharedWallets }) {
  const { t } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()
  const [text, setText] = useState('')
  const [touched, setTouched] = useState(false)

  const unit = money.showVnd ? 'VND' : 'USDC'
  const raw = amountTextToRaw(text, unit, money.rate, 'up')
  const balance = wallets.walletBalance ?? 0n
  const needsAllow = raw !== null && (wallets.allowance ?? 0n) < raw
  const tooMuch = raw !== null && raw > balance
  const error = raw === null ? t('sv.dep.errAmount') : tooMuch ? t('sv.dep.errBalance', { balance: money.both(balance) }) : null

  const submit = async () => {
    setTouched(true)
    if (error || raw === null) return
    if (needsAllow && !(await wallets.approveUsdc(raw))) return
    if (await wallets.deposit(vaultId, raw)) {
      setText('')
      setTouched(false)
    }
  }

  return (
    <section className="card space-y-4 p-5 sm:p-6" aria-label={t('sv.dep.title')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="label flex items-center gap-2">
          <ArrowDownToLine className="size-4 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden /> {t('sv.dep.title')}
        </h3>
        <span className="chip tabular-nums">
          <Wallet className="size-3.5 shrink-0" aria-hidden />
          {t('sw.dep.balance')}
          <span className="font-bold" style={{ color: 'var(--ink)' }}>
            {hidden ? `${MASKED} USDC` : wallets.walletBalance === undefined ? '...' : money.usdc(wallets.walletBalance)}
          </span>
        </span>
      </div>

      <label className="block">
        <span className="label">{unit === 'VND' ? t('sv.dep.amountVnd') : t('sv.dep.amountUsdc')}</span>
        <span className="inner mt-1 flex min-h-[56px] items-center gap-2 px-3">
          <input
            inputMode={unit === 'VND' ? 'numeric' : 'decimal'}
            value={unit === 'VND' && text ? Number(text).toLocaleString('vi-VN') : text}
            onChange={(e) => setText(unit === 'VND' ? e.target.value.replace(/\D/g, '').slice(0, 12) : e.target.value.replace(/[^\d.,]/g, '').slice(0, 16))}
            placeholder={unit === 'VND' ? '100.000' : '5'}
            className="display min-h-[52px] min-w-0 flex-1 bg-transparent text-2xl font-bold tabular-nums outline-none"
            style={{ color: 'var(--ink)' }}
          />
          <span className="shrink-0 text-sm font-semibold" style={{ color: 'var(--accent)' }}>
            {unit === 'VND' ? 'VND' : 'USDC'}
          </span>
        </span>
        {unit === 'VND' && raw !== null && (
          <span className="mt-1 block text-sm font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
            ≈ {money.usdc(raw, true)}
          </span>
        )}
      </label>

      {raw === null ? (
        <p className="text-pretty text-xs" style={{ color: 'var(--muted)' }}>
          {t('sw.dep.hint')}
        </p>
      ) : (
        <>
          <ol className="grid grid-cols-2 gap-2 text-xs font-semibold" aria-label={t('sv.dep.title')}>
            <li
              className="inner flex min-h-[44px] items-center gap-1.5 px-3 py-2"
              aria-current={needsAllow ? 'step' : undefined}
              style={{ color: needsAllow ? 'var(--ink)' : 'var(--paid)', borderColor: needsAllow ? 'var(--accent)' : undefined }}
            >
              {needsAllow ? null : <Check className="size-4 shrink-0" aria-hidden />}
              <span className="min-w-0 break-words">{needsAllow ? t('sv.dep.step1') : t('sw.dep.done')}</span>
            </li>
            <li
              className="inner flex min-h-[44px] items-center gap-1.5 px-3 py-2"
              aria-current={needsAllow ? undefined : 'step'}
              style={{ color: needsAllow ? 'var(--subtle)' : 'var(--ink)', borderColor: needsAllow ? undefined : 'var(--accent)' }}
            >
              <span className="min-w-0 break-words">{t('sv.dep.step2')}</span>
            </li>
          </ol>
          <p className="flex items-start gap-2 text-pretty text-xs" style={{ color: 'var(--muted)' }}>
            <ShieldCheck className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--paid)' }} aria-hidden /> {t('sv.dep.only', { amount: money.usdc(raw, true) })}
          </p>
        </>
      )}
      {touched && error && (
        <p role="alert" className="rounded-xl p-3 text-sm" style={{ color: 'var(--danger)', background: 'var(--danger-bg)' }}>
          {error}
        </p>
      )}
      <button type="button" className="btn-primary" disabled={wallets.busy || (touched && Boolean(error))} onClick={() => void submit()}>
        {needsAllow ? t('sv.dep.step1') : t('sv.dep.button')}
      </button>
    </section>
  )
}
