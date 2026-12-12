import { CalendarPlus } from 'lucide-react'
import { useState } from 'react'
import { useI18n } from '@/i18n'
import { downloadText } from '@/lib/download'
import { buildReminderIcs } from '@/lib/ics'
import { toast } from '@/lib/toast'

const KEY = 'lucky365-reminder-time'

function readTime(): string {
  try {
    const saved = localStorage.getItem(KEY)
    return saved && /^\d{2}:\d{2}$/.test(saved) ? saved : '08:00'
  } catch {
    return '08:00'
  }
}

/** Settings: a repeating calendar reminder, which works even when the app is closed. */
export function ReminderSection() {
  const { t } = useI18n()
  const [time, setTime] = useState(readTime)

  const download = () => {
    const [hour, minute] = time.split(':').map(Number)
    try {
      localStorage.setItem(KEY, time)
    } catch {
      /* the time is just not remembered */
    }
    const text = buildReminderIcs({ hour, minute, title: t('ics.event'), description: t('ics.eventBody'), now: new Date() })
    downloadText('365lucky-reminder.ics', text, 'text/calendar;charset=utf-8')
    toast.minor(t('ics.done', { time }))
  }

  return (
    <div>
      <h2 className="label mb-2">{t('ics.title')}</h2>
      <p className="mb-3 text-pretty text-xs" style={{ color: 'var(--muted)' }}>
        {t('ics.body')}
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-[9.5rem] flex-1 sm:flex-none">
          <span className="label block">{t('ics.time')}</span>
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value || '08:00')}
            className="inner mt-1 min-h-[44px] w-full bg-transparent px-3 text-sm outline-none sm:w-40"
          />
        </label>
        <button type="button" className="btn-ghost !w-auto min-w-[12rem] flex-1 sm:flex-none" onClick={download}>
          <CalendarPlus className="size-4" aria-hidden /> {t('ics.download')}
        </button>
      </div>
    </div>
  )
}
