import { beforeEach, describe, expect, test } from 'bun:test'
import { loadDepositTxs, loadFreeTxs, recordFreeTx } from '../src/lib/txlog'

const A = '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const H = `0x${'ab'.repeat(32)}` as const
const store = new Map<string, string>()

beforeEach(() => {
  store.clear()
  ;(globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  }
})

describe('saved transaction links', () => {
  test('a saved hash is read back', () => {
    recordFreeTx(A, 3n, H)
    expect(loadFreeTxs(A)).toEqual({ '3': H })
  })

  test('damaged or edited saved data counts as nothing saved, and never throws', () => {
    const key = `lucky365-free-txs:${A}`
    for (const raw of ['not json {{{', 'null', '9'.repeat(40), '[1,"a",null]', '"text"', '{"0":1,"1":null,"2":{"x":1},"3":"0x12"}']) {
      store.set(key, raw)
      expect(loadFreeTxs(A)).toEqual({})
    }
  })

  test('good entries are kept next to bad ones', () => {
    store.set(`lucky365-free-txs:${A}`, JSON.stringify({ '0': H, '1': 5, '2': 'nope' }))
    expect(loadFreeTxs(A)).toEqual({ '0': H })
  })

  test('the deposit links are cleaned the same way', () => {
    expect(Object.keys(loadDepositTxs(A))).toEqual([])
  })
})
