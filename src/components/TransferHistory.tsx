import { CheckCircle2, ChevronDown, CircleX, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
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

/** Transfers sent from this app, newest first. Each one can carry a note you write and edit later. */
export function TransferHistory({ records, onSaveNote }: Props) {
  const { t } = useI18n()
  const money = useMoney()
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  // Notes stay tucked away until you tap a transfer's note row.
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

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="display text-lg font-bold">{t('send.history')}</h3>
        <span className="flex items-center gap-1 text-xs" style={{ color: 'var(--subtle)' }}>
          {t('send.historyNote')}
          {records.length > 0 && <CsvButton name="365lucky-transfers" build={() => (money.rate === undefined ? null : transfersCsv(records, money.rate))} />}
        </span>
      </div>
      {records.length === 0 ? (
        <p className="text-sm" style={{ color: 'var(--muted)' }}>
          {t('send.historyEmpty')}
        </p>
      ) : (
        <ul className="flex max-h-[32rem] flex-col gap-2 overflow-y-auto pr-1">
          {records.map((r) => {
            const raw = BigInt(r.amount)
            const vnd = money.vndOf(raw)
            const isEditing = editing === r.hash
            const isOpen = open.includes(r.hash) || isEditing
            return (
              <li key={r.hash} className="inner p-3">
                <div className="flex items-start justify-between gap-3">
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    style={{ color: r.ok ? 'var(--success)' : 'var(--danger)', background: r.ok ? 'var(--success-bg)' : 'var(--danger-bg)' }}
                  >
                    {r.ok ? <CheckCircle2 className="size-3.5" aria-hidden /> : <CircleX className="size-3.5" aria-hidden />}
                    {r.ok ? t('send.statusOk') : t('send.statusFail')}
                  </span>
                  <span className="text-right text-sm font-semibold tabular-nums">
                    -{money.usdc(raw)}
                    {vnd !== undefined && (
                      <span className="block text-xs font-normal" style={{ color: 'var(--muted)' }}>
                        ≈ {vnd}
                      </span>
                    )}
                  </span>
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
                      <div>
                        <label className="label" htmlFor={`note-${r.hash}`}>
                          {t('send.noteLabel')}
                        </label>
                        <textarea
                          id={`note-${r.hash}`}
                          className="inner mt-1 w-full resize-none bg-transparent px-3 py-2.5 text-sm outline-none"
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
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          <button className="btn-ghost" onClick={() => setEditing(null)}>
                            {t('send.noteCancel')}
                          </button>
                          <button className="btn-primary" onClick={() => save(r.hash)}>
                            {t('send.noteSave')}
                          </button>
                        </div>
                      </div>
                    ) : r.note ? (
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-sm">{r.note}</p>
                        <button
                          className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-2 text-xs font-semibold"
                          style={{ color: 'var(--link)' }}
                          onClick={() => startEdit(r)}
                          aria-label={t('send.noteEdit')}
                        >
                          <Pencil className="size-3.5" aria-hidden /> {t('send.noteEdit')}
                        </button>
                      </div>
                    ) : (
                      <button
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-1 text-sm font-semibold"
                        style={{ color: 'var(--link)' }}
                        onClick={() => startEdit(r)}
                      >
                        <Plus className="size-4" aria-hidden /> {t('send.noteAdd')}
                      </button>
                    )}
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
