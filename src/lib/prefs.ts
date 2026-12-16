import { effectiveCollapsed, nextAutoCollapsed, parseSidebarChoice, sidebarChoiceValue, type SidebarChoice } from '@/lib/sidebar'
import { useSyncExternalStore } from 'react'
import { MASCOT_FREQUENCIES, MASCOT_TONES, type MascotFrequency, type MascotTone } from '@/lib/mascot'

const PIN_KEY = 'lucky365-pin-free'
const listeners = new Set<() => void>()

function readPinned(): boolean {
  try {
    return localStorage.getItem(PIN_KEY) === '1'
  } catch {
    return false
  }
}

let pinned = readPinned()

export function setPinnedFree(next: boolean): void {
  pinned = next
  try {
    localStorage.setItem(PIN_KEY, next ? '1' : '0')
  } catch {
    /* storage unavailable */
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Whether the splurge wallet is shown on the main screen instead of inside Settings. */
export function usePinnedFree(): { pinned: boolean; setPinned: (next: boolean) => void } {
  const value = useSyncExternalStore(subscribe, () => pinned)
  return { pinned: value, setPinned: setPinnedFree }
}

const SHOW_MAIN_KEY = 'lucky365-show-main'

function readShowMain(): boolean {
  try {
    return localStorage.getItem(SHOW_MAIN_KEY) !== '0'
  } catch {
    return true
  }
}

let showMain = readShowMain()

export function setShowMain(next: boolean): void {
  showMain = next
  try {
    localStorage.setItem(SHOW_MAIN_KEY, next ? '1' : '0')
  } catch {
    /* storage unavailable */
  }
  for (const listener of listeners) listener()
}

/** Whether the 365-day savings screen is on the main screen (true) or tucked into Settings (false). */
export function useShowMain(): { showMain: boolean; setShowMain: (next: boolean) => void } {
  const value = useSyncExternalStore(subscribe, () => showMain)
  return { showMain: value, setShowMain }
}

export type AmountCurrency = 'USDC' | 'VND'
const CURRENCY_KEY = 'lucky365-amount-currency'

function readCurrency(): AmountCurrency {
  try {
    return localStorage.getItem(CURRENCY_KEY) === 'VND' ? 'VND' : 'USDC'
  } catch {
    return 'USDC'
  }
}

let currency: AmountCurrency = readCurrency()

export function setAmountCurrency(next: AmountCurrency): void {
  currency = next
  try {
    localStorage.setItem(CURRENCY_KEY, next)
  } catch {
    /* storage unavailable */
  }
  for (const listener of listeners) listener()
}

/** Which currency you type deposit and withdrawal amounts in (USDC or VND). */
export function useAmountCurrency(): { currency: AmountCurrency; setCurrency: (next: AmountCurrency) => void } {
  const value = useSyncExternalStore(subscribe, () => currency)
  return { currency: value, setCurrency: setAmountCurrency }
}

const REMINDER_KEY = 'lucky365-daily-reminder'

function readReminder(): boolean {
  try {
    return localStorage.getItem(REMINDER_KEY) === '1'
  } catch {
    return false
  }
}

let reminder = readReminder()

export function setDailyReminder(next: boolean): void {
  reminder = next
  try {
    localStorage.setItem(REMINDER_KEY, next ? '1' : '0')
  } catch {
    /* storage unavailable */
  }
  for (const listener of listeners) listener()
}

/** Whether you want an alert each day when your draw turn is back. */
export function useDailyReminder(): { reminder: boolean; setReminder: (next: boolean) => void } {
  const value = useSyncExternalStore(subscribe, () => reminder)
  return { reminder: value, setReminder: setDailyReminder }
}

/* ---------- hide balances (eye button) ---------- */

const HIDE_KEY = 'lucky365-hide-balance'

function readHidden(): boolean {
  try {
    return localStorage.getItem(HIDE_KEY) === '1'
  } catch {
    return false
  }
}

let hiddenBalance = readHidden()

export function setHiddenBalance(next: boolean): void {
  hiddenBalance = next
  try {
    localStorage.setItem(HIDE_KEY, next ? '1' : '0')
  } catch {
    /* storage unavailable */
  }
  for (const listener of listeners) listener()
}

/** Whether balances are masked with dots. One switch for the whole app. */
export function useHideBalance(): { hidden: boolean; toggle: () => void } {
  const hidden = useSyncExternalStore(subscribe, () => hiddenBalance)
  return { hidden, toggle: () => setHiddenBalance(!hiddenBalance) }
}

export const MASKED = '••••••'

/* ---------- first-run guide ---------- */

const TOUR_KEY = 'lucky365-tour-seen'

function readTourSeen(): boolean {
  try {
    return localStorage.getItem(TOUR_KEY) === '1'
  } catch {
    return false
  }
}

let tourOpen = !readTourSeen()

export function startTour(): void {
  tourOpen = true
  for (const listener of listeners) listener()
}

export function finishTour(): void {
  tourOpen = false
  try {
    localStorage.setItem(TOUR_KEY, '1')
  } catch {
    /* storage unavailable */
  }
  for (const listener of listeners) listener()
}

/** The first-run guide opens by itself once, and can be replayed from Settings. */
export function useTour(): { open: boolean; start: () => void; finish: () => void } {
  const open = useSyncExternalStore(subscribe, () => tourOpen)
  return { open, start: startTour, finish: finishTour }
}

/* ---------- monthly goal for the splurge wallet (in VND) ---------- */

const LONG_TOASTS_KEY = 'lucky365-long-toasts'

function readLongToasts(): boolean {
  try {
    return localStorage.getItem(LONG_TOASTS_KEY) === '1'
  } catch {
    return false
  }
}

let longToasts = readLongToasts()

export function setLongToasts(next: boolean): void {
  longToasts = next
  try {
    localStorage.setItem(LONG_TOASTS_KEY, next ? '1' : '0')
  } catch {
    /* storage unavailable */
  }
  for (const listener of listeners) listener()
}

/** "Keep notifications longer": every auto-dismiss time is doubled. */
export function useLongToasts(): { longer: boolean; setLonger: (next: boolean) => void } {
  const longer = useSyncExternalStore(subscribe, () => longToasts)
  return { longer, setLonger: setLongToasts }
}

/* ---------- hide myself from the leaderboard (this browser only) ---------- */

const hideBoardKey = (address: string): string => `lucky365-hide-board:${address.toLowerCase()}`

function readHideBoard(address: string | undefined): boolean {
  if (!address) return false
  try {
    return localStorage.getItem(hideBoardKey(address)) === '1'
  } catch {
    return false
  }
}

export function setHideFromBoard(address: string, next: boolean): void {
  try {
    if (next) localStorage.setItem(hideBoardKey(address), '1')
    else localStorage.removeItem(hideBoardKey(address))
  } catch {
    /* storage unavailable */
  }
  for (const listener of listeners) listener()
}

/** Whether you chose to hide your own address from the leaderboard on this device. Display only. */
export function useHideFromBoard(address: string | undefined): { hidden: boolean; setHidden: (next: boolean) => void } {
  const hidden = useSyncExternalStore(subscribe, () => readHideBoard(address))
  return { hidden, setHidden: (next) => address && setHideFromBoard(address, next) }
}

/* ---------- wheel sound ---------- */

const WHEEL_SOUND_KEY = 'lucky365-wheel-sound'

function readWheelSound(): boolean {
  try {
    return localStorage.getItem(WHEEL_SOUND_KEY) !== '0'
  } catch {
    return true
  }
}

let wheelSound = readWheelSound()

export function setWheelSound(next: boolean): void {
  wheelSound = next
  try {
    localStorage.setItem(WHEEL_SOUND_KEY, next ? '1' : '0')
  } catch {
    /* storage unavailable */
  }
  for (const listener of listeners) listener()
}

/** Whether the wheel plays sounds (on by default). */
export function useWheelSound(): { on: boolean; toggle: () => void } {
  const on = useSyncExternalStore(subscribe, () => wheelSound)
  return { on, toggle: () => setWheelSound(!wheelSound) }
}

/* ---------- sidebar collapsed (desktop) ---------- */

const SIDEBAR_KEY = 'lucky365-sidebar-collapsed'

function readSidebarChoice(): SidebarChoice {
  try {
    return parseSidebarChoice(localStorage.getItem(SIDEBAR_KEY))
  } catch {
    return 'auto'
  }
}

let sidebarChoice = readSidebarChoice()
// What the window size alone would do. It starts from the width the page opens at, then follows resizes with a small gap
// between the two limits so it never flickers.
let sidebarAuto = typeof window !== 'undefined' ? nextAutoCollapsed(false, window.innerWidth) : false

const sidebarEffective = (): boolean => effectiveCollapsed(sidebarChoice, sidebarAuto)

if (typeof window !== 'undefined') {
  let frame = 0
  window.addEventListener('resize', () => {
    if (frame) return
    frame = window.requestAnimationFrame(() => {
      frame = 0
      const next = nextAutoCollapsed(sidebarAuto, window.innerWidth)
      if (next === sidebarAuto) return
      sidebarAuto = next
      for (const listener of listeners) listener()
    })
  })
}

/** Folds or opens the sidebar by hand. Putting it back where the window size would have put it clears your choice (automatic again). */
export function setSidebarCollapsed(next: boolean): void {
  sidebarChoice = next === sidebarAuto ? 'auto' : next ? 'collapsed' : 'expanded'
  try {
    if (sidebarChoice === 'auto') localStorage.removeItem(SIDEBAR_KEY)
    else localStorage.setItem(SIDEBAR_KEY, sidebarChoiceValue(sidebarChoice))
  } catch {
    /* storage unavailable */
  }
  for (const listener of listeners) listener()
}

/** Whether the desktop sidebar is folded to a column of icons: your choice if you made one, otherwise the window size decides. */
export function useSidebarCollapsed(): { collapsed: boolean; automatic: boolean; toggle: () => void } {
  const collapsed = useSyncExternalStore(subscribe, sidebarEffective)
  const automatic = useSyncExternalStore(subscribe, () => sidebarChoice === 'auto')
  return { collapsed, automatic, toggle: () => setSidebarCollapsed(!sidebarEffective()) }
}

/* ---------- piggy-bank mascot ---------- */

export interface MascotPrefs {
  enabled: boolean
  tone: MascotTone
  frequency: MascotFrequency
}

const MASCOT_KEY = 'lucky365-mascot-prefs'
const MASCOT_DEFAULT: MascotPrefs = { enabled: false, tone: 'fun', frequency: 'normal' }

function readMascot(): MascotPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(MASCOT_KEY) ?? 'null') as Partial<MascotPrefs> | null
    if (!raw || typeof raw !== 'object') return MASCOT_DEFAULT
    return {
      enabled: raw.enabled === true,
      tone: MASCOT_TONES.includes(raw.tone as MascotTone) ? (raw.tone as MascotTone) : MASCOT_DEFAULT.tone,
      frequency: MASCOT_FREQUENCIES.includes(raw.frequency as MascotFrequency) ? (raw.frequency as MascotFrequency) : MASCOT_DEFAULT.frequency,
    }
  } catch {
    return MASCOT_DEFAULT
  }
}

let mascotPrefs = readMascot()

export function setMascotPrefs(patch: Partial<MascotPrefs>): void {
  mascotPrefs = { ...mascotPrefs, ...patch }
  try {
    localStorage.setItem(MASCOT_KEY, JSON.stringify(mascotPrefs))
  } catch {
    /* storage unavailable */
  }
  for (const listener of listeners) listener()
}

/** The mascot's switch, tone and how often it speaks. Off by default: it only appears once the user turns it on in Settings. */
export function useMascotPrefs(): MascotPrefs & { set: (patch: Partial<MascotPrefs>) => void } {
  const value = useSyncExternalStore(subscribe, () => mascotPrefs)
  return { ...value, set: setMascotPrefs }
}
