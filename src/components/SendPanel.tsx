import { useState } from 'react'
import { MASKED, useHideBalance } from '@/lib/prefs'
import { BalanceToggle } from '@/components/BalanceToggle'
import { ArrowLeft, Loader2, Send } from 'lucide-react'
import { erc20Abi, getAddress, type Address, type Hex } from 'viem'
import { useAccount, usePublicClient, useWriteContract } from 'wagmi'
import { ShortHex } from '@/components/ShortHex'
import { useMoney } from '@/hooks/useMoney'
import { TransferHistory } from '@/components/TransferHistory'
import { useTransferHistory } from '@/hooks/useTransferHistory'
import { useTxRunner } from '@/hooks/useTxRunner'
import { useTxToasts } from '@/hooks/useTxToasts'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { CHAIN_ID, USDC_ADDRESS, fmtUsdcExact } from '@/lib/savings'
import { GAS_RESERVE, checkRecipient, newTransferRecord, parseSendAmount, type RecipientCheck } from '@/lib/transfers'
import { Amount, gasTokenDecimalsFor, gasTokenToUsdc } from '@/onchain-money'
import { requireChain } from '@/onchain-facts'

const ADDRESS_ERRORS: Partial<Record<RecipientCheck, MessageKey>> = {
  format: 'send.errFormat',
  checksum: 'send.errChecksum',
  zero: 'send.errZero',
  self: 'send.errSelf',
  usdc: 'send.errUsdc',
}

interface Props {
  balance: bigint | undefined
  /** Refresh balances after a transfer lands. */
  onTransferred: () => Promise<void> | void
}

/** Send USDC: address and amount form, a confirmation step, live status, and your transfer history. */
export function SendPanel({ balance, onTransferred }: Props) {
  const { address } = useAccount()
  const { t } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()
  const publicClient = usePublicClient({ chainId: CHAIN_ID })
  const { writeContractAsync } = useWriteContract()
  const history = useTransferHistory(address)
  // A transfer sent before you left the page: once the chain says how it ended, it still lands in your history.
  const runner = useTxRunner(onTransferred, 'send', (rec, ok) => {
    const { to: recipient, amount: raw } = rec.meta ?? {}
    if (recipient && raw) history.add({ ...newTransferRecord(rec.hash, recipient as Address, BigInt(raw), ok), at: rec.at })
  })
  useTxToasts({ tx: runner.tx, scope: 'tx:send', onRetry: () => void runner.retry() })

  const [to, setTo] = useState('')
  const [amountText, setAmountText] = useState('')
  const [touchedTo, setTouchedTo] = useState(false)
  const [step, setStep] = useState<'form' | 'confirm'>('form')
  const [fee, setFee] = useState<bigint | null | undefined>(undefined)

  const bal = balance ?? 0n
  const maxSendable = bal > GAS_RESERVE ? bal - GAS_RESERVE : 0n
  const recipient = checkRecipient(to, address)
  const amount = parseSendAmount(amountText)

  const addressError = touchedTo && recipient !== 'empty' && recipient !== 'ok' ? t(ADDRESS_ERRORS[recipient] ?? 'send.errFormat') : null
  let amountError: string | null = null
  if (amountText.trim() !== '' && amount === null) amountError = t('send.errAmount')
  else if (amount !== null && amount > maxSendable) {
    amountError =
      amount <= bal
        ? t('send.errReserve', { reserve: money.usdc(GAS_RESERVE, true), max: money.usdc(maxSendable, true) })
        : t('send.errBalance', { balance: money.both(bal) })
  }

  const canReview = recipient === 'ok' && amount !== null && amount <= maxSendable && !runner.busy
  const toAddress = recipient === 'ok' ? getAddress(to.trim()) : undefined

  const review = async () => {
    if (!canReview || !address || !publicClient || !toAddress || amount === null) return
    runner.dismiss()
    setFee(undefined)
    setStep('confirm')
    try {
      const [gas, fees] = await Promise.all([
        publicClient.estimateContractGas({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'transfer', args: [toAddress, amount], account: address }),
        publicClient.estimateFeesPerGas(),
      ])
      const perGas = fees.maxFeePerGas ?? fees.gasPrice ?? 0n
      const native = Amount.fromRaw(gas * perGas, gasTokenDecimalsFor(CHAIN_ID))
      setFee(gasTokenToUsdc(CHAIN_ID, native, 'trunc').raw)
    } catch {
      setFee(null)
    }
  }

  const sign = async () => {
    if (!address || !toAddress || amount === null) return
    const sent: { hash?: Hex } = {}
    const ok = await runner.exec(t('send.label'), async () => {
      sent.hash = await writeContractAsync({
        address: USDC_ADDRESS,
        abi: erc20Abi,
        chainId: CHAIN_ID,
        functionName: 'transfer',
        args: [toAddress, amount],
      })
      return sent.hash
    }, { to: toAddress, amount: amount.toString() })
    if (sent.hash) history.add(newTransferRecord(sent.hash, toAddress, amount, ok))
    if (ok) {
      setTo('')
      setAmountText('')
      setTouchedTo(false)
    }
    setStep('form')
  }

  const vndOf = money.vndOf

  return (
    <div className="space-y-5">

      <section className="card space-y-4 p-5 sm:p-6">
        <div className="flex items-baseline justify-between gap-3">
          <span className="label flex items-center gap-1">
            {t('send.balance')}
            <BalanceToggle />
          </span>
          <span className="text-right">
            <span className="display block text-2xl font-bold tabular-nums">{hidden ? `${MASKED} USDC` : money.usdc(bal)}</span>
            {vndOf(bal) && (
              <span className="block text-xs font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
                ≈ {hidden ? MASKED : vndOf(bal)}
              </span>
            )}
          </span>
        </div>

        {step === 'form' ? (
          <>
            <label className="block">
              <span className="label">{t('send.to')}</span>
              <input
                value={to}
                onChange={(e) => setTo(e.target.value)}
                onBlur={() => setTouchedTo(true)}
                placeholder="0x…"
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                aria-invalid={addressError !== null}
                className="inner mono mt-1 min-h-[48px] w-full bg-transparent px-3 text-sm outline-none"
                style={{ color: 'var(--ink)', borderColor: addressError ? 'var(--danger)' : undefined }}
              />
              {addressError && (
                <span className="mt-1 block text-xs" style={{ color: 'var(--danger)' }}>
                  {addressError}
                </span>
              )}
            </label>

            <label className="block">
              <span className="flex items-center justify-between">
                <span className="label">{t('send.amount')}</span>
                <button
                  type="button"
                  className="min-h-[44px] px-2 text-xs font-semibold disabled:opacity-40"
                  style={{ color: 'var(--link)' }}
                  disabled={maxSendable === 0n}
                  onClick={() => setAmountText(fmtUsdcExact(maxSendable))}
                >
                  {t('send.max')}
                </button>
              </span>
              <input
                inputMode="decimal"
                value={amountText}
                onChange={(e) => {
                  const v = e.target.value.replace(/[^0-9.]/g, '')
                  if (v === '' || /^\d*\.?\d{0,6}$/.test(v)) setAmountText(v)
                }}
                placeholder="0.00"
                aria-invalid={amountError !== null}
                className="inner mt-1 min-h-[48px] w-full bg-transparent px-3 text-lg font-semibold tabular-nums outline-none"
                style={{ color: 'var(--ink)', borderColor: amountError ? 'var(--danger)' : undefined }}
              />
              {amount !== null && vndOf(amount) && (
                <span className="mt-1 block text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                  ≈ {vndOf(amount)}
                </span>
              )}
              {amountError ? (
                <span className="mt-1 block text-xs" style={{ color: 'var(--danger)' }}>
                  {amountError}
                </span>
              ) : (
                <span className="mt-1 block text-xs" style={{ color: 'var(--subtle)' }}>
                  {t('send.reserveNote', { reserve: money.usdc(GAS_RESERVE, true) })}
                </span>
              )}
            </label>

            <button className="btn-primary" disabled={!canReview} onClick={() => void review()}>
              <Send className="size-4" /> {t('send.review')}
            </button>
          </>
        ) : (
          <div className="space-y-4">
            <div>
              <h2 className="display text-xl font-bold">{t('send.confirmTitle')}</h2>
              <p className="text-pretty text-xs" style={{ color: 'var(--muted)' }}>
                {t('send.confirmHint')}
              </p>
            </div>
            <dl className="inner space-y-3 p-4 text-sm">
              <Row label={t('send.from')} value={address ? <ShortHex value={address} kind="address" /> : '-'} />
              <Row label={t('send.toLabel')} value={toAddress ? <ShortHex value={toAddress} kind="address" /> : '-'} />
              <Row
                label={t('send.amountLabel')}
                value={
                  <span className="font-semibold tabular-nums">
                    {amount !== null ? money.usdc(amount, true) : '-'}
                    {amount !== null && vndOf(amount) && (
                      <span className="block text-xs font-normal" style={{ color: 'var(--muted)' }}>
                        ≈ {vndOf(amount)}
                      </span>
                    )}
                  </span>
                }
              />
              <Row label={t('send.network')} value={<span className="font-semibold">{requireChain(CHAIN_ID).name}</span>} />
              <Row
                label={t('send.fee')}
                value={
                  <span className="tabular-nums">
                    {fee === undefined ? '...' : fee === null ? t('send.feeNote') : `≈ ${money.both(fee, true)}`}
                    {typeof fee === 'bigint' && (
                      <span className="block text-xs" style={{ color: 'var(--muted)' }}>
                        {t('send.feeNote')}
                      </span>
                    )}
                  </span>
                }
              />
            </dl>
            <div className="grid grid-cols-[auto_1fr] gap-2">
              <button className="btn-ghost" disabled={runner.busy} onClick={() => setStep('form')}>
                <ArrowLeft className="size-4" /> {t('send.back')}
              </button>
              <button className="btn-primary" disabled={runner.busy} onClick={() => void sign()}>
                {runner.busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} {t('send.sign')}
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="card p-5 sm:p-6">
        <TransferHistory records={history.records} onSaveNote={history.setNote} />
      </section>
    </div>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="shrink-0" style={{ color: 'var(--muted)' }}>
        {label}
      </dt>
      <dd className="min-w-0 text-right">{value}</dd>
    </div>
  )
}
