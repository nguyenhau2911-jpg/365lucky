import { useSyncExternalStore } from 'react'
import type { Hex } from 'viem'

/**
 * One notification system for the whole app.
 *
 * - Success: 6 s. Milestones, long text, or a link/button: 10 s. Minor notes (like "copied"): 3 s.
 * - Loading ("processing") stays until it is replaced by a result.
 * - Errors and warnings that need action stay until closed or resolved, with action buttons.
 * - At most 3 are shown; a new one pushes older ones down. Everything shown is also kept in a history.
 */
export type ToastTone = 'success' | 'info' | 'warning' | 'error' | 'loading'
/** milestone and minor only change how long a success lingers. */
export type ToastKind = 'normal' | 'milestone' | 'minor'

export interface ToastAction {
  label: string
  onClick?: () => void
  href?: string
}

export interface ToastInput {
  /** Reuse an id to update a notification in place (for example processing, then success). */
  id?: string
  tone: ToastTone
  kind?: ToastKind
  title: string
  body?: string
  hash?: Hex
  actions?: ToastAction[]
}

export interface ToastItem extends Omit<ToastInput, 'id'> {
  id: string
  /** Changes every time the toast is updated, so timers restart. */
  version: number
  /** Auto-dismiss time in ms before the "longer" setting; null stays until closed. */
  duration: number | null
}

export interface HistoryEntry {
  key: string
  tone: ToastTone
  title: string
  body?: string
  hash?: Hex
  at: number
}

export const MAX_VISIBLE = 3
const MAX_HISTORY = 30
const HISTORY_KEY = 'lucky365-toast-history'

interface State {
  items: ToastItem[]
  history: HistoryEntry[]
  unread: number
}

function loadHistory(): HistoryEntry[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]')
    return Array.isArray(parsed) ? (parsed as HistoryEntry[]).slice(0, MAX_HISTORY) : []
  } catch {
    return []
  }
}

let state: State = { items: [], history: loadHistory(), unread: 0 }
const listeners = new Set<() => void>()
let counter = 0

function emit(next: State): void {
  state = next
  for (const listener of listeners) listener()
}

function saveHistory(history: HistoryEntry[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history))
  } catch {
    /* storage unavailable */
  }
}

/** How long a toast lingers before it closes by itself. null = until closed or replaced. */
export function autoDuration(input: ToastInput): number | null {
  if (input.tone === 'loading' || input.tone === 'error' || input.tone === 'warning') return null
  if (input.kind === 'minor') return 3_000
  if (input.kind === 'milestone') return 10_000
  const long = (input.title.length + (input.body?.length ?? 0)) > 90 || Boolean(input.actions?.length) || Boolean(input.hash)
  return long ? 10_000 : 6_000
}

function show(input: ToastInput): string {
  const id = input.id ?? `toast-${++counter}`
  const existing = state.items.find((t) => t.id === id)
  const item: ToastItem = {
    ...input,
    id,
    version: (existing?.version ?? 0) + 1,
    duration: autoDuration(input),
  }

  let items: ToastItem[]
  if (existing) {
    items = state.items.map((t) => (t.id === id ? item : t))
  } else {
    items = [item, ...state.items]
    // A fourth toast pushes the oldest one out of view. In-flight "processing" toasts go last.
    while (items.length > MAX_VISIBLE) {
      const evict = [...items].reverse().find((t) => t.tone !== 'loading') ?? items[items.length - 1]
      items = items.filter((t) => t.id !== evict.id)
    }
  }

  // Results (not "processing") are kept in the history.
  let history = state.history
  let unread = state.unread
  if (input.tone !== 'loading') {
    history = [{ key: `${id}-${item.version}`, tone: input.tone, title: input.title, body: input.body, hash: input.hash, at: Date.now() }, ...history].slice(
      0,
      MAX_HISTORY,
    )
    unread += 1
    saveHistory(history)
  }
  emit({ items, history, unread })
  return id
}

function dismiss(id: string): void {
  if (!state.items.some((t) => t.id === id)) return
  emit({ ...state, items: state.items.filter((t) => t.id !== id) })
}

function markRead(): void {
  if (state.unread !== 0) emit({ ...state, unread: 0 })
}

function clearHistory(): void {
  saveHistory([])
  emit({ ...state, history: [], unread: 0 })
}

export const toast = {
  show,
  dismiss,
  markRead,
  clearHistory,
  success: (title: string, extra?: Omit<ToastInput, 'tone' | 'title'>) => show({ ...extra, tone: 'success', title }),
  error: (title: string, extra?: Omit<ToastInput, 'tone' | 'title'>) => show({ ...extra, tone: 'error', title }),
  info: (title: string, extra?: Omit<ToastInput, 'tone' | 'title'>) => show({ ...extra, tone: 'info', title }),
  /** A small, short-lived note such as "Copied". */
  minor: (title: string) => show({ tone: 'success', kind: 'minor', title }),
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useToasts(): State {
  return useSyncExternalStore(subscribe, () => state)
}
