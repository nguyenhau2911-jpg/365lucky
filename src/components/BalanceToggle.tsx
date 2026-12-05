import { Eye, EyeOff } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useHideBalance } from '@/lib/prefs'

/** Eye button that hides or shows every balance in the app. */
export function BalanceToggle({ className = '' }: { className?: string }) {
  const { t } = useI18n()
  const { hidden, toggle } = useHideBalance()
  const label = hidden ? t('balance.show') : t('balance.hide')
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={hidden}
      aria-label={label}
      title={label}
      className={`inline-flex size-11 shrink-0 sm:size-9 items-center justify-center rounded-lg hover:bg-[var(--surface-muted)] ${className}`}
      style={{ color: 'var(--muted)' }}
    >
      {hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
    </button>
  )
}
