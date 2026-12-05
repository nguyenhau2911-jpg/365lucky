import type { PublicClient } from 'viem'
import { splitRanges } from '@/lib/leaderboard'

/**
 * Helpers for reading contract events in the browser without scanning from block 0.
 * The node rejects log queries wider than 10,000 blocks (measured on Arc Testnet).
 */
export const LOG_CHUNK = 10_000
const MIN_CHUNK = 500

/** Runs `work` over items with at most `size` running at once. */
export async function pool<T>(items: readonly T[], size: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  const runners = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++]
      await work(item)
    }
  })
  await Promise.all(runners)
}

/** Reads one range with `read`, splitting it in half when the node says the range is too wide. */
export async function readAdaptive<T>(from: number, to: number, read: (from: number, to: number) => Promise<T[]>): Promise<T[]> {
  try {
    return await read(from, to)
  } catch (err) {
    const text = String((err as { details?: string; message?: string }).details ?? (err as Error).message ?? '')
    if (to - from + 1 > MIN_CHUNK && /range|too (large|many|wide)|limit/i.test(text)) {
      const mid = Math.floor((from + to) / 2)
      return [...(await readAdaptive(from, mid, read)), ...(await readAdaptive(mid + 1, to, read))]
    }
    throw err
  }
}

/** Block times (unix seconds) for the given block numbers, reading each block once and reusing `known`. */
export async function blockTimes(client: PublicClient, blocks: readonly number[], known: Map<number, number>): Promise<void> {
  const missing = [...new Set(blocks)].filter((b) => !known.has(b))
  await pool(missing, 8, async (b) => {
    const block = await client.getBlock({ blockNumber: BigInt(b) })
    known.set(b, Number(block.timestamp))
  })
}

export { splitRanges }
