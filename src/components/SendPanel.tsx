import { useState } from 'react'
import { MASKED, useHideBalance } from '@/lib/prefs'
import { BalanceToggle } from '@/components/BalanceToggle'
import { ArrowLeft, Check, CheckCircle2, CircleAlert, Info, Loader2, Send, Wallet } from 'lucide-react'
import { erc20Abi, getAddress, type Address, type Hex } from 'viem'
import { useAccount, usePublicClient, useWriteContract } from 'wagmi'
import { ShortHex } from '@/components/ShortHex'
import { useMoney } from '@/hooks/useMoney'
import { SendStatus } from '@/components/SendStatus'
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

  const network = requireChain(CHAIN_ID).name
  // What would be left of the balance, before the network fee. Plain subtraction of two numbers already on this page.
  const afterBalance = amount !== null && amount <= bal ? bal - amount : null
  const feeText = fee === undefined ? '...' : fee === null ? t('send.feeNote') : `≈ ${money.both(fee, true)}`
  const recipientOk = recipient === 'ok'

  return (
    <div className="splurge-grid">
      <div className="splurge-col splurge-left">
        {/* A. Balance overview */}
        <div className="splurge-hero">
          <section className="card-hero flex flex-col p-5 sm:p-6" aria-label={t('send.balance')}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="label flex min-w-0 items-center gap-2">
                <Wallet className="size-4 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden />
                <span className="truncate">{t('send.balance')}</span>
              </h2>
              <BalanceToggle />
            </div>
            <div className="py-6">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                {balance === undefined ? (
                  <span className="inline-block h-10 w-40 rounded-xl motion-safe:animate-pulse sm:h-12" style={{ background: 'var(--surface-muted)' }} role="status" aria-label={t('common.updating')} />
                ) : (
                  <span className="display min-w-0 break-all text-4xl font-bold leading-none tabular-nums sm:text-5xl 2xl:text-6xl">{hidden ? MASKED : money.num(bal)}</span>
                )}
                <span className="text-base font-semibold" style={{ color: 'var(--accent)' }}>
                  USDC
                </span>
              </div>
              {vndOf(bal) && (
                <p className="mt-1.5 text-base font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
                  ≈ {hidden ? MASKED : vndOf(bal)}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="chip">
                <span className="size-2 rounded-full" style={{ background: 'var(--mint)' }} aria-hidden />
                <span className="text-xs" style={{ color: 'var(--muted)' }}>
                  {t('send.network')}
                </span>
                <span className="font-bold" style={{ color: 'var(--ink)' }}>
                  {network}
                </span>
              </span>
              {address && (
                <span className="chip">
                  <span className="text-xs" style={{ color: 'var(--muted)' }}>
                    {t('send.from')}
                  </span>
                  <ShortHex value={address} kind="address" />
                </span>
              )}
            </div>
          </section>
        </div>

        {/* D. Gas and transfer summary */}
        <div className="splurge-stats">
          <section className="card p-5 sm:p-6" aria-label={t('send.summaryTitle')}>
            <h2 className="label">{t('send.summaryTitle')}</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <Row
                label={t('send.amountLabel')}
                value={
                  <span className="font-semibold tabular-nums">
                    {amount !== null ? money.usdc(amount, true) : '—'}
                    {amount !== null && vndOf(amount) && (
                      <span className="block text-xs font-normal" style={{ color: 'var(--muted)' }}>
                        ≈ {vndOf(amount)}
                      </span>
                    )}
                  </span>
                }
              />
              <Row label={t('send.fee')} value={<span className="tabular-nums">{step === 'confirm' ? feeText : t('send.summaryFeeLater')}</span>} />
              <Row label={t('send.summaryReserve')} value={<span className="font-semibold tabular-nums">{money.usdc(GAS_RESERVE, true)}</span>} />
              <Row label={t('send.summaryMax')} value={<span className="font-semibold tabular-nums">{hidden ? `${MASKED} USDC` : money.usdc(maxSendable, true)}</span>} />
              <Row label={t('send.afterBalance')} value={<span className="font-semibold tabular-nums">{afterBalance === null ? '—' : hidden ? `${MASKED} USDC` : money.usdc(afterBalance, true)}</span>} />
            </dl>
            <p className="mt-4 flex items-start gap-2 text-pretty text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {t('send.summaryWhy', { reserve: money.usdc(GAS_RESERVE, true) })}
            </p>
          </section>
        </div>
      </div>

      <div className="splurge-col splurge-right">
        <div className="splurge-action space-y-4">
          <section className="card space-y-4 p-5 sm:p-6" aria-label={t('send.title')}>
            <ol className="flex items-center gap-2 rounded-2xl p-3" aria-label={t('send.title')} style={{ background: 'var(--surface-muted)' }}>
              <StepDot n={1} label={t('send.stepDetails')} state={step === 'form' ? 'active' : 'done'} />
              <li className="h-px flex-1" style={{ background: 'var(--border-strong)', opacity: 0.35 }} aria-hidden />
              <StepDot n={2} label={t('send.stepReview')} state={step === 'confirm' ? 'active' : 'todo'} />
            </ol>

            {step === 'form' ? (
              <>
                {/* B. Recipient */}
                <div>
                  <label className="label" htmlFor="send-to">
                    {t('send.to')}
                  </label>
                  <span
                    className="inner relative mt-2 flex items-center focus-within:ring-2 focus-within:ring-[var(--focus)]"
                    style={{ borderColor: addressError ? 'var(--danger)' : recipientOk ? 'var(--success)' : undefined }}
                  >
                    <input
                      id="send-to"
                      value={to}
                      onChange={(e) => setTo(e.target.value)}
                      onBlur={() => setTouchedTo(true)}
                      placeholder="0x…"
                      spellCheck={false}
                      autoCapitalize="off"
                      autoCorrect="off"
                      aria-invalid={addressError !== null}
                      className="mono min-h-[52px] w-full min-w-0 rounded-[14px] bg-transparent pl-3.5 pr-11 text-sm outline-none"
                      style={{ color: 'var(--ink)' }}
                    />
                    <span className="pointer-events-none absolute right-3.5" aria-hidden>
                      {recipientOk ? <CheckCircle2 className="size-5" style={{ color: 'var(--success)' }} /> : addressError ? <CircleAlert className="size-5" style={{ color: 'var(--danger)' }} /> : null}
                    </span>
                  </span>
                  {addressError ? (
                    <span className="mt-1.5 flex items-start gap-1.5 text-xs" style={{ color: 'var(--danger)' }} role="alert">
                      {addressError}
                    </span>
                  ) : recipientOk ? (
                    <span className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--success)' }}>
                      <CheckCircle2 className="size-3.5" aria-hidden /> {t('send.addressOk')}
                    </span>
                  ) : (
                    <span className="mt-1.5 block text-xs" style={{ color: 'var(--subtle)' }}>
                      {t('send.addressHint')}
                    </span>
                  )}
                </div>

                {/* C. Amount */}
                <div>
                  <label className="label" htmlFor="send-amount">
                    {t('send.amount')}
                  </label>
                  <span
                    className="inner relative mt-2 flex items-center focus-within:ring-2 focus-within:ring-[var(--focus)]"
                    style={{ borderColor: amountError ? 'var(--danger)' : undefined }}
                  >
                    <input
                      id="send-amount"
                      inputMode="decimal"
                      value={amountText}
                      onChange={(e) => {
                        const v = e.target.value.replace(/[^0-9.]/g, '')
                        if (v === '' || /^\d*\.?\d{0,6}$/.test(v)) setAmountText(v)
                      }}
                      placeholder="0.00"
                      aria-invalid={amountError !== null}
                      className="display min-h-[60px] w-full min-w-0 rounded-[14px] bg-transparent pl-4 pr-2 text-2xl font-bold tabular-nums outline-none"
                      style={{ color: 'var(--ink)' }}
                    />
                    <span className="shrink-0 pr-2 text-sm font-semibold" style={{ color: 'var(--subtle)' }} aria-hidden>
                      USDC
                    </span>
                    <button
                      type="button"
                      className="btn-ghost mr-2 !min-h-[44px] shrink-0 px-4 disabled:opacity-40"
                      disabled={maxSendable === 0n}
                      onClick={() => setAmountText(fmtUsdcExact(maxSendable))}
                    >
                      {t('send.max')}
                    </button>
                  </span>
                  {amount !== null && vndOf(amount) && (
                    <span className="mt-1.5 block text-sm font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
                      ≈ {vndOf(amount)}
                    </span>
                  )}
                  {amountError ? (
                    <span className="mt-1.5 block text-xs" style={{ color: 'var(--danger)' }} role="alert">
                      {amountError}
                    </span>
                  ) : (
                    <span className="mt-1.5 block text-xs" style={{ color: 'var(--subtle)' }}>
                      {t('send.reserveNote', { reserve: money.usdc(GAS_RESERVE, true) })}
                    </span>
                  )}
                </div>

                <button className="btn-primary" disabled={!canReview} onClick={() => void review()}>
                  <Send className="size-4" /> {t('send.review')}
                </button>
              </>
            ) : (
              /* E. Transaction review */
              <div className="space-y-4">
                <div>
                  <h2 className="display text-xl font-bold">{t('send.confirmTitle')}</h2>
                  <p className="text-pretty text-xs" style={{ color: 'var(--muted)' }}>
                    {t('send.confirmHint')}
                  </p>
                </div>
                <div className="rounded-2xl px-4 py-3" style={{ background: 'var(--surface-strong)', border: '1px solid var(--border)' }}>
                  <div className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                    {t('send.amountLabel')}
                  </div>
                  <div className="display mt-0.5 break-words text-3xl font-bold tabular-nums">{amount !== null ? money.usdc(amount, true) : '-'}</div>
                  {amount !== null && vndOf(amount) && (
                    <div className="text-sm font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
                      ≈ {vndOf(amount)}
                    </div>
                  )}
                </div>
                <dl className="inner space-y-3 p-4 text-sm">
                  <Row label={t('send.from')} value={address ? <ShortHex value={address} kind="address" /> : '-'} />
                  <Row label={t('send.toLabel')} value={toAddress ? <ShortHex value={toAddress} kind="address" /> : '-'} />
                  <Row label={t('send.network')} value={<span className="font-semibold">{network}</span>} />
                  <Row
                    label={t('send.fee')}
                    value={
                      <span className="tabular-nums">
                        {feeText}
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

          <SendStatus tx={runner.tx} onRetry={() => void runner.retry()} onClose={runner.dismiss} />
        </div>
      </div>

      <div className="splurge-history">
        <TransferHistory records={history.records} onSaveNote={history.setNote} />
      </div>
    </div>
  )
}

function StepDot({ n, label, state }: { n: 1 | 2; label: string; state: 'done' | 'active' | 'todo' }) {
  const done = state === 'done'
  const active = state === 'active'
  return (
    <li className="flex min-w-0 items-center gap-2" aria-current={active ? 'step' : undefined}>
      <span
        className="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold"
        style={{
          background: done ? 'var(--paid)' : active ? 'var(--accent)' : 'var(--surface-strong)',
          color: done ? 'var(--on-status)' : active ? 'var(--on-accent)' : 'var(--muted)',
        }}
      >
        {done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : n}
      </span>
      <span className="min-w-0 text-balance text-xs font-semibold leading-tight" style={{ color: active || done ? 'var(--ink)' : 'var(--muted)' }}>
        {label}
      </span>
    </li>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
      <dt className="min-w-0 text-pretty" style={{ color: 'var(--muted)' }}>
        {label}
      </dt>
      <dd className="max-w-[60vw] text-right">{value}</dd>
    </div>
  )
}
