import { useCallback, useEffect, useRef, useState } from 'react'
import type { PublicClient } from 'viem'
import { usePublicClient } from 'wagmi'
import { savingsAbi } from '@/abi/savings'
import { splitRanges, type BoardDraw } from '@/lib/leaderboard'
import { CHAIN_ID, SAVINGS_ADDRESS } from '@/lib/savings'

/**
 * Reads the contract's DrawRevealed events (one per drawn number) and keeps them in this browser.
 * The scan never starts at block 0: it starts at the block the contract was deployed in (VITE_SAVINGS_DEPLOY_BLOCK)
 * and afterwards only reads new blocks, so a returning visitor reads very little.
 */

/** The node rejects log queries wider than 10,000 blocks (measured on Arc Testnet), so stay at that size. */
const CHUNK = 10_000
const MIN_CHUNK = 500
const PARALLEL = 4
const BATCH_RANGES = 8
/** Without a deploy block, only look at a short recent window instead of guessing a start. */
const FALLBACK_LOOKBACK = 30_000

const rawDeployBlock = import.meta.env.VITE_SAVINGS_DEPLOY_BLOCK as string | undefined
const DEPLOY_BLOCK = rawDeployBlock && /^\d+$/.test(rawDeployBlock) ? Number(rawDeployBlock) : null

const CACHE_KEY = `lucky365-board:${SAVINGS_ADDRESS.toLowerCase()}`

interface CachedDraw {
  u: string
  p: number
  i: number
  b: number
  t: number
}
interface Cache {
  v: 1
  lastBlock: number
  updatedAt: number
  draws: CachedDraw[]
}

function loadCache(): Cache | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const c = JSON.parse(raw) as Cache
    return c.v === 1 && typeof c.lastBlock === 'number' && Array.isArray(c.draws) ? c : null
  } catch {
    return null
  }
}

function saveCache(cache: Cache): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
  } catch {
    /* storage unavailable or full */
  }
}

const toBoardDraw = (d: CachedDraw): BoardDraw => ({ user: d.u, planId: d.p, drawIndex: d.i, ts: d.t })

export interface LeaderboardData {
  draws: BoardDraw[]
  /** True while blocks are still being read. */
  scanning: boolean
  /** How much of the work is done. `total` is the blocks to read in this round, `head` the latest block. */
  progress: { done: number; total: number; head: number } | null
  error: string | null
  updatedAt: number | null
  /** The deploy block is unknown, so only recent blocks were read. */
  limited: boolean
  refresh: () => Promise<void>
}

async function pool<T>(items: readonly T[], size: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  const runners = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++]
      await work(item)
    }
  })
  await Promise.all(runners)
}

export interface State {
  draws: BoardDraw[]
  scanning: boolean
  progress: LeaderboardData['progress']
  error: string | null
  updatedAt: number | null
}
type Emit = (update: (s: State) => State) => void

/** Reads every block after the last one this browser has seen and merges the new draws into the cache. */
export async function scanChain(client: PublicClient, emit: Emit): Promise<void> {
  try {
    const head = Number(await client.getBlockNumber())
    const cache = loadCache()
    const start = cache ? cache.lastBlock + 1 : (DEPLOY_BLOCK ?? Math.max(0, head - FALLBACK_LOOKBACK))
    const total = Math.max(0, head - start + 1)
    const known = new Map<number, number>()
    for (const d of cache?.draws ?? []) known.set(d.b, d.t)
    let draws = cache?.draws ?? []
    let done = 0
    emit((s) => ({ ...s, progress: { done, total, head } }))

    /** Reads one range, splitting it in half if the node says it is too wide. */
    const readRange = async (from: number, to: number): Promise<CachedDraw[]> => {
      try {
        const logs = await client.getContractEvents({
          address: SAVINGS_ADDRESS,
          abi: savingsAbi,
          eventName: 'DrawRevealed',
          fromBlock: BigInt(from),
          toBlock: BigInt(to),
        })
        return logs.flatMap((log) => {
          const a = log.args as { user?: string; planId?: bigint; drawIndex?: bigint }
          if (!a.user || a.planId === undefined || a.drawIndex === undefined || log.blockNumber === null) return []
          return [{ u: a.user.toLowerCase(), p: Number(a.planId), i: Number(a.drawIndex), b: Number(log.blockNumber), t: 0 }]
        })
      } catch (err) {
        const text = String((err as { details?: string; message?: string }).details ?? (err as Error).message ?? '')
        if (to - from + 1 > MIN_CHUNK && /range|too (large|many|wide)|limit/i.test(text)) {
          const mid = Math.floor((from + to) / 2)
          return [...(await readRange(from, mid)), ...(await readRange(mid + 1, to))]
        }
        throw err
      }
    }

    const ranges = splitRanges(start, head, CHUNK)
    for (let i = 0; i < ranges.length; i += BATCH_RANGES) {
      const batch = ranges.slice(i, i + BATCH_RANGES)
      const found: CachedDraw[] = []
      await pool(batch, PARALLEL, async (r) => {
        found.push(...(await readRange(r.from, r.to)))
        done += r.to - r.from + 1
        emit((s) => ({ ...s, progress: { done, total, head } }))
      })

      // Block times for the new draws (each block is read once, then remembered).
      const blocks = [...new Set(found.map((d) => d.b))].filter((b) => !known.has(b))
      await pool(blocks, 8, async (b) => {
        const block = await client.getBlock({ blockNumber: BigInt(b) })
        known.set(b, Number(block.timestamp))
      })
      const stamped = found.map((d) => ({ ...d, t: known.get(d.b) ?? 0 })).filter((d) => d.t > 0)
      const keys = new Set(draws.map((d) => `${d.u}:${d.p}:${d.i}`))
      draws = [...draws, ...stamped.filter((d) => !keys.has(`${d.u}:${d.p}:${d.i}`))]
      const lastBlock = batch[batch.length - 1].to
      const updatedAt = Date.now()
      saveCache({ v: 1, lastBlock, updatedAt, draws })
      emit((s) => ({ ...s, draws: draws.map(toBoardDraw), updatedAt }))
    }
    if (ranges.length === 0) saveCache({ v: 1, lastBlock: cache?.lastBlock ?? head, updatedAt: Date.now(), draws })
    emit((s) => ({ ...s, scanning: false, progress: null, updatedAt: Date.now() }))
  } catch (err) {
    const message = String((err as { shortMessage?: string }).shortMessage ?? (err as Error).message ?? 'error')
    emit((s) => ({ ...s, scanning: false, error: message.slice(0, 200) }))
  }
}

export function useLeaderboard(): LeaderboardData {
  const client = usePublicClient({ chainId: CHAIN_ID })
  const [state, setState] = useState<State>(() => {
    const cache = loadCache()
    return { draws: cache ? cache.draws.map(toBoardDraw) : [], scanning: true, progress: null, error: null, updatedAt: cache?.updatedAt ?? null }
  })
  const running = useRef(false)

  const scan = useCallback(async () => {
    if (!client || running.current) return
    running.current = true
    try {
      await scanChain(client, setState)
    } finally {
      running.current = false
    }
  }, [client])

  useEffect(() => {
    void scan()
  }, [scan])

  /** For the Refresh and Try again buttons: show the busy state right away, then read new blocks. */
  const refresh = useCallback(async () => {
    setState((s) => ({ ...s, scanning: true, error: null }))
    await scan()
  }, [scan])

  return { ...state, limited: DEPLOY_BLOCK === null, refresh }
}
