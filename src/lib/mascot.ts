/**
 * The piggy-bank mascot: short, friendly notes chosen from a fixed set of sentences kept in the app.
 * Phase 1 uses no outside service. The mascot only ever sees which kind of moment it is (a milestone,
 * a withdrawal, hours left today). It never reads names, notes, addresses or amounts, and it only
 * encourages: no investment or financial advice.
 */
export type MascotTone = 'fun' | 'serious' | 'minimal'
export type MascotFrequency = 'often' | 'normal' | 'rare'
export type MascotLang = 'vi' | 'en'
/** milestone and withdraw are reactions to something you just did; the rest are chosen by the clock. */
export type MascotSituation = 'milestone' | 'withdraw' | 'deadline' | 'done' | 'idle'

export const MASCOT_TONES: readonly MascotTone[] = ['fun', 'serious', 'minimal']
export const MASCOT_FREQUENCIES: readonly MascotFrequency[] = ['often', 'normal', 'rare']

type Pool = Record<MascotSituation, Record<MascotTone, readonly string[]>>

/** Every sentence is at most two short sentences. `{n}` is the only blank: a number of hours. */
export const MESSAGES: Record<MascotLang, Pool> = {
  vi: {
    milestone: {
      fun: ['Tuyệt vời! Heo đất vừa béo thêm một chút nhờ bạn đó.', 'Ting ting! Bạn vừa chạm một cột mốc mới, heo đất nhảy cẫng lên rồi.', 'Giỏi quá! Cột mốc này xứng đáng một tràng pháo tay.', 'Heo đất xin phép ăn mừng một chút: bạn làm được rồi!'],
      serious: ['Chúc mừng bạn đã đạt một cột mốc mới.', 'Bạn đang đi đều và đúng hướng. Chúc mừng cột mốc này.', 'Một cột mốc đáng ghi nhận. Chúc mừng bạn.'],
      minimal: ['Chúc mừng, bạn đạt cột mốc mới.', 'Cột mốc mới. Làm tốt lắm.'],
    },
    withdraw: {
      fun: ['Heo đất nhẹ bụng một chút nhưng vẫn vui. Tiền của bạn mà!', 'Rút xong rồi à? Heo đất không dỗi đâu, chỉ hơi nhẹ bụng thôi.', 'Có rút, có gửi: heo đất luôn chờ bạn quay lại.'],
      serious: ['Bạn đã rút tiền xong. Tiền của bạn, bạn toàn quyền quyết định.', 'Giao dịch rút đã hoàn tất. Khi nào muốn gửi lại, mình luôn ở đây.'],
      minimal: ['Đã rút xong.', 'Rút tiền hoàn tất.'],
    },
    deadline: {
      fun: ['Còn khoảng {n} giờ nữa là hết ngày, heo đất đang đói đây.', 'Ê, khoảng {n} giờ nữa là qua ngày mới. Ghé thăm heo đất một chút nhé?', 'Heo đất ngó đồng hồ hoài: còn khoảng {n} giờ thôi.'],
      serious: ['Nhắc nhẹ: còn khoảng {n} giờ để hoàn thành lượt hôm nay.', 'Hôm nay còn khoảng {n} giờ. Bạn nhớ ghé qua nhé.'],
      minimal: ['Còn khoảng {n} giờ trong hôm nay.', 'Nhắc nhẹ: còn {n} giờ.'],
    },
    done: {
      fun: ['Hôm nay bạn xong rồi, heo đất no bụng đi ngủ đây.', 'Xong lượt hôm nay. Heo đất tặng bạn một cái ôm tròn tròn.', 'Heo đất vỗ bụng khen bạn: hôm nay làm tốt lắm!'],
      serious: ['Bạn đã hoàn thành lượt hôm nay. Hẹn gặp lại ngày mai.', 'Hôm nay đã xong. Chúc bạn một ngày tốt lành.'],
      minimal: ['Hôm nay đã xong.', 'Xong lượt hôm nay.'],
    },
    idle: {
      fun: ['Từng chút một thôi, heo đất tin bạn.', 'Heo đất ngửi thấy mùi kiên trì từ bạn rồi đó.', 'Góp gió thành bão, góp xu thành heo béo.'],
      serious: ['Đều đặn mỗi ngày là cách tốt để giữ thói quen.', 'Mỗi bước nhỏ hôm nay là một bước gần mục tiêu hơn.'],
      minimal: ['Chúc bạn một ngày tốt lành.', 'Mình luôn ở đây nếu bạn cần.'],
    },
  },
  en: {
    milestone: {
      fun: ['Amazing! The piggy just got a little rounder thanks to you.', 'Ting ting! You hit a new milestone and the piggy is jumping for joy.', 'Great job! This milestone deserves a round of applause.', 'The piggy is allowed one small celebration: you did it!'],
      serious: ['Congratulations on reaching a new milestone.', 'You are steady and on track. Congratulations on this milestone.', 'A milestone worth noting. Well done.'],
      minimal: ['Congrats, new milestone.', 'New milestone. Well done.'],
    },
    withdraw: {
      fun: ['The piggy feels a bit lighter but still happy. It is your money!', 'Withdrew already? The piggy is not sulking, just a little lighter.', 'Some out, some in: the piggy will always be here when you come back.'],
      serious: ['Your withdrawal is done. It is your money and your decision.', 'The withdrawal is complete. Whenever you want to save again, I am here.'],
      minimal: ['Withdrawal done.', 'Withdrawal complete.'],
    },
    deadline: {
      fun: ['About {n} hours left today, and the piggy is getting hungry.', 'Psst, about {n} hours until a new day. Want to visit the piggy?', 'The piggy keeps staring at the clock: only about {n} hours left.'],
      serious: ['Gentle reminder: about {n} hours left to finish today.', 'About {n} hours left today. Please drop by.'],
      minimal: ['About {n} hours left today.', 'Reminder: {n} hours left.'],
    },
    done: {
      fun: ['You are done for today, and the piggy is full and heading to bed.', 'Today is done. The piggy sends you a big round hug.', 'The piggy pats its belly: great work today!'],
      serious: ['You have finished today. See you tomorrow.', 'Today is done. Have a good day.'],
      minimal: ['Done for today.', 'Today is complete.'],
    },
    idle: {
      fun: ['One small step at a time, the piggy believes in you.', 'The piggy can smell your persistence from here.', 'Little by little, the piggy grows round.'],
      serious: ['Showing up every day is a good way to keep a habit.', 'Every small step today brings the goal closer.'],
      minimal: ['Have a good day.', 'I am here if you need me.'],
    },
  },
}

/** Picks a sentence template for the moment, never the same one as last time when there is a choice. */
export function pickTemplate(input: { situation: MascotSituation; tone: MascotTone; lang: MascotLang; random: () => number; avoid?: string }): string {
  const pool = MESSAGES[input.lang][input.situation][input.tone]
  const options = pool.length > 1 && input.avoid ? pool.filter((m) => m !== input.avoid) : pool
  const index = Math.min(options.length - 1, Math.floor(input.random() * options.length))
  return options[Math.max(0, index)]
}

/** Puts the number of hours into a template. */
export const fillHours = (template: string, hours: number | undefined): string => template.replace('{n}', String(Math.max(1, Math.round(hours ?? 1))))

/** A finished sentence for the moment. */
export function pickMessage(input: { situation: MascotSituation; tone: MascotTone; lang: MascotLang; random: () => number; avoid?: string; hours?: number }): string {
  return fillHours(pickTemplate(input), input.hours)
}

/* ---------------------------------------------------------------- when to speak */

export interface MascotState {
  /** When the mascot last spoke (ms). */
  lastAt: number
  /** The last sentence template, to avoid repeating it. */
  lastText: string
  /** Last time each kind of moment was spoken (ms). */
  at: Partial<Record<MascotSituation, number>>
  /** The day (local date) on which a once-a-day moment last spoke. */
  day: Partial<Record<MascotSituation, string>>
}

export const EMPTY_STATE: MascotState = { lastAt: 0, lastText: '', at: {}, day: {} }

const HOUR = 3_600_000
/** Never two notes closer than this, so nothing stacks up. */
export const MIN_GAP_MS = 20_000
/** How close to the end of the day the deadline note may appear. */
export const DEADLINE_HOURS: Record<MascotFrequency, number> = { often: 6, normal: 3, rare: 1 }
/** The shortest time between two general encouragements. */
export const IDLE_GAP_MS: Record<MascotFrequency, number> = { often: 4 * HOUR, normal: 24 * HOUR, rare: 72 * HOUR }

export const dayKey = (ms: number): string => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export interface Moment {
  now: number
  frequency: MascotFrequency
  /** Whole and fractional hours left before the day's deposit turn ends, or null when there is no live plan. */
  hoursLeft: number | null
  /** Today's turn is already finished. */
  doneToday: boolean
}

/** A reaction to something you just did. Rare mode stays quiet about withdrawals; milestones always get a note. */
export function reactionAllowed(situation: 'milestone' | 'withdraw', frequency: MascotFrequency): boolean {
  return situation === 'milestone' || frequency !== 'rare'
}

/** The moment the clock picks, if any: deadline first, then "done for today", then a general word. */
export function chooseSpontaneous(moment: Moment, state: MascotState): MascotSituation | null {
  const { now, frequency, hoursLeft, doneToday } = moment
  if (now - state.lastAt < MIN_GAP_MS) return null
  const today = dayKey(now)
  if (!doneToday && hoursLeft !== null && hoursLeft > 0 && hoursLeft <= DEADLINE_HOURS[frequency] && state.day.deadline !== today) return 'deadline'
  if (doneToday && frequency !== 'rare' && state.day.done !== today) return 'done'
  // Any earlier note counts toward the spacing, so a general word never follows right after another note.
  const quietFor = now - Math.max(state.at.idle ?? 0, state.lastAt)
  if (quietFor >= IDLE_GAP_MS[frequency] && !(hoursLeft !== null && hoursLeft > 0 && hoursLeft <= DEADLINE_HOURS[frequency])) return 'idle'
  return null
}

/** The state after the mascot spoke. */
export function afterSpeaking(state: MascotState, situation: MascotSituation, text: string, now: number): MascotState {
  return { lastAt: now, lastText: text, at: { ...state.at, [situation]: now }, day: { ...state.day, [situation]: dayKey(now) } }
}

const STATE_KEY = 'lucky365-mascot-state'

export function loadState(store: Pick<Storage, 'getItem'> = localStorage): MascotState {
  try {
    const raw = JSON.parse(store.getItem(STATE_KEY) ?? 'null') as Partial<MascotState> | null
    if (!raw || typeof raw !== 'object') return EMPTY_STATE
    return {
      lastAt: typeof raw.lastAt === 'number' ? raw.lastAt : 0,
      lastText: typeof raw.lastText === 'string' ? raw.lastText : '',
      at: raw.at && typeof raw.at === 'object' ? raw.at : {},
      day: raw.day && typeof raw.day === 'object' ? raw.day : {},
    }
  } catch {
    return EMPTY_STATE
  }
}

export function saveState(state: MascotState, store: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    store.setItem(STATE_KEY, JSON.stringify(state))
  } catch {
    /* storage unavailable */
  }
}

/* ---------------------------------------------------------------- moments reported by the rest of the app */

export type MascotEvent = 'milestone' | 'withdraw' | 'preview'
type Listener = (event: MascotEvent) => void
const listeners = new Set<Listener>()

/** Tells the mascot something happened. It carries no data: no amount, no note, no address. */
export function emitMascot(event: MascotEvent): void {
  for (const listener of listeners) listener(event)
}

/** Passes a transaction result through, and lets the mascot know when money was taken out. No amount and no note are sent. */
export function announceWithdrawal(ok: boolean): boolean {
  if (ok) emitMascot('withdraw')
  return ok
}

export function onMascot(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
