import { PlanStatus, requiredDepositRaw, type DrawRecord, type PlanData } from '@/lib/savings'

const SECONDS_PER_DAY = 86_400

export interface SavingsStats {
  /** Whole plan is live (active or completed). */
  active: boolean
  savedRaw: bigint
  /** Saved share of the target, in percent with one decimal (0 to 100). */
  pct: number
  /** Calendar days (UTC) since the plan started, counting today. */
  daysElapsed: number
  turnsLeft: number
  /** Past UTC days with no draw. */
  missed: number
  smallestLeft: number | null
  largestLeft: number | null
  /** Most you still have to deposit: every remaining number plus any unpaid draw. */
  owedRaw: bigint | null
  /** Consecutive UTC days with a paid draw, ending today or yesterday. */
  streak: number
  /** UTC day index of the projected finish if you draw once every day, or null. */
  finishDay: number | null
  daysToFinish: number | null
}

interface Input {
  plan: PlanData | undefined
  draws: readonly Pick<DrawRecord, 'day' | 'paid'>[]
  remainingSet: ReadonlySet<number>
  targetRaw: bigint | undefined
  vndPerUsdc: bigint | undefined
  /** Current UTC day index (chain time). 0 while loading. */
  todayDay: number
}

/** Everything here is derived from data the contract already exposes. */
export function computeSavingsStats({ plan, draws, remainingSet, targetRaw, vndPerUsdc, todayDay }: Input): SavingsStats {
  const active = plan !== undefined && (plan.status === PlanStatus.Active || plan.status === PlanStatus.Completed)
  if (!active || todayDay === 0) {
    return { active: false, savedRaw: 0n, pct: 0, daysElapsed: 0, turnsLeft: plan?.remaining ?? 0, missed: 0, smallestLeft: null, largestLeft: null, owedRaw: null, streak: 0, finishDay: null, daysToFinish: null }
  }

  const completed = plan.status === PlanStatus.Completed
  const savedRaw = plan.totalDeposited
  const pct = targetRaw && targetRaw > 0n ? Math.min(100, Number((savedRaw * 1000n) / targetRaw) / 10) : 0

  const startDay = Math.floor(Number(plan.startedAt) / SECONDS_PER_DAY)
  const drawDays = new Set(draws.map((d) => Number(d.day)))
  const paidDays = new Set(draws.filter((d) => d.paid).map((d) => Number(d.day)))
  const lastDrawDay = draws.length > 0 ? Math.max(...draws.map((d) => Number(d.day))) : startDay

  const daysElapsed = Math.max(1, (completed ? lastDrawDay : todayDay) - startDay + 1)

  // Today is still open, so only days before it can be missed. A finished plan stops counting at its last draw.
  const lastClosedDay = completed ? lastDrawDay : todayDay - 1
  let missed = 0
  for (let day = startDay; day <= lastClosedDay; day++) if (!drawDays.has(day)) missed++

  let streak = 0
  for (let day = paidDays.has(todayDay) ? todayDay : todayDay - 1; paidDays.has(day); day--) streak++

  const left = [...remainingSet]
  const smallestLeft = left.length > 0 ? Math.min(...left) : null
  const largestLeft = left.length > 0 ? Math.max(...left) : null

  const owedRaw =
    vndPerUsdc === undefined
      ? null
      : left.reduce((sum, n) => sum + requiredDepositRaw(n, vndPerUsdc), plan.pendingNumber > 0 ? plan.pendingAmount : 0n)

  // One draw per day: if you already drew today the next one is tomorrow.
  const finishDay = completed || plan.remaining === 0 ? null : todayDay + plan.remaining - (drawDays.has(todayDay) ? 0 : 1)

  return {
    active,
    savedRaw,
    pct,
    daysElapsed,
    turnsLeft: plan.remaining,
    missed,
    smallestLeft,
    largestLeft,
    owedRaw,
    streak,
    finishDay,
    daysToFinish: finishDay === null ? null : finishDay - todayDay,
  }
}
