import { AnimatePresence, motion, type PanInfo } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Info, Loader2, X } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ShortHex } from '@/components/ShortHex'
import { useI18n } from '@/i18n'
import { useLongToasts } from '@/lib/prefs'
import { toast, useToasts, type ToastItem, type ToastTone } from '@/lib/toast'

/** True while the browser tab is in the background. Countdowns wait until you are back. */
function useTabHidden(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      document.addEventListener('visibilitychange', onChange)
      return () => document.removeEventListener('visibilitychange', onChange)
    },
    () => document.hidden,
    () => false,
  )
}

const TONE: Record<ToastTone, { color: string; bg: string }> = {
  success: { color: 'var(--success)', bg: 'var(--success-bg)' },
  info: { color: 'var(--link)', bg: 'var(--surface-strong)' },
  warning: { color: 'var(--warn)', bg: 'var(--warn-bg)' },
  error: { color: 'var(--danger)', bg: 'var(--danger-bg)' },
  loading: { color: 'var(--link)', bg: 'var(--surface-strong)' },
}

function ToneIcon({ tone }: { tone: ToastTone }) {
  if (tone === 'loading') return <Loader2 className="size-5 animate-spin" aria-hidden />
  if (tone === 'success') return <CheckCircle2 className="size-5" aria-hidden />
  if (tone === 'info') return <Info className="size-5" aria-hidden />
  return <AlertTriangle className="size-5" aria-hidden />
}

function ToastCard({ item }: { item: ToastItem }) {
  const { t } = useI18n()
  const { longer } = useLongToasts()
  const tabHidden = useTabHidden()
  const [hover, setHover] = useState(false)
  const [held, setHeld] = useState(false)
  const [focused, setFocused] = useState(false)
  const paused = hover || held || focused || tabHidden
  // "Keep notifications longer" doubles every auto-dismiss time.
  const total = item.duration === null ? null : item.duration * (longer ? 2 : 1)
  const remaining = useRef(total ?? 0)

  // Restart the clock whenever the toast is updated or the length changes.
  useEffect(() => {
    remaining.current = total ?? 0
  }, [total, item.version])

  // Count down while nothing holds it. Hovering, holding, focus or a hidden tab pause the clock.
  useEffect(() => {
    if (total === null || paused) return
    const started = performance.now()
    const id = setTimeout(() => toast.dismiss(item.id), remaining.current)
    return () => {
      clearTimeout(id)
      remaining.current = Math.max(0, remaining.current - (performance.now() - started))
    }
  }, [paused, total, item.version, item.id])

  const { color, bg } = TONE[item.tone]
  const assertive = item.tone === 'error' || item.tone === 'warning'

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (Math.abs(info.offset.x) > 80 || Math.abs(info.velocity.x) > 600) toast.dismiss(item.id)
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.15 } }}
      drag="x"
      dragSnapToOrigin
      dragElastic={0.5}
      dragDirectionLock
      onDragEnd={onDragEnd}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onPointerDown={() => setHeld(true)}
      onPointerUp={() => setHeld(false)}
      onPointerCancel={() => setHeld(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={() => setFocused(false)}
      role={assertive ? 'alert' : 'status'}
      aria-atomic="true"
      className="pointer-events-auto relative w-full touch-pan-y overflow-hidden rounded-2xl p-3.5 pr-2 shadow-xl sm:w-[24rem]"
      style={{ background: bg, border: `1px solid ${color}`, backdropFilter: 'none' }}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 shrink-0" style={{ color }}>
          <ToneIcon tone={item.tone} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-pretty text-sm font-semibold leading-snug">{item.title}</p>
          {item.body && (
            <p className="mt-0.5 text-pretty text-sm leading-snug" style={{ color: 'var(--ink-2)' }}>
              {item.body}
            </p>
          )}
          {item.hash && (
            <div className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
              <ShortHex value={item.hash} kind="tx" />
            </div>
          )}
          {item.actions && item.actions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {item.actions.map((action, i) =>
                action.href ? (
                  <a
                    key={action.label}
                    className={`${i === 0 ? 'btn-primary' : 'btn-ghost'} !min-h-[44px] !w-auto px-4 text-sm`}
                    href={action.href}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {action.label}
                  </a>
                ) : (
                  <button key={action.label} className={`${i === 0 ? 'btn-primary' : 'btn-ghost'} !min-h-[44px] !w-auto px-4 text-sm`} onClick={action.onClick}>
                    {action.label}
                  </button>
                ),
              )}
            </div>
          )}
        </div>
        <button
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl"
          style={{ color: 'var(--muted)' }}
          onClick={() => toast.dismiss(item.id)}
          aria-label={t('toast.close')}
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      {total !== null && (
        <span
          key={`${item.id}-${item.version}-${total}`}
          className="toast-bar absolute inset-x-0 bottom-0 h-1"
          style={{ background: color, opacity: 0.55, animationDuration: `${total}ms`, animationPlayState: paused ? 'paused' : 'running' }}
          aria-hidden
        />
      )}
    </motion.div>
  )
}

/** The notification stack: at the top of the screen, newest first, at most three. */
export function ToastRegion() {
  const { items } = useToasts()
  const { t } = useI18n()
  return (
    <section
      aria-label={t('toast.region')}
      className="pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-stretch gap-2 px-3 sm:items-end sm:px-4"
      style={{ top: 'calc(2.75rem + env(safe-area-inset-top))' }}
    >
      <AnimatePresence initial={false}>
        {items.map((item) => (
          <ToastCard key={item.id} item={item} />
        ))}
      </AnimatePresence>
    </section>
  )
}
