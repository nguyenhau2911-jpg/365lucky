import { useId, useState } from 'react'
import { Flag } from 'lucide-react'
import { reportName, unreportName } from '@/hooks/useGroupIdentity'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { REPORT_NOTE_MAX, REPORT_REASONS, type MemberView, type ReportReason } from '@/lib/groupProfiles'
import { shortAddress } from '@/lib/profile'
import { toast } from '@/lib/toast'

interface Props {
  fundId: number
  me: string
  view: MemberView
}

/** "Báo cáo tên không phù hợp" for another member's name. In this mock the report stays on this device and hides that name for you. */
export function NameReportButton({ fundId, me, view }: Props) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<ReportReason>('impersonation')
  const [note, setNote] = useState('')
  const panel = useId()

  if (view.isMe) return null
  if (view.hiddenByReport) {
    return (
      <p className="flex flex-wrap items-center gap-x-3 text-xs" style={{ color: 'var(--muted)' }}>
        {t('gi.hiddenByReport')}
        <button type="button" className="min-h-[44px] font-semibold" style={{ color: 'var(--link)' }} onClick={() => unreportName(me, fundId, view.address)}>
          {t('gi.unhide')}
        </button>
      </p>
    )
  }
  if (!view.identity) return null

  const submit = () => {
    reportName(me, fundId, view.address, reason, note)
    setOpen(false)
    setNote('')
    toast.minor(t('gi.report.done'))
  }

  return (
    <div>
      <button type="button" className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--muted)' }} aria-expanded={open} aria-controls={panel} onClick={() => setOpen((v) => !v)}>
        <Flag className="size-3.5" aria-hidden /> {t('gi.report')}
      </button>
      {open && (
        <div id={panel} className="inner mt-1 space-y-3 p-3">
          <p className="text-sm font-semibold">{t('gi.report.title', { who: view.identity.name || shortAddress(view.address) })}</p>
          <fieldset className="space-y-1">
            <legend className="label">{t('gi.report.reason')}</legend>
            {REPORT_REASONS.map((r) => (
              <label key={r} className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm">
                <input type="radio" name={`reason-${panel}`} checked={reason === r} onChange={() => setReason(r)} className="size-5" />
                {t(`gi.reason.${r}` as MessageKey)}
              </label>
            ))}
          </fieldset>
          <label className="block">
            <span className="label">{t('gi.report.note')}</span>
            <input value={note} maxLength={REPORT_NOTE_MAX} onChange={(e) => setNote(e.target.value)} className="inner mt-1 min-h-[48px] w-full bg-transparent px-3 text-sm outline-none" style={{ color: 'var(--ink)' }} />
          </label>
          <p className="text-xs" style={{ color: 'var(--subtle)' }}>
            {t('gi.report.private')}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary !w-auto px-5" onClick={submit}>
              {t('gi.report.submit')}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
              {t('gi.report.cancel')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
