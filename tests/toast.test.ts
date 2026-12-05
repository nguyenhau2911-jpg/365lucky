import { beforeAll, describe, expect, test } from 'bun:test'

// The notification store keeps its history in localStorage, which Bun does not have.
const mem = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
} as Storage

type Toast = typeof import('@/lib/toast')
let lib: Toast
beforeAll(async () => {
  lib = await import('@/lib/toast')
})

describe('notification durations', () => {
  test('normal success 6s, long or linked 10s, milestone 10s, minor 3s', () => {
    expect(lib.autoDuration({ tone: 'success', title: 'Done' })).toBe(6000)
    expect(lib.autoDuration({ tone: 'success', title: 'x'.repeat(95) })).toBe(10000)
    expect(lib.autoDuration({ tone: 'success', title: 'Done', hash: '0x01' })).toBe(10000)
    expect(lib.autoDuration({ tone: 'success', title: 'Done', actions: [{ label: 'Open' }] })).toBe(10000)
    expect(lib.autoDuration({ tone: 'info', kind: 'milestone', title: 'Badge' })).toBe(10000)
    expect(lib.autoDuration({ tone: 'success', kind: 'minor', title: 'Copied' })).toBe(3000)
  })
  test('processing, errors and warnings stay until closed or replaced', () => {
    for (const tone of ['loading', 'error', 'warning'] as const) expect(lib.autoDuration({ tone, title: 't' })).toBeNull()
  })
})

describe('notification stack', () => {
  test('updating an id keeps one toast and only results go to the history', () => {
    const before = JSON.parse(mem.get('lucky365-toast-history') ?? '[]').length as number
    lib.toast.show({ id: 'tx', tone: 'loading', title: 'Processing' })
    lib.toast.show({ id: 'tx', tone: 'success', title: 'Done' })
    const history = JSON.parse(mem.get('lucky365-toast-history') ?? '[]') as { title: string }[]
    expect(history.length).toBe(before + 1)
    expect(history[0].title).toBe('Done')
  })
  test('history is capped and can be cleared', () => {
    for (let i = 0; i < 50; i++) lib.toast.show({ tone: 'info', title: `n${i}` })
    expect((JSON.parse(mem.get('lucky365-toast-history') ?? '[]') as unknown[]).length).toBe(30)
    lib.toast.clearHistory()
    expect(JSON.parse(mem.get('lucky365-toast-history') ?? '[]')).toEqual([])
  })
})
