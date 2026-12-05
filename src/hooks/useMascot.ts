import { useCallback, useEffect, useRef, useState } from 'react'
import { useI18n } from '@/i18n'
import { afterSpeaking, chooseSpontaneous, fillHours, loadState, onMascot, pickTemplate, reactionAllowed, saveState, type MascotSituation } from '@/lib/mascot'
import { useMascotPrefs } from '@/lib/prefs'

/** What the mascot may know about the day: only timing, never amounts, notes or addresses. */
export interface MascotContext {
  /** When today's turn ends (unix seconds), or null when there is no live plan. */
  dayEndsAt: number | null
  /** Today's turn is finished. */
  doneToday: boolean
}

export interface MascotMessage {
  text: string
  situation: MascotSituation
}

const SHOW_MS = 12_000
const FIRST_LOOK_MS = 4_000
const CHECK_MS = 60_000

const hoursLeft = (ctx: MascotContext, now: number): number | null => (ctx.dayEndsAt === null ? null : (ctx.dayEndsAt * 1000 - now) / 3_600_000)

/** The piggy-bank mascot's current note. Does nothing at all while it is switched off. */
export function useMascot(context: MascotContext) {
  const { lang } = useI18n()
  const prefs = useMascotPrefs()
  const [message, setMessage] = useState<MascotMessage | null>(null)
  const latest = useRef({ context, lang, prefs })
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    latest.current = { context, lang, prefs }
  })

  const dismiss = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current)
    hideTimer.current = null
    setMessage(null)
  }, [])

  const speak = useCallback((situation: MascotSituation, remember: boolean) => {
    const { context: ctx, lang: l, prefs: p } = latest.current
    const state = loadState()
    const template = pickTemplate({ situation, tone: p.tone, lang: l, random: Math.random, avoid: state.lastText })
    const text = fillHours(template, Math.ceil(hoursLeft(ctx, Date.now()) ?? 1))
    if (remember) saveState(afterSpeaking(state, situation, template, Date.now()))
    setMessage({ text, situation })
    if (hideTimer.current) clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => setMessage(null), SHOW_MS)
  }, [])

  useEffect(() => {
    if (!prefs.enabled) return
    const stopListening = onMascot((event) => {
      const p = latest.current.prefs
      if (event === 'preview') return speak(PREVIEW_SITUATIONS[Math.floor(Math.random() * PREVIEW_SITUATIONS.length)], false)
      if (reactionAllowed(event, p.frequency)) speak(event, true)
    })
    const check = () => {
      const { context: ctx, prefs: p } = latest.current
      const now = Date.now()
      const situation = chooseSpontaneous({ now, frequency: p.frequency, hoursLeft: hoursLeft(ctx, now), doneToday: ctx.doneToday }, loadState())
      if (situation) speak(situation, true)
    }
    const first = setTimeout(check, FIRST_LOOK_MS)
    const every = setInterval(check, CHECK_MS)
    return () => {
      stopListening()
      clearTimeout(first)
      clearInterval(every)
      if (hideTimer.current) clearTimeout(hideTimer.current)
      hideTimer.current = null
      setMessage(null)
    }
  }, [prefs.enabled, speak])

  return { message: prefs.enabled ? message : null, dismiss }
}

const PREVIEW_SITUATIONS: MascotSituation[] = ['milestone', 'deadline', 'done', 'idle']
