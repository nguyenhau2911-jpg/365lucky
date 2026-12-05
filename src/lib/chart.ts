/** Money saved so far, day by day, for the progress chart. Worked out from draws the contract already stores. */
export interface ChartPoint {
  /** UTC day index. */
  day: number
  /** Total paid up to and including this day, in raw USDC. */
  total: bigint
}

export function cumulativeSeries(
  draws: readonly { day: bigint; amount: bigint; paid: boolean }[],
  startDay: number,
  endDay: number,
): ChartPoint[] {
  if (endDay < startDay) return []
  const perDay = new Map<number, bigint>()
  for (const d of draws) {
    if (!d.paid) continue
    perDay.set(Number(d.day), (perDay.get(Number(d.day)) ?? 0n) + d.amount)
  }
  const points: ChartPoint[] = []
  let total = 0n
  for (let day = startDay; day <= endDay; day++) {
    total += perDay.get(day) ?? 0n
    points.push({ day, total })
  }
  return points
}
