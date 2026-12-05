import { useEffect, useRef } from 'react'
import { useMoney } from '@/hooks/useMoney'
import type { TxStatus } from '@/hooks/useTxRunner'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { FAUCET_URL } from '@/lib/links'
import { MASKED, useHideBalance } from '@/lib/prefs'
import { toast, type ToastAction, type ToastInput } from '@/lib/toast'

export type FreeStep = 'approve' | 'deposit' | 'withdraw'

const SCOPE = 'tx:free'
/** After this long in "processing" we say the network is slow instead of leaving you guessing. */
const SLOW_MS = 20_000

interface Args {
  tx: TxStatus
  /** What the last action was trying to do, and how much, so messages can name the amount. */
  step: FreeStep | null
  amount: bigint | null
  /** What is left in the savings wallet after a withdrawal. */
  after: bigint | null
  onRetry: () => void
  /** The confirmation card already says it, so a deposit success needs no notification. */
  hideDepositSuccess: boolean
}

/**
 * The splurge wallet's notifications: encouraging, one per step (waiting for the wallet, allowed,
 * processing, slow network, success, errors). Errors always say whether any money was taken, and
 * offer Try again. Amounts read VND first, then USDC.
 */
export function useFreeToasts({ tx, step, amount, after, onRetry, hideDepositSuccess }: Args): void {
  const { t } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()
  const latest = useRef({ t, money, hidden, step, amount, after, onRetry, hideDepositSuccess })
  useEffect(() => {
    latest.current = { t, money, hidden, step, amount, after, onRetry, hideDepositSuccess }
  })

  useEffect(() => {
    const { t: tr, money: m, hidden: mask, step: st, amount: amt, after: left, onRetry: retry, hideDepositSuccess: hide } = latest.current
    const amountText = amt !== null ? m.vndFirst(amt) : ''

    if (tx.phase === 'idle') {
      toast.dismiss(SCOPE)
      return
    }
    if (tx.phase === 'wallet') {
      toast.show({
        id: SCOPE,
        tone: 'loading',
        title: tr('fn.wallet.title'),
        body: tr(st ? (`fn.wallet.${st}` as MessageKey) : 'fn.wallet.generic', { amount: amountText }),
      })
      return
    }
    if (tx.phase === 'confirming') {
      toast.show({ id: SCOPE, tone: 'loading', title: tr('fn.processing.title'), body: tr('fn.processing.body'), hash: tx.hash })
      return
    }
    if (tx.phase === 'success') {
      if (st === 'deposit' && hide) {
        toast.dismiss(SCOPE)
        return
      }
      let input: ToastInput
      if (st === 'approve') {
        input = { id: SCOPE, tone: 'success', title: tr('fn.approved.title'), body: tr('fn.approved.body', { amount: amountText }), hash: tx.hash }
      } else if (st === 'withdraw') {
        const body =
          left === null
            ? tr('fn.success.withdraw.bodyPlain')
            : left === 0n
              ? tr('fn.success.withdraw.bodyEmpty')
              : tr('fn.success.withdraw.body', { remaining: mask ? MASKED : m.vndFirst(left) })
        input = { id: SCOPE, tone: 'success', kind: 'milestone', title: tr('fn.success.withdraw.title', { amount: amountText }), body, hash: tx.hash }
      } else {
        input = { id: SCOPE, tone: 'success', title: tr('fn.success.deposit.title', { amount: amountText }), body: tr('fn.success.deposit.body'), hash: tx.hash }
      }
      toast.show(input)
      return
    }

    // An error: say how it went for the money, and offer to try again.
    let moneyLine: string
    if (tx.hash === undefined) moneyLine = tr('fn.err.moneyNo')
    else if (tx.kind === 'reverted') moneyLine = amt !== null ? tr('fn.err.moneyGas', { amount: amountText }) : tr('fn.err.moneyGasOnly')
    else moneyLine = tr('fn.err.moneyUnknown')

    const actions: ToastAction[] = []
    let title: string
    let body: string
    if (tx.kind === 'funds') {
      title = tr('fn.funds.title')
      body = amt !== null && st !== 'withdraw' ? tr('fn.funds.body', { amount: amountText }) : tr('fn.funds.bodyNoAmount')
      actions.push({ label: tr('fn.getUsdc'), href: FAUCET_URL })
    } else if (tx.kind === 'rejected') {
      title = tr('fn.rejected.title')
      body = tr('fn.rejected.body')
    } else {
      title = tr('fn.err.title')
      body = [tx.message, tx.hint].filter(Boolean).join(' ')
    }
    if (tx.retryable !== false) actions.push({ label: tr('fn.retry'), onClick: retry })
    toast.show({ id: SCOPE, tone: 'error', title, body: `${body} ${moneyLine}`, hash: tx.hash, actions })
  }, [tx])

  // A transaction that is slow to confirm gets a calm "a little slow" note.
  useEffect(() => {
    if (tx.phase !== 'confirming' || !tx.hash) return
    const hash = tx.hash
    const id = setTimeout(() => {
      const { t: tr } = latest.current
      toast.show({ id: SCOPE, tone: 'loading', title: tr('fn.slow.title'), body: tr('fn.slow.body'), hash })
    }, SLOW_MS)
    return () => clearTimeout(id)
  }, [tx.phase, tx.hash])

  // Once the confirmation card appears, a deposit success notice is redundant.
  useEffect(() => {
    if (hideDepositSuccess) toast.dismiss(SCOPE)
  }, [hideDepositSuccess])
}
