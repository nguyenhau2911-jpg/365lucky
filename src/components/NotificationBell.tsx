import { AlertTriangle, Bell, CheckCircle2, Info, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { FriendlyTime } from '@/components/FriendlyTime'
import { ShortHex } from '@/components/ShortHex'
import { useI18n } from '@/i18n'
import { toast, useToasts, type ToastTone } from '@/lib/toast'

const TONE_COLOR: Record<ToastTone, string> = {
  success: 'var(--success)',
  info: 'var(--link)',
  warning: 'var(--warn)',
  error: 'var(--danger)',
  loading: 'var(--link)',
}

function ToneIcon({ tone }: { tone: ToastTone }) {
  if (tone === 'success') return <CheckCircle2 className="size-4" aria-hidden />
  if (tone === 'info') return <Info className="size-4" aria-hidden />
  return <AlertTriangle className="size-4" aria-hidden />
}

/** A bell that opens the recent notifications, so a notice that closed itself can still be read. */
export function NotificationBell() {
  const { t } = useI18n()
  const { history, unread } = useToasts()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const toggle = () => {
    if (!open) toast.markRead()
    setOpen((v) => !v)
  }

  return (
    <div ref={box} className="relative">
      <button
        className="btn-ghost relative !size-11 !min-h-0 !p-0"
        onClick={toggle}
        aria-label={unread > 0 ? t('toast.bellUnread', { n: unread }) : t('toast.bell')}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 && (
          <span
            className="absolute right-1 top-1 flex min-w-[18px] items-center justify-center rounded-full px-1 text-xs font-bold leading-[18px]"
            style={{ background: 'var(--danger)', color: 'var(--on-accent)' }}
            aria-hidden
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={t('toast.history')}
          className="card absolute right-0 top-full z-50 mt-2 max-h-[60dvh] w-[22rem] max-w-[calc(100vw-1.5rem)] overflow-y-auto p-3"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="display text-base font-bold">{t('toast.history')}</h2>
            {history.length > 0 && (
              <button className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-xs font-semibold" style={{ color: 'var(--link)' }} onClick={() => toast.clearHistory()}>
                <Trash2 className="size-3.5" aria-hidden /> {t('toast.clear')}
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <p className="py-3 text-sm" style={{ color: 'var(--muted)' }}>
              {t('toast.historyEmpty')}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {history.map((h) => (
                <li key={h.key} className="inner p-3">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 shrink-0" style={{ color: TONE_COLOR[h.tone] }}>
                      <ToneIcon tone={h.tone} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-pretty text-sm font-semibold leading-snug">{h.title}</p>
                      {h.body && (
                        <p className="mt-0.5 line-clamp-3 text-pretty text-xs" style={{ color: 'var(--ink-2)' }}>
                          {h.body}
                        </p>
                      )}
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-xs" style={{ color: 'var(--muted)' }}>
                        <FriendlyTime at={h.at} />
                        {h.hash && <ShortHex value={h.hash} kind="tx" />}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
