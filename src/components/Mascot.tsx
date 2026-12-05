import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import { useMascot, type MascotContext } from '@/hooks/useMascot'
import { useI18n } from '@/i18n'
import type { MascotSituation } from '@/lib/mascot'

/** A small piggy bank drawn in SVG. Sparkles show up for a milestone. */
export function PigIcon({ happy = false, className = 'size-12' }: { happy?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden focusable="false">
      <ellipse cx="32" cy="58" rx="16" ry="3" fill="rgba(0,0,0,0.18)" />
      <path d="M14 22 L10 9 L24 16 Z" fill="#F472B6" />
      <path d="M50 22 L54 9 L40 16 Z" fill="#F472B6" />
      <ellipse cx="32" cy="36" rx="25" ry="21" fill="#F9A8D4" />
      <rect x="25" y="14" width="14" height="4" rx="2" fill="#BE185D" />
      <ellipse cx="32" cy="41" rx="10" ry="7.5" fill="#F472B6" />
      <circle cx="28" cy="41" r="1.8" fill="#9D174D" />
      <circle cx="36" cy="41" r="1.8" fill="#9D174D" />
      <circle cx="21" cy="31" r="2.6" fill="#1F2937" />
      <circle cx="43" cy="31" r="2.6" fill="#1F2937" />
      <circle cx="20.2" cy="30.2" r="0.9" fill="#fff" />
      <circle cx="42.2" cy="30.2" r="0.9" fill="#fff" />
      <path d="M26 49 Q32 54 38 49" fill="none" stroke="#9D174D" strokeWidth="1.6" strokeLinecap="round" />
      {happy && (
        <>
          <path d="M56 8 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6 z" fill="#FBBF24" />
          <path d="M6 18 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2 z" fill="#FBBF24" />
        </>
      )}
    </svg>
  )
}

/** The mascot's note, shown at the top of the page for a few seconds. It can be closed, and turned off in Settings. */
export function Mascot({ context }: { context: MascotContext }) {
  const { t } = useI18n()
  const reduced = useReducedMotion()
  const { message, dismiss } = useMascot(context)
  const happy = (message?.situation satisfies MascotSituation | undefined) === 'milestone'

  return (
    <div role="status" aria-live="polite" aria-atomic="true">
      <AnimatePresence initial={false}>
        {message && (
          <motion.div
            key={message.text}
            initial={reduced ? false : { opacity: 0, height: 0, y: -6 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: reduced ? 0 : 0.25 }}
            className="overflow-hidden"
          >
            <div className="mb-4 flex items-center gap-3 rounded-2xl p-3" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <span className="mascot-wiggle shrink-0">
                <PigIcon happy={happy} />
              </span>
              <p className="min-w-0 flex-1 text-pretty text-sm font-medium leading-snug">{message.text}</p>
              <button type="button" onClick={dismiss} aria-label={t('mascot.close')} className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl" style={{ color: 'var(--muted)' }}>
                <X className="size-4" aria-hidden />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
