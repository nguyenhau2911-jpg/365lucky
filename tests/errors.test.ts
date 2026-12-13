import { describe, expect, test } from 'bun:test'
import { parseTxError } from '@/lib/errors'

const t = ((key: string) => key) as never

describe('transaction errors', () => {
  test("an overloaded wallet RPC gets its own message and can be retried", () => {
    const e = new Error('RPC endpoint returned too many errors, retrying in 0.03 minutes. Consider using a different RPC endpoint.')
    const p = parseTxError(e, t)
    expect(p.message).toBe('err.walletRpc')
    expect(p.hint).toBe('errhint.walletRpc')
    expect(p.retryable).toBe(true)
    expect(p.cancelled).toBe(false)
  })

  test('closing the wallet prompt is still a cancel', () => {
    expect(parseTxError(new Error('User rejected the request.'), t).cancelled).toBe(true)
  })

  test('an unknown error stays generic', () => {
    expect(parseTxError(new Error('something odd'), t).message).toBe('err.generic')
  })
})

describe('errors the app does not recognise', () => {
  test('keep the wallet words, short and on one line', () => {
    const t = ((key: string) => key) as never
    const long = new Error(`Internal JSON-RPC error.\n${'x'.repeat(500)}`)
    const parsed = parseTxError(long, t)
    expect(parsed.kind).toBe('other')
    expect(parsed.detail).toBeDefined()
    expect(parsed.detail!.includes('\n')).toBe(false)
    expect(parsed.detail!.length).toBeLessThanOrEqual(320)
    expect(parsed.detail!.startsWith('Internal JSON-RPC error.')).toBe(true)
  })

  test('known errors carry no detail', () => {
    const t = ((key: string) => key) as never
    expect(parseTxError(new Error('User rejected the request.'), t).detail).toBeUndefined()
    expect(parseTxError(new Error('insufficient funds for gas'), t).detail).toBeUndefined()
  })
})
