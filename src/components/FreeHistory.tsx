import { useMemo, useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, CheckCircle2, ReceiptText } from 'lucide-react'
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

/** Every deposit and withdrawal with its date, amount, note and explorer link, filterable by month. A table when there is room, cards when there is not. */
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

  const rows = visible.map(({ entry, index }) => ({
    key: String(index),
    withdrawal: entry.isWithdrawal,
    amount: money.usdc(entry.amount),
    vnd: money.vndOf(entry.amount),
    when: new Date(Number(entry.timestamp) * 1000).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }),
    note: entry.note,
    hash: saved[String(index)],
  }))

  const typeChip = (withdrawal: boolean) => {
    const Icon = withdrawal ? ArrowUpFromLine : ArrowDownToLine
    return (
      <span
        className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold"
        style={{ color: withdrawal ? 'var(--chip-withdraw-ink)' : 'var(--chip-deposit-ink)', background: withdrawal ? 'var(--warn-bg)' : 'var(--success-bg)' }}
      >
        <Icon className="size-3.5" aria-hidden />
        {withdrawal ? t('free.kindWithdraw') : t('free.kindDeposit')}
      </span>
    )
  }
  // Every entry is read back from the contract, so each one is confirmed.
  const statusChip = (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold" style={{ color: 'var(--paid)' }}>
      <CheckCircle2 className="size-3.5" aria-hidden />
      {t('tx.confirmed')}
    </span>
  )
  const txCell = (hash: string | undefined) =>
    hash ? (
      <ShortHex value={hash} kind="tx" />
    ) : user ? (
      <a
        className="inline-flex min-h-[44px] items-center text-xs font-semibold underline sm:-my-1 sm:min-h-0 sm:py-1"
        style={{ color: 'var(--link)' }}
        href={buildAddressExplorerUrl(CHAIN_ID, user)}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t('history.walletTxs')}
      </a>
    ) : null
  const amountCell = (r: (typeof rows)[number]) => (
    <span className="tabular-nums" style={{ color: r.withdrawal ? 'var(--ink)' : 'var(--paid)' }}>
      {r.withdrawal ? '−' : '+'}
      {r.amount}
      {r.vnd !== undefined && (
        <span className="block text-xs font-normal" style={{ color: 'var(--muted)' }}>
          ≈ {r.vnd}
        </span>
      )}
    </span>
  )

  return (
    <section className="card p-5 sm:p-6" aria-label={t('free.history')} aria-busy={loading && entries.length === 0}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="label">{t('free.history')}</h2>
        {entries.length > 0 && (
          <CsvButton name="365lucky-splurge" build={() => (money.rate === undefined ? null : freeCsv([...entries].reverse(), money.rate))} />
        )}
      </div>

      {entries.length === 0 ? (
        loading ? (
          <div role="status">
            <span className="sr-only">{t('common.updating')}</span>
            <ul className="space-y-2" aria-hidden>
              {[0, 1, 2, 3].map((i) => (
                <li key={i} className="inner h-14 motion-safe:animate-pulse" style={{ opacity: 1 - i * 0.18 }} />
              ))}
            </ul>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-2xl px-4 py-10 text-center" style={{ background: 'var(--surface-strong)', border: '1px dashed var(--border-strong)' }}>
            <span className="flex size-12 items-center justify-center rounded-full" style={{ background: 'var(--surface-muted)', color: 'var(--ink)' }}>
              <ReceiptText className="size-6" aria-hidden />
            </span>
            <p className="max-w-sm text-pretty text-sm" style={{ color: 'var(--ink-2)' }}>
              {t('free.empty')}
            </p>
          </div>
        )
      ) : (
        <>
          <div role="group" aria-label={t('freeStats.monthFilter')} className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1" data-scroll-ok>
            {(['all', ...months] as const).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={month === key}
                className="inner min-h-[44px] shrink-0 px-4 text-sm font-semibold tabular-nums"
                style={{ background: month === key ? 'var(--accent)' : undefined, color: month === key ? 'var(--on-accent)' : 'var(--ink-2)', borderColor: month === key ? 'var(--accent)' : undefined }}
                onClick={() => setMonth(key)}
              >
                {key === 'all' ? t('freeStats.allMonths') : monthLabel(key)}
              </button>
            ))}
          </div>

          <div className="fh-shell">
            {/* Wide: a table. */}
            <div className="fh-table-wrap max-h-[30rem] overflow-auto rounded-2xl" data-scroll-ok style={{ border: '1px solid var(--border)' }}>
              <table className="fh-table w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">{t('free.colDate')}</th>
                    <th scope="col">{t('free.colType')}</th>
                    <th scope="col" className="text-right">
                      {t('free.colAmount')}
                    </th>
                    <th scope="col">{t('free.colNote')}</th>
                    <th scope="col">{t('free.colStatus')}</th>
                    <th scope="col">{t('free.colTx')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.key}>
                      <td className="whitespace-nowrap tabular-nums" style={{ color: 'var(--muted)' }}>
                        {r.when}
                      </td>
                      <td>{typeChip(r.withdrawal)}</td>
                      <td className="text-right font-semibold">{amountCell(r)}</td>
                      <td className="max-w-[16rem] break-words" style={{ color: r.note ? 'var(--ink)' : 'var(--subtle)' }}>
                        {r.note || t('free.noNote')}
                      </td>
                      <td>{statusChip}</td>
                      <td className="text-xs">{txCell(r.hash)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Narrow: one card per entry. */}
            <ul className="fh-cards max-h-[34rem] flex-col gap-2 overflow-y-auto pr-1" data-scroll-ok>
              {rows.map((r) => (
                <li key={r.key} className="inner p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    {typeChip(r.withdrawal)}
                    <span className="text-right text-sm font-semibold">{amountCell(r)}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                    <span>{r.when}</span>
                    {statusChip}
                  </div>
                  <p className="mt-1.5 break-words text-sm" style={{ color: r.note ? 'var(--ink)' : 'var(--subtle)' }}>
                    {r.note || t('free.noNote')}
                  </p>
                  <div className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
                    {txCell(r.hash)}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {count > BigInt(entries.length) && (
            <p className="mt-3 text-xs" style={{ color: 'var(--subtle)' }}>
              {t('free.showing', { shown: entries.length, total: count.toString() })}
            </p>
          )}
        </>
      )}
    </section>
  )
}
