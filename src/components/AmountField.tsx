import { useMoney } from '@/hooks/useMoney'
import { amountTextToRaw } from '@/lib/sharedVault'

interface Props {
  label: string
  value: string
  onChange: (next: string) => void
  placeholder?: string
  hint?: string
  className?: string
}

/** The text a person types for an amount in the unit they chose in Settings: whole VND with dots, or USDC with decimals. */
export function useAmountUnit(): 'VND' | 'USDC' {
  return useMoney().showVnd ? 'VND' : 'USDC'
}

/** An amount input that follows the "Đơn vị nhập tiền gửi" setting and shows the USDC equivalent under VND amounts. */
export function AmountField({ label, value, onChange, placeholder, hint, className }: Props) {
  const money = useMoney()
  const unit = money.showVnd ? 'VND' : 'USDC'
  const raw = amountTextToRaw(value, unit, money.rate, 'up')
  return (
    <label className={`block ${className ?? ''}`}>
      <span className="label">
        {label} ({unit === 'VND' ? 'VNĐ' : 'USDC'})
      </span>
      <input
        inputMode={unit === 'VND' ? 'numeric' : 'decimal'}
        value={unit === 'VND' && value ? Number(value).toLocaleString('vi-VN') : value}
        onChange={(e) => onChange(unit === 'VND' ? e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 12) : e.target.value.replace(/[^\d.,]/g, '').slice(0, 16))}
        placeholder={placeholder}
        className="inner mt-1 min-h-[48px] w-full bg-transparent px-3 text-base font-semibold tabular-nums outline-none"
        style={{ color: 'var(--ink)' }}
      />
      {unit === 'VND' && raw !== null && (
        <span className="mt-1 block text-sm tabular-nums" style={{ color: 'var(--ink-2)' }}>
          ≈ {money.usdc(raw, true)}
        </span>
      )}
      {hint && (
        <span className="mt-1 block text-xs" style={{ color: 'var(--subtle)' }}>
          {hint}
        </span>
      )}
    </label>
  )
}
