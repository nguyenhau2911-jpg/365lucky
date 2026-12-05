import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Coins, Dices, ExternalLink, FlaskConical, Wallet, type LucideIcon } from 'lucide-react'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { FAUCET_URL } from '@/lib/links'
import { useTour } from '@/lib/prefs'

interface Step {
  icon: LucideIcon
  title: MessageKey
  body: MessageKey
  faucet?: boolean
}

const STEPS: readonly Step[] = [
  { icon: Wallet, title: 'tour.wallet.title', body: 'tour.wallet.body' },
  { icon: FlaskConical, title: 'tour.testnet.title', body: 'tour.testnet.body' },
  { icon: Coins, title: 'tour.usdc.title', body: 'tour.usdc.body', faucet: true },
  { icon: Dices, title: 'tour.draw.title', body: 'tour.draw.body' },
]

/** Four short screens the first time you open the app. Replay them from Settings. */
export function Onboarding() {
  const { open, finish } = useTour()
  const { t } = useI18n()
  const [index, setIndex] = useState(0)
  const nextRef = useRef<HTMLButtonElement>(null)

  const last = index === STEPS.length - 1
  const step = STEPS[index]
  const Icon = step.icon

  // Keep focus on the main button and let Escape skip the guide.
  useEffect(() => {
    if (!open) return
    nextRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, index, finish])

  const close = () => {
    setIndex(0)
    finish()
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-4 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="tour-title"
            className="card w-full max-w-md p-6"
            style={{ background: 'var(--sheet)' }}
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
          >
            <div className="flex items-center justify-between">
              <span className="label tabular-nums">{t('tour.step', { n: index + 1, total: STEPS.length })}</span>
              {!last && (
                <button type="button" className="min-h-[44px] px-2 text-sm font-semibold" style={{ color: 'var(--muted)' }} onClick={close}>
                  {t('tour.skip')}
                </button>
              )}
            </div>

            <AnimatePresence mode="wait">
              <motion.div key={index} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.18 }}>
                <span className="mt-3 flex size-16 items-center justify-center rounded-2xl" style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}>
                  <Icon className="size-8" aria-hidden />
                </span>
                <h2 id="tour-title" className="display mt-4 text-balance text-2xl font-bold">
                  {t(step.title)}
                </h2>
                <p className="mt-2 text-pretty text-sm" style={{ color: 'var(--ink-2)' }}>
                  {t(step.body)}
                </p>
                {step.faucet && (
                  <a className="btn-ghost mt-4 !w-auto" href={FAUCET_URL} target="_blank" rel="noopener noreferrer">
                    {t('tx.getUsdc')} <ExternalLink className="size-3.5" />
                  </a>
                )}
              </motion.div>
            </AnimatePresence>

            <div className="mt-6 flex items-center justify-center gap-1.5" aria-hidden>
              {STEPS.map((_, i) => (
                <span key={i} className="h-1.5 rounded-full transition-all" style={{ width: i === index ? 20 : 6, background: i === index ? 'var(--accent)' : 'var(--surface-muted)' }} />
              ))}
            </div>

            <div className="mt-5 grid grid-cols-[auto_1fr] gap-2">
              <button type="button" className="btn-ghost" disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>
                {t('tour.back')}
              </button>
              <button ref={nextRef} type="button" className="btn-primary" onClick={() => (last ? close() : setIndex((i) => i + 1))}>
                {last ? t('tour.done') : t('tour.next')}
              </button>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
