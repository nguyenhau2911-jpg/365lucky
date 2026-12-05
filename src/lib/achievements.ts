/** Badges earned along the 365-day plan. Everything is worked out from draws the contract already stores. */
export type AchievementId = 'first' | 'streak7' | 'streak30' | 'streak100' | 'p25' | 'p50' | 'p75' | 'p100'

export interface Achievement {
  id: AchievementId
  unlocked: boolean
  /** Where you are, and what it takes, for the progress hint on a locked badge. */
  current: number
  target: number
}

interface Rule {
  id: AchievementId
  kind: 'paid' | 'streak'
  /** Paid draws needed, or days in a row. */
  need: (total: number) => number
}

const RULES: Rule[] = [
  { id: 'first', kind: 'paid', need: () => 1 },
  { id: 'streak7', kind: 'streak', need: () => 7 },
  { id: 'streak30', kind: 'streak', need: () => 30 },
  { id: 'streak100', kind: 'streak', need: () => 100 },
  { id: 'p25', kind: 'paid', need: (total) => Math.ceil(total * 0.25) },
  { id: 'p50', kind: 'paid', need: (total) => Math.ceil(total * 0.5) },
  { id: 'p75', kind: 'paid', need: (total) => Math.ceil(total * 0.75) },
  { id: 'p100', kind: 'paid', need: (total) => total },
]

/** The longest run of consecutive UTC days with a paid draw. */
export function longestStreak(paidDays: readonly number[]): number {
  const days = [...new Set(paidDays)].sort((a, b) => a - b)
  let best = 0
  let run = 0
  let previous = Number.NEGATIVE_INFINITY
  for (const day of days) {
    run = day === previous + 1 ? run + 1 : 1
    best = Math.max(best, run)
    previous = day
  }
  return best
}

export function computeAchievements(input: { paidCount: number; bestStreak: number; total?: number }): Achievement[] {
  const total = input.total ?? 365
  return RULES.map((rule) => {
    const target = rule.need(total)
    const current = rule.kind === 'paid' ? input.paidCount : input.bestStreak
    return { id: rule.id, unlocked: current >= target, current: Math.min(current, target), target }
  })
}

/**
 * Which badges to announce. The very first time (nothing saved yet) the badges you already hold are recorded
 * silently, so you never get a pile of notices for old progress.
 */
export function evaluateNew(achievements: readonly Achievement[], seen: ReadonlySet<string> | null): { announce: Achievement[]; nextSeen: Set<string> } {
  const unlocked = achievements.filter((a) => a.unlocked)
  if (seen === null) return { announce: [], nextSeen: new Set(unlocked.map((a) => a.id)) }
  const announce = unlocked.filter((a) => !seen.has(a.id))
  return { announce, nextSeen: new Set([...seen, ...unlocked.map((a) => a.id)]) }
}

interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export function loadSeen(store: KeyValueStore, key: string): Set<string> | null {
  try {
    const raw = store.getItem(key)
    if (raw === null) return null
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : null
  } catch {
    return null
  }
}

export function saveSeen(store: KeyValueStore, key: string, seen: ReadonlySet<string>): void {
  try {
    store.setItem(key, JSON.stringify([...seen]))
  } catch {
    /* storage unavailable: badges may be announced again next time */
  }
}
