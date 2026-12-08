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
