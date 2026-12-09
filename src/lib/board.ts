/** Helpers for the 365-number board: grouping the cells into hundreds and reading a "go to number" entry. */
export const BOARD_GROUP = 100
export const BOARD_MAX = 365

export interface BoardGroup<T> {
  /** First and last number that belongs to the group (1 to 100, 101 to 200 ...), whatever the filter hides. */
  from: number
  to: number
  cells: T[]
}

/** Splits cells (sorted by number) into groups of one hundred. Groups with no cell left are dropped. */
export function groupByHundreds<T extends { n: number }>(cells: readonly T[], size: number = BOARD_GROUP, max: number = BOARD_MAX): BoardGroup<T>[] {
  const groups = new Map<number, BoardGroup<T>>()
  for (const cell of cells) {
    const index = Math.floor((cell.n - 1) / size)
    let group = groups.get(index)
    if (!group) {
      group = { from: index * size + 1, to: Math.min(max, (index + 1) * size), cells: [] }
      groups.set(index, group)
    }
    group.cells.push(cell)
  }
  return [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([, g]) => g)
}

/** The number typed in the "go to" box: a whole number from 1 to the largest, otherwise null. */
export function parseJump(text: string, max: number = BOARD_MAX): number | null {
  const trimmed = text.trim()
  if (!/^\d{1,4}$/.test(trimmed)) return null
  const n = Number(trimmed)
  return n >= 1 && n <= max ? n : null
}

/** Which block of one hundred a number belongs to: 1 to 100 is zone 0, 101 to 200 is zone 1, and so on. */
export function zoneOf(n: number, size: number = BOARD_GROUP): number {
  return Math.floor((Math.max(1, n) - 1) / size)
}
