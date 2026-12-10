import { CheckCircle2, ChevronDown, CircleX, Pencil, Plus, Send } from 'lucide-react'
import { Fragment, useState } from 'react'
import { CsvButton } from '@/components/CsvButton'
import { transfersCsv } from '@/lib/csv'
import { FriendlyTime } from '@/components/FriendlyTime'
import { ShortHex } from '@/components/ShortHex'
import { useMoney } from '@/hooks/useMoney'
import { useI18n } from '@/i18n'
import { MAX_TRANSFER_NOTE, type TransferRecord } from '@/lib/transfers'

interface Props {
  records: TransferRecord[]
  onSaveNote: (hash: string, note: string) => void
}

/** Transfers sent from this app, newest first. Each one can carry a note you write and edit later. A table when there is room, cards when there is not. */
export function TransferHistory({ records, onSaveNote }: Props) {
  const { t } = useI18n()
  const money = useMoney()
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  // On the card list, notes stay tucked away until you tap a transfer's note row.
  const [open, setOpen] = useState<string[]>([])
  const toggle = (hash: string) => setOpen((cur) => (cur.includes(hash) ? cur.filter((h) => h !== hash) : [...cur, hash]))

  const startEdit = (r: TransferRecord) => {
    setEditing(r.hash)
    setDraft(r.note ?? '')
  }
  const save = (hash: string) => {
    onSaveNote(hash, draft)
    setEditing(null)
  }

  const statusChip = (ok: boolean) => (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={{ color: ok ? 'var(--success)' : 'var(--danger)', background: ok ? 'var(--success-bg)' : 'var(--danger-bg)' }}
    >
      {ok ? <CheckCircle2 className="size-3.5" aria-hidden /> : <CircleX className="size-3.5" aria-hidden />}
      {ok ? t('send.statusOk') : t('send.statusFail')}
    </span>
  )

  const amountCell = (r: TransferRecord) => {
    const raw = BigInt(r.amount)
    const vnd = money.vndOf(raw)
    return (
      <span className="tabular-nums">
        -{money.usdc(raw)}
        {vnd !== undefined && (
          <span className="block text-xs font-normal" style={{ color: 'var(--muted)' }}>
            ≈ {vnd}
          </span>
        )}
      </span>
    )
  }

  const editor = (r: TransferRecord, where: 'table' | 'card') => (
    <div>
      <label className="label" htmlFor={`note-${where}-${r.hash}`}>
        {t('send.noteLabel')}
      </label>
      <textarea
        id={`note-${where}-${r.hash}`}
        className="inner mt-1 w-full resize-none bg-transparent px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--focus)]"
        rows={2}
        maxLength={MAX_TRANSFER_NOTE}
        value={draft}
        placeholder={t('send.notePlaceholder')}
        onChange={(e) => setDraft(e.target.value)}
      />
      <div className="mt-1 flex items-center justify-between gap-2 text-xs" style={{ color: 'var(--subtle)' }}>
        <span>{t('send.noteLocal')}</span>
        <span className="tabular-nums">
          {draft.length}/{MAX_TRANSFER_NOTE}
        </span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:max-w-sm">
        <button className="btn-ghost" onClick={() => setEditing(null)}>
          {t('send.noteCancel')}
        </button>
        <button className="btn-primary" onClick={() => save(r.hash)}>
          {t('send.noteSave')}
        </button>
      </div>
    </div>
  )

  const noteButton = (r: TransferRecord) =>
    r.note ? (
      <button
        className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-2 text-xs font-semibold"
        style={{ color: 'var(--link)' }}
        onClick={() => startEdit(r)}
        aria-label={t('send.noteEdit')}
      >
        <Pencil className="size-3.5" aria-hidden /> {t('send.noteEdit')}
      </button>
    ) : (
      <button className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-1 text-sm font-semibold" style={{ color: 'var(--link)' }} onClick={() => startEdit(r)}>
        <Plus className="size-4" aria-hidden /> {t('send.noteAdd')}
      </button>
    )

  return (
    <section className="card p-5 sm:p-6" aria-label={t('send.history')}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="label">{t('send.history')}</h2>
        <span className="flex items-center gap-1 text-xs" style={{ color: 'var(--subtle)' }}>
          {t('send.historyNote')}
          {records.length > 0 && <CsvButton name="365lucky-transfers" build={() => (money.rate === undefined ? null : transfersCsv(records, money.rate))} />}
        </span>
      </div>

      {records.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl px-4 py-10 text-center" style={{ background: 'var(--surface-strong)', border: '1px dashed var(--border-strong)' }}>
          <span className="flex size-12 items-center justify-center rounded-full" style={{ background: 'var(--surface-muted)', color: 'var(--ink)' }}>
            <Send className="size-6" aria-hidden />
          </span>
          <p className="max-w-sm text-pretty text-sm" style={{ color: 'var(--ink-2)' }}>
            {t('send.historyEmpty')}
          </p>
        </div>
      ) : (
        <div className="fhs-shell">
          {/* Wide: a table. */}
          <div className="fhs-table-wrap max-h-[32rem] overflow-auto rounded-2xl" data-scroll-ok style={{ border: '1px solid var(--border)' }}>
            <table className="fh-table w-full text-sm">
              <thead>
                <tr>
                  <th scope="col">{t('free.colDate')}</th>
                  <th scope="col">{t('send.toLabel')}</th>
                  <th scope="col" className="text-right">
                    {t('free.colAmount')}
                  </th>
                  <th scope="col">{t('free.colNote')}</th>
                  <th scope="col">{t('free.colStatus')}</th>
                  <th scope="col">{t('free.colTx')}</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <Fragment key={r.hash}>
                    <tr>
                      <td className="whitespace-nowrap text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                        <FriendlyTime at={r.at} />
                      </td>
                      <td className="text-xs">
                        <ShortHex value={r.to} kind="address" />
                      </td>
                      <td className="whitespace-nowrap text-right font-semibold">{amountCell(r)}</td>
                      <td className="max-w-[13rem]">
                        {editing === r.hash ? null : (
                          <div className="flex flex-col items-start">
                            {r.note && <p className="min-w-0 flex-1 whitespace-pre-wrap break-words">{r.note}</p>}
                            {noteButton(r)}
                          </div>
                        )}
                      </td>
                      <td>{statusChip(r.ok)}</td>
                      <td className="text-xs">
                        <ShortHex value={r.hash} kind="tx" />
                      </td>
                    </tr>
                    {editing === r.hash && (
                      <tr>
                        <td colSpan={6}>{editor(r, 'table')}</td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>

          {/* Narrow: one card per transfer. */}
          <ul className="fhs-cards max-h-[34rem] flex-col gap-2 overflow-y-auto pr-1" data-scroll-ok>
            {records.map((r) => {
              const isEditing = editing === r.hash
              const isOpen = open.includes(r.hash) || isEditing
              return (
                <li key={r.hash} className="inner p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    {statusChip(r.ok)}
                    <span className="text-right text-sm font-semibold">{amountCell(r)}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 text-xs" style={{ color: 'var(--muted)' }}>
                    <span>{t('send.toLabel')}:</span>
                    <ShortHex value={r.to} kind="address" />
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-3 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                    <FriendlyTime at={r.at} />
                    <ShortHex value={r.hash} kind="tx" />
                  </div>

                  {/* The note: hidden until you tap, then add it or change it. */}
                  <div className="mt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                    <button
                      type="button"
                      className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left text-sm font-semibold"
                      aria-expanded={isOpen}
                      aria-controls={`note-panel-${r.hash}`}
                      onClick={() => toggle(r.hash)}
                    >
                      <span className="flex items-center gap-2">
                        {t('send.noteLabel')}
                        {r.note && (
                          <span className="rounded-full px-1.5 py-0.5 text-xs font-semibold" style={{ background: 'var(--surface-muted)', color: 'var(--muted)' }}>
                            1
                          </span>
                        )}
                      </span>
                      <ChevronDown className={`size-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden />
                    </button>
                    {isOpen && (
                      <div id={`note-panel-${r.hash}`} className="pb-1">
                        {isEditing ? (
                          editor(r, 'card')
                        ) : r.note ? (
                          <div className="flex items-start justify-between gap-2">
                            <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-sm">{r.note}</p>
                            {noteButton(r)}
                          </div>
                        ) : (
                          noteButton(r)
                        )}
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
