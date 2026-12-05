import { FlaskConical } from 'lucide-react'
import { useI18n } from '@/i18n'

/** Always visible at the top: this app runs on a test network. */
export function TestnetBanner() {
  const { t } = useI18n()
  return (
    <div
      role="note"
      className="sticky top-0 z-50 flex h-8 items-center justify-center gap-2 px-3 text-xs font-semibold"
      style={{ background: 'var(--warn)', color: 'var(--on-accent)' }}
    >
      <FlaskConical className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">{t('banner.testnet')}</span>
    </div>
  )
}
