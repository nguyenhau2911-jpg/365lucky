/**
 * Savings goals for the splurge wallet ("Đi du lịch", "Mua điện thoại mới"...).
 * Each goal is a name and a target in VND. A goal is measured against what is in the jar right now, so it needs no
 * link to individual deposits and it moves down if you withdraw. Goals live in this browser only, per wallet.
 */

export interface Goal {
  id: string
  name: string
  targetVnd: number
}

export const MAX_GOALS = 12
export const MAX_NAME_LENGTH = 40
export const MAX_TARGET_VND = 1_000_000_000_000

export type GoalError = 'name' | 'target' | 'limit'

/** Checks a name and target. `existingCount` is how many goals there already are (pass it when adding). */
export function validateGoal(name: string, targetVnd: number, existingCount: number, adding = true): GoalError | null {
  const text = name.trim()
  if (text.length === 0 || text.length > MAX_NAME_LENGTH) return 'name'
  if (!Number.isInteger(targetVnd) || targetVnd <= 0 || targetVnd > MAX_TARGET_VND) return 'target'
  if (adding && existingCount >= MAX_GOALS) return 'limit'
  return null
}

export function addGoal(goals: readonly Goal[], goal: Goal): Goal[] {
  return [...goals, { ...goal, name: goal.name.trim() }]
}

export function updateGoal(goals: readonly Goal[], id: string, patch: { name: string; targetVnd: number }): Goal[] {
  return goals.map((g) => (g.id === id ? { ...g, name: patch.name.trim(), targetVnd: patch.targetVnd } : g))
}

export function removeGoal(goals: readonly Goal[], id: string): Goal[] {
  return goals.filter((g) => g.id !== id)
}

const SCALE = 1_000_000n // 6-decimal USDC

/** The jar's value in VND (rounded down). */
export function jarVnd(savedRaw: bigint, rate: bigint): number {
  return Number((savedRaw * rate) / SCALE)
}

/** How far the jar is towards the target, 0 to 100 with one decimal. */
export function goalPct(savedRaw: bigint, targetVnd: number, rate: bigint): number {
  if (targetVnd <= 0) return 0
  const saved = jarVnd(savedRaw, rate)
  return Math.min(100, Math.floor((saved * 1000) / targetVnd) / 10)
}

/** VND still missing to reach the target (0 once reached). */
export function goalMissingVnd(savedRaw: bigint, targetVnd: number, rate: bigint): number {
  return Math.max(0, targetVnd - jarVnd(savedRaw, rate))
}

/* ---------- entering a target in USDC (when the app shows USDC only) ---------- */

/** "12.5" or "12,5" to raw USDC units; null when it is not a positive amount with at most 6 decimals. */
export function usdcTextToRaw(text: string): bigint | null {
  const m = /^(\d+)(?:[.,](\d{0,6}))?$/.exec(text.trim())
  if (!m) return null
  const raw = BigInt(m[1]) * SCALE + BigInt((m[2] ?? '').padEnd(6, '0') || '0')
  return raw > 0n ? raw : null
}

/** The VND target for a typed USDC amount (rounded up, so reaching the USDC amount always reaches the goal). */
export function usdcTextToVnd(text: string, rate: bigint): number | null {
  const raw = usdcTextToRaw(text)
  return raw === null ? null : Number((raw * rate + SCALE - 1n) / SCALE)
}

/** A stored VND target as an editable USDC text such as "384.615385". */
export function vndToUsdcText(vnd: number, rate: bigint): string {
  const raw = (BigInt(vnd) * SCALE + rate - 1n) / rate
  const frac = (raw % SCALE).toString().padStart(6, '0').replace(/0+$/, '')
  return frac ? `${raw / SCALE}.${frac}` : `${raw / SCALE}`
}

/* ---------- storage ---------- */

export const goalsKey = (contract: string, user: string): string => `lucky365-free-goals:${contract.toLowerCase()}:${user.toLowerCase()}`

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

export function loadGoals(storage: StorageLike, key: string): Goal[] {
  try {
    const raw = storage.getItem(key)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const out: Goal[] = []
    for (const item of parsed) {
      if (typeof item !== 'object' || item === null) continue
      const { id, name, targetVnd } = item as Record<string, unknown>
      if (typeof id !== 'string' || typeof name !== 'string' || typeof targetVnd !== 'number') continue
      if (validateGoal(name, targetVnd, 0, false) !== null) continue
      out.push({ id, name: name.trim(), targetVnd })
      if (out.length >= MAX_GOALS) break
    }
    return out
  } catch {
    return []
  }
}

export function saveGoals(storage: StorageLike, key: string, goals: readonly Goal[]): void {
  try {
    storage.setItem(key, JSON.stringify(goals))
  } catch {
    /* storage unavailable */
  }
}

/** The goals ideas offered as one-tap names when you add a goal. */
export const GOAL_SUGGESTIONS = ['goals.s1', 'goals.s2', 'goals.s3'] as const
