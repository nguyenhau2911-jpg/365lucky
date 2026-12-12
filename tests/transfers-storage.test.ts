import { beforeEach, describe, expect, test } from 'bun:test'
import { loadTransfers } from '../src/lib/transfers'

const A = '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const GOOD = { hash: `0x${'ab'.repeat(32)}`, to: `0x${'11'.repeat(20)}`, amount: '500000', at: 1_765_000_000_000, ok: true, note: 'rent' }
const store = new Map<string, string>()
const KEY = `lucky365-transfers:${A}`

beforeEach(() => {
  store.clear()
  ;(globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  }
})

describe('saved transfers', () => {
  test('good records are read back unchanged', () => {
    store.set(KEY, JSON.stringify([GOOD]))
    expect(loadTransfers(A)).toEqual([GOOD])
  })

  test('damaged or edited saved data gives an empty list and never throws', () => {
    for (const raw of ['not json {{{', 'null', '9'.repeat(40), '"text"', '{"a":1}', '[1,"a",null]', '[{}]', '[{"hash":"0x12"}]']) {
      store.set(KEY, raw)
      expect(loadTransfers(A)).toEqual([])
    }
  })

  test('a bad record is dropped and the good ones next to it stay', () => {
    store.set(KEY, JSON.stringify([{ ...GOOD, amount: 'abc' }, GOOD, { ...GOOD, ok: 'yes' }, { ...GOOD, note: 5 }]))
    const out = loadTransfers(A)
    expect(out).toHaveLength(2)
    expect(out[0]).toEqual(GOOD)
    expect(out[1]?.note).toBeUndefined()
  })
})
