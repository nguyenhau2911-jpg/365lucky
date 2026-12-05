import { useMemo, useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine } from 'lucide-react'
import type { Address } from 'viem'
import { CsvButton } from '@/components/CsvButton'
import { ShortHex } from '@/components/ShortHex'
import { useMoney } from '@/hooks/useMoney'
import { useI18n } from '@/i18n'
import { freeCsv } from '@/lib/csv'
import { entryMonthKey, monthsWithEntries, type FreeEntry } from '@/lib/freeStats'
import { CHAIN_ID } from '@/lib/savings'
import { loadFreeTxs } from '@/lib/txlog'
import { buildAddressExplorerUrl } from '@/onchain-facts'

interface Props {
  /** Newest first. */
  entries: readonly FreeEntry[]
  /** Total number of entries; the newest one sits at position count - 1. */
  count: bigint
  user: Address | undefined
  loading: boolean
}

/** Every deposit and withdrawal with its date, amount, note and explorer link, filterable by month. */
export function FreeHistory({ entries, count, user, loading }: Props) {
  const { t, locale } = useI18n()
  const money = useMoney()
  const [month, setMonth] = useState<string>('all')

  const months = useMemo(() => monthsWithEntries(entries), [entries])
  // Cheap local read on every render, so a deposit just made shows its link right away.
  const saved = user ? loadFreeTxs(user) : {}
  const visible = entries
    .map((entry, i) => ({ entry, index: count - 1n - BigInt(i) }))
    .filter(({ entry }) => month === 'all' || entryMonthKey(entry) === month)

  const monthLabel = (key: string) => {
    const [y, m] = key.split('-').map(Number)
    return new Date(y, m - 1, 1).toLocaleDateString(locale, { month: '2-digit', year: 'numeric' })
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="label">{t('free.history')}</div>
        {entries.length > 0 && (
          <CsvButton
            name="365lucky-splurge"
            build={() => (money.rate === undefined ? null : freeCsv([...entries].reverse(), money.rate))}
          />
        )}
      </div>

      {entries.length === 0 ? (
        <p className="text-sm" style={{ color: 'var(--muted)' }}>
          {loading ? '...' : t('free.empty')}
        </p>
      ) : (
        <>
          <div role="group" aria-label={t('freeStats.monthFilter')} className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1">
            {(['all', ...months] as const).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={month === key}
                className="inner min-h-[44px] shrink-0 px-4 text-sm font-semibold tabular-nums"
                style={{ background: month === key ? 'var(--accent)' : undefined, color: month === key ? 'var(--on-accent)' : 'var(--ink-2)' }}
                onClick={() => setMonth(key)}
              >
                {key === 'all' ? t('freeStats.allMonths') : monthLabel(key)}
              </button>
            ))}
          </div>

          <ul className="flex max-h-96 flex-col gap-2 overflow-y-auto pr-1">
            {visible.map(({ entry, index }) => {
              const withdrawal = entry.isWithdrawal
              const hash = saved[String(index)]
              const Icon = withdrawal ? ArrowUpFromLine : ArrowDownToLine
              const vnd = money.vndOf(entry.amount)
              return (
                <li key={String(index)} className="inner p-3">
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold"
                      style={{ color: withdrawal ? 'var(--pending)' : 'var(--paid)', background: withdrawal ? 'var(--warn-bg)' : 'var(--success-bg)' }}
                    >
                      <Icon className="size-3.5" aria-hidden />
                      {withdrawal ? t('free.kindWithdraw') : t('free.kindDeposit')}
                    </span>
                    <span className="text-right text-sm font-semibold tabular-nums">
                      {withdrawal ? '−' : '+'}
                      {money.usdc(entry.amount)}
                      {vnd !== undefined && (
                        <span className="block text-xs font-normal" style={{ color: 'var(--muted)' }}>
                          ≈ {vnd}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                    {new Date(Number(entry.timestamp) * 1000).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}
                  </div>
                  <p className="mt-1 break-words text-sm" style={{ color: entry.note ? 'var(--ink)' : 'var(--subtle)' }}>
                    {entry.note || t('free.noNote')}
                  </p>
                  <div className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
                    {hash ? (
                      <ShortHex value={hash} kind="tx" />
                    ) : user ? (
                      <a
                        className="inline-flex min-h-[44px] items-center font-semibold underline sm:min-h-0"
                        style={{ color: 'var(--link)' }}
                        href={buildAddressExplorerUrl(CHAIN_ID, user)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t('history.walletTxs')}
                      </a>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
          {count > BigInt(entries.length) && (
            <p className="mt-2 text-xs" style={{ color: 'var(--subtle)' }}>
              {t('free.showing', { shown: entries.length, total: count.toString() })}
            </p>
          )}
        </>
      )}
    </div>
  )
}
