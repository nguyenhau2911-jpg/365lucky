import { useState } from 'react'
import { Check, ShieldCheck } from 'lucide-react'
import { useMoney } from '@/hooks/useMoney'
import type { SharedWallets } from '@/hooks/useSharedWallets'
import { useI18n } from '@/i18n'
import { amountTextToRaw } from '@/lib/sharedVault'

/** Deposit USDC into one shared wallet: allow exactly the amount, then deposit. Members only. */
export function SharedDeposit({ vaultId, wallets }: { vaultId: bigint; wallets: SharedWallets }) {
  const { t } = useI18n()
  const money = useMoney()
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
    <section className="card space-y-3 p-5 sm:p-6" aria-label={t('sv.dep.title')}>
      <h3 className="label">{t('sv.dep.title')}</h3>
      <label className="block">
        <span className="label">{unit === 'VND' ? t('sv.dep.amountVnd') : t('sv.dep.amountUsdc')}</span>
        <input
          inputMode={unit === 'VND' ? 'numeric' : 'decimal'}
          value={unit === 'VND' && text ? Number(text).toLocaleString('vi-VN') : text}
          onChange={(e) => setText(unit === 'VND' ? e.target.value.replace(/\D/g, '').slice(0, 12) : e.target.value.replace(/[^\d.,]/g, '').slice(0, 16))}
          placeholder={unit === 'VND' ? '100.000' : '5'}
          className="inner mt-1 min-h-[48px] w-full bg-transparent px-3 text-base font-semibold tabular-nums outline-none"
          style={{ color: 'var(--ink)' }}
        />
        {unit === 'VND' && raw !== null && (
          <span className="mt-1 block text-sm font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
            ≈ {money.usdc(raw, true)}
          </span>
        )}
      </label>
      {raw !== null && (
        <>
          <ol className="inner flex items-center gap-2 p-3 text-xs font-semibold" aria-label={t('sv.dep.title')}>
            <li className="inline-flex items-center gap-1.5" style={{ color: needsAllow ? 'var(--ink)' : 'var(--paid)' }}>
              {needsAllow ? null : <Check className="size-4" aria-hidden />} {t('sv.dep.step1')}
            </li>
            <li aria-hidden style={{ color: 'var(--subtle)' }}>
              →
            </li>
            <li style={{ color: needsAllow ? 'var(--subtle)' : 'var(--ink)' }}>{t('sv.dep.step2')}</li>
          </ol>
          <p className="flex items-start gap-2 text-xs" style={{ color: 'var(--muted)' }}>
            <ShieldCheck className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--paid)' }} aria-hidden /> {t('sv.dep.only', { amount: money.usdc(raw, true) })}
          </p>
        </>
      )}
      {touched && error && (
        <p role="alert" className="text-sm" style={{ color: 'var(--danger)' }}>
          {error}
        </p>
      )}
      <button type="button" className="btn-primary" disabled={wallets.busy || (touched && Boolean(error))} onClick={() => void submit()}>
        {needsAllow ? t('sv.dep.step1') : t('sv.dep.button')}
      </button>
    </section>
  )
}
