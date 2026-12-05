import { useState } from 'react'
import { Check, Copy, ExternalLink } from 'lucide-react'
import { toast } from '@/lib/toast'
import { useI18n } from '@/i18n'
import { shortHexValue } from '@/lib/format'
import { CHAIN_ID } from '@/lib/savings'
import { buildAddressExplorerUrl, buildTxExplorerUrl } from '@/onchain-facts'

interface Props {
  value: string
  /** address and tx get an explorer link; hash only copies. */
  kind: 'address' | 'tx' | 'hash'
  head?: number
  tail?: number
  className?: string
}

/** 0xe9Df...525a. Tap to copy, with a link that opens it on the explorer. */
export function ShortHex({ value, kind, head = 6, tail = 4, className }: Props) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)
  const url = kind === 'address' ? buildAddressExplorerUrl(CHAIN_ID, value) : kind === 'tx' ? buildTxExplorerUrl(CHAIN_ID, value) : undefined

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      toast.minor(t('copy.done'))
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error(t('copy.failed'), { kind: 'minor' })
    }
  }

  return (
    <span className={`inline-flex items-center gap-0.5 align-middle ${className ?? ''}`}>
      <button
        type="button"
        className="mono inline-flex min-h-[44px] items-center gap-1 rounded-lg px-1.5 sm:min-h-[32px] hover:bg-[var(--surface-muted)]"
        title={`${value}\n${t('copy.hint')}`}
        aria-label={`${value}. ${t('copy.hint')}`}
        onClick={() => void copy()}
      >
        {shortHexValue(value, head, tail)}
        {copied ? <Check className="size-3.5" style={{ color: 'var(--success)' }} /> : <Copy className="size-3.5" style={{ color: 'var(--subtle)' }} />}
      </button>
      {url && (
        <a
          className="inline-flex size-11 items-center sm:size-8 justify-center rounded-lg hover:bg-[var(--surface-muted)]"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          title={t('explorer.open')}
          aria-label={t('explorer.open')}
        >
          <ExternalLink className="size-3.5" style={{ color: 'var(--link)' }} />
        </a>
      )}
    </span>
  )
}
