/** Small helpers for showing long lists a page at a time. */
export const PAGE_SIZE = 10

/** The ids of the newest `count` items out of `total`, newest first (ids start at 1). */
export const newestIds = (total: number, count: number): number[] => Array.from({ length: Math.max(0, Math.min(total, count)) }, (_, i) => total - i)

/** How many items to show after pressing "show more": one more page, never more than exist. */
export const nextLimit = (current: number, total: number, step: number = PAGE_SIZE): number => Math.min(Math.max(total, 0), current + step)

/** How many are still hidden. */
export const remaining = (shown: number, total: number): number => Math.max(0, total - shown)

/** The first `limit` items of a list (a copy, never the same array). */
export const firstPage = <T,>(items: readonly T[], limit: number): T[] => items.slice(0, Math.max(0, limit))

/** Groups `items` by `keyOf` keeping the first-seen order, and returns only the first `groups` groups. */
export function firstGroups<T, K>(items: readonly T[], keyOf: (item: T) => K, groups: number): { key: K; items: T[] }[] {
  const out: { key: K; items: T[] }[] = []
  for (const item of items) {
    const key = keyOf(item)
    const last = out[out.length - 1]
    if (last && last.key === key) last.items.push(item)
    else {
      if (out.length >= groups) break
      out.push({ key, items: [item] })
    }
  }
  return out
}
