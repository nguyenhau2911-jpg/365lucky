import { describe, expect, test } from 'bun:test'
import { readAdaptive } from '@/lib/chainScan'

const busy = () => Object.assign(new Error('x'), { details: 'rate limit exceeded' })
const tooWide = () => Object.assign(new Error('x'), { details: 'block range is too wide' })

describe('reading event ranges', () => {
  test('a busy node is waited out and the same range is tried again', async () => {
    let calls = 0
    const out = await readAdaptive(1, 100, async () => {
      calls++
      if (calls < 3) throw busy()
      return ['ok']
    }, [0, 0, 0])
    expect(out).toEqual(['ok'])
    expect(calls).toBe(3)
  })

  test('it gives up after the last wait and shows the error', async () => {
    let calls = 0
    await expect(readAdaptive(1, 100, async () => { calls++; throw busy() }, [0, 0])).rejects.toThrow()
    expect(calls).toBe(3)
  })

  test('a range that is too wide is split in half, not retried as is', async () => {
    const seen: [number, number][] = []
    const out = await readAdaptive(1, 4000, async (from, to) => {
      seen.push([from, to])
      if (to - from + 1 > 1500) throw tooWide()
      return [from]
    }, [0])
    expect(out.length).toBeGreaterThan(1)
    expect(seen[0]).toEqual([1, 4000])
    expect(seen.length).toBeGreaterThan(2)
  })

  test('an unrelated error is not retried', async () => {
    let calls = 0
    await expect(readAdaptive(1, 100, async () => { calls++; throw new Error('boom') }, [0, 0])).rejects.toThrow('boom')
    expect(calls).toBe(1)
  })
})
