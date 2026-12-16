import { useEffect, useState } from 'react'
import { useAccount } from 'wagmi'
import { useNow } from '@/hooks/useNow'
import { ArrowDownToLine, ArrowUpFromLine, Check, CircleAlert, Loader2, ShieldCheck } from 'lucide-react'
import { FREE_SAVINGS_ADDRESS, MAX_NOTE_BYTES, useFreeSavings } from '@/hooks/useFreeSavings'
import { useFreeToasts, type FreeStep } from '@/hooks/useFreeToasts'
import { FreeHistory } from '@/components/FreeHistory'
import { FreeStats } from '@/components/FreeStats'
import { FreeGoals } from '@/components/FreeGoals'
import { useFreeGoals } from '@/hooks/useFreeGoals'
import { FreeReceipt, FreeTxStatus } from '@/components/FreeReceipt'
import { FreeHero } from '@/components/FreeHero'
import { useMoney } from '@/hooks/useMoney'
import { useI18n } from '@/i18n'
import { useVndRate } from '@/hooks/useVndRate'
import { fmtUsdcExact, usdcToVnd } from '@/lib/savings'
import { MASKED, useAmountCurrency, useHideBalance, type AmountCurrency } from '@/lib/prefs'
import { nowMs as stampNow } from '@/lib/format'
import { parseUsdc } from '@/onchain-money'

const encoder = new TextEncoder()

/** One-tap VND amounts for a deposit. */
const QUICK_VND = [20_000, 50_000, 100_000, 200_000] as const
/** One-tap USDC amounts when the unit is USDC. */
const QUICK_USDC = ['1', '2', '5', '10'] as const

type Rounding = 'up' | 'down'

/** Turns what you typed (USDC or whole VND) into raw USDC units; null if invalid or zero. */
function toRaw(text: string, currency: AmountCurrency, rate: bigint | undefined, rounding: Rounding): bigint | null {
  const trimmed = text.trim()
  try {
    if (currency === 'USDC') {
      const value = parseUsdc(trimmed)
      return value > 0n ? value : null
    }
    if (rate === undefined || !/^\d+$/.test(trimmed)) return null
    const scaled = BigInt(trimmed) * 10n ** 6n
    const value = rounding === 'up' ? (scaled + rate - 1n) / rate : scaled / rate
    return value > 0n ? value : null
  } catch {
    return null
  }
}

/** Cuts a note to at most `max` bytes so an over-long note can never stop a withdrawal. */
function clipToBytes(text: string, max: number): string {
  const encoder = new TextEncoder()
  let out = text
  while (encoder.encode(out).length > max) out = out.slice(0, -1)
  return out
}

export function FreeSavingsPanel() {
  const { t } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()
  const free = useFreeSavings()
  const { address } = useAccount()
  const goals = useFreeGoals(address)
  const nowMs = useNow(60)
  const rate = useVndRate()
  const { currency } = useAmountCurrency()
  const [texts, setTexts] = useState<Record<AmountCurrency, string>>({ USDC: '', VND: '' })
  const [note, setNote] = useState('')
  const [touched, setTouched] = useState(false)
  const [mode, setMode] = useState<'deposit' | 'withdraw'>('deposit')
  const amountText = texts[currency]
  const [reviewing, setReviewing] = useState(false)
  // Which status strip you closed (display only).
  const [closedStatus, setClosedStatus] = useState<string | null>(null)
  // The confirmation card shown after a deposit goes through.
  const [receipt, setReceipt] = useState<{ amount: bigint; at: number; hash: `0x${string}` | undefined } | null>(null)
  // What the last action was, so the notice can name it and its amount.
  const [ctx, setCtx] = useState<{ step: FreeStep; amount: bigint; after: bigint | null } | null>(null)
  const setAmountText = (v: string) => {
    setReviewing(false)
    setTexts((prev) => ({ ...prev, [currency]: v }))
  }
  const [fee, setFee] = useState<{ key: string; value: bigint | null } | undefined>(undefined)

  // Deposits round up and withdrawals round down, so VND amounts never move more than you ask for.
  const depositAmount = toRaw(amountText, currency, rate, 'up')
  const withdrawAmount = toRaw(amountText, currency, rate, 'down')
  const noteBytes = encoder.encode(note).length
  const balance = free.balance ?? 0n
  const wallet = free.walletBalance ?? 0n
  const needsApproval = depositAmount !== null && (free.allowance ?? 0n) < depositAmount
  const step = needsApproval ? 'approve' : 'deposit'
  // The fee shown is for the next transaction: allow or deposit when saving, withdraw when taking money out.
  const feeStep = mode === 'withdraw' ? 'withdraw' : step
  const feeAmount = mode === 'withdraw' ? withdrawAmount : depositAmount
  const feeKey = `${feeStep}:${feeAmount}`
  const feeNow = fee?.key === feeKey ? fee.value : undefined
  const { estimateStep } = free

  // Estimate the network fee of the next step a moment after the amount settles.
  useEffect(() => {
    if (feeAmount === null) return
    let alive = true
    const id = setTimeout(() => {
      void estimateStep(feeStep, feeAmount, note.trim()).then((value) => {
        if (alive) setFee({ key: feeKey, value })
      })
    }, 400)
    return () => {
      alive = false
      clearTimeout(id)
    }
  }, [feeAmount, feeStep, feeKey, note, estimateStep])

  let error: string | null = null
  if (touched && (mode === 'deposit' ? depositAmount : withdrawAmount) === null) error = currency === 'VND' ? t('free.errAmountVnd') : t('free.errAmount')
  else if (mode === 'deposit' && noteBytes > MAX_NOTE_BYTES) error = t('free.errNote', { max: MAX_NOTE_BYTES })

  const gasShort = mode === 'withdraw' && typeof feeNow === 'bigint' && wallet < feeNow
  const canWithdraw = withdrawAmount !== null && !free.busy && withdrawAmount <= balance && !gasShort
  const walletShort = depositAmount !== null && depositAmount > wallet
  const feeShort = depositAmount !== null && !walletShort && typeof feeNow === 'bigint' && depositAmount + feeNow > wallet
  const balanceShort = withdrawAmount !== null && withdrawAmount > balance
  const canDeposit = depositAmount !== null && noteBytes <= MAX_NOTE_BYTES && !free.busy && depositAmount <= wallet && !feeShort
  const overBalance = mode === 'deposit' ? walletShort : balanceShort

  const fillMax = () => setAmountText(currency === 'VND' ? String(rate === undefined ? 0 : usdcToVnd(balance, rate)) : fmtUsdcExact(balance))

  const afterSuccess = (ok: boolean) => {
    if (ok) {
      setTexts({ USDC: '', VND: '' })
      setNote('')
      setTouched(false)
    }
  }

  const onDeposit = async () => {
    setTouched(true)
    if (depositAmount === null) return
    setReceipt(null)
    if (needsApproval) {
      setCtx({ step: 'approve', amount: depositAmount, after: null })
      await free.approve(depositAmount)
      return
    }
    setCtx({ step: 'deposit', amount: depositAmount, after: null })
    const ok = await free.deposit(depositAmount, note.trim())
    if (ok) {
      setReceipt({ amount: depositAmount, at: stampNow(), hash: free.lastHash() })
    }
    afterSuccess(ok)
  }

  // Trying again after an error: a deposit that now goes through gets its confirmation card too.
  const retry = async () => {
    const ok = await free.retry()
    if (ok && ctx?.step === 'deposit') {
      setReceipt({ amount: ctx.amount, at: stampNow(), hash: free.lastHash() })
      afterSuccess(true)
    }
  }

  useFreeToasts({
    tx: free.tx,
    step: ctx?.step ?? null,
    amount: ctx?.amount ?? null,
    after: ctx?.after ?? null,
    onRetry: () => void retry(),
    hideDepositSuccess: receipt !== null,
  })

  const onWithdraw = async () => {
    setTouched(true)
    if (withdrawAmount === null) return
    setReceipt(null)
    setCtx({ step: 'withdraw', amount: withdrawAmount, after: balance > withdrawAmount ? balance - withdrawAmount : 0n })
    const ok = await free.withdraw(withdrawAmount, clipToBytes(note.trim(), MAX_NOTE_BYTES))
    setReviewing(false)
    afterSuccess(ok)
  }

  if (!FREE_SAVINGS_ADDRESS) {
    return (
      <p className="text-sm" style={{ color: 'var(--danger)' }}>
        {t('free.noContract')}
      </p>
    )
  }

  // Only switches the form. Nothing is sent from the two buttons in the overview.
  const pickMode = (m: 'deposit' | 'withdraw') => {
    setMode(m)
    setTouched(false)
    setReviewing(false)
    const field = document.getElementById('free-amount')
    field?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    if (window.matchMedia('(hover: hover)').matches) field?.focus({ preventScroll: true })
  }
  // The status strip names what the last action is doing now. A deposit that went through has its own receipt card.
  const statusKey = `${free.tx.phase}:${free.tx.hash ?? ''}:${ctx?.step ?? ''}`
  const showStatus = free.tx.phase !== 'idle' && ctx !== null && closedStatus !== statusKey && !(free.tx.phase === 'success' && ctx.step === 'deposit')
  const fieldLabel =
    mode === 'withdraw'
      ? currency === 'VND'
        ? t('free.amountWithdrawVnd')
        : t('free.amountWithdraw')
      : currency === 'VND'
        ? t('free.amountVnd')
        : t('free.amount')
  const feeText = feeNow === undefined ? '...' : feeNow === null ? t('send.feeNote') : `≈ ${money.both(feeNow, true)}`

  return (
    <div className="splurge-grid">
      <div className="splurge-col splurge-left">
        <div className="splurge-hero">
          <FreeHero balance={balance} wallet={wallet} balanceKnown={free.balance !== undefined} walletKnown={free.walletBalance !== undefined} mode={mode} onPick={pickMode} />
        </div>

        <div className="splurge-stats">
          <FreeStats entries={free.entries} totalCount={Number(free.count)} now={new Date(nowMs)} balance={free.balance} />
        </div>
      </div>

      <div className="splurge-col splurge-right">
        <div className="splurge-action space-y-4">
          {receipt && (
            <FreeReceipt
              amount={receipt.amount}
              at={receipt.at}
              hash={receipt.hash}
              total={free.balance}
              onMore={() => {
                setReceipt(null)
                setMode('deposit')
                document.getElementById('free-amount')?.focus()
              }}
              onClose={() => setReceipt(null)}
              onHistory={() => document.getElementById('free-history')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            />
          )}

          <section className="card space-y-4 p-5 sm:p-6" aria-label={mode === 'deposit' ? t('free.deposit') : t('free.withdraw')}>
            <div className="grid grid-cols-2 gap-1 rounded-2xl p-1" role="tablist" style={{ background: 'var(--surface-muted)' }}>
              {(['deposit', 'withdraw'] as const).map((m) => (
                <button
                  key={m}
                  role="tab"
                  aria-selected={mode === m}
                  className="min-h-[44px] rounded-xl text-sm font-semibold transition-colors"
                  style={{ background: mode === m ? 'var(--accent)' : 'transparent', color: mode === m ? 'var(--on-accent)' : 'var(--ink-2)' }}
                  onClick={() => {
                    setMode(m)
                    setTouched(false)
                    setReviewing(false)
                  }}
                >
                  {m === 'deposit' ? t('free.deposit') : t('free.withdraw')}
                </button>
              ))}
      </div>

            <div className="space-y-3">
              {mode === 'withdraw' && (
                <div className="flex items-center justify-between gap-3 rounded-2xl p-3.5" style={{ background: 'var(--mint-bg)' }}>
                  <div className="min-w-0">
                    <div className="text-xs font-medium" style={{ color: 'var(--mint-ink)' }}>
                      {t('free.canWithdraw')}
                    </div>
                    <div className="break-words text-base font-bold tabular-nums">{hidden ? `${MASKED} USDC` : money.both(balance)}</div>
                  </div>
                  <button
                    type="button"
                    className="btn-ghost shrink-0 !min-h-[44px] px-4"
                    onClick={fillMax}
                    disabled={balance === 0n}
                    aria-label={`${t('free.max')}: ${money.usdc(balance, true)}`}
                  >
                    {t('free.max')}
                  </button>
                </div>
              )}
              <label className="block">
                <span className="label">{fieldLabel}</span>
                <span
                  className="inner relative mt-2 flex items-center focus-within:ring-2 focus-within:ring-[var(--focus)]"
                  style={{ borderColor: overBalance ? 'var(--danger)' : undefined }}
                >
                  <input
                    id="free-amount"
                    inputMode={currency === 'VND' ? 'numeric' : 'decimal'}
                    value={currency === 'VND' && amountText ? Number(amountText).toLocaleString('vi-VN') : amountText}
                    onChange={(e) => {
                      if (currency === 'VND') {
                        const v = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '')
                        if (v.length <= 12) setAmountText(v)
                        return
                      }
                      const v = e.target.value.replace(/[^0-9.]/g, '')
                      if (v === '' || /^\d*\.?\d{0,6}$/.test(v)) setAmountText(v)
                    }}
                    placeholder={currency === 'VND' ? '0' : '0.00'}
                    aria-invalid={overBalance}
                    className="display min-h-[60px] w-full min-w-0 rounded-[14px] bg-transparent pl-4 pr-20 text-2xl font-bold tabular-nums outline-none"
                    style={{ color: 'var(--ink)' }}
                  />
                  <span className="pointer-events-none absolute right-4 text-sm font-semibold" style={{ color: 'var(--subtle)' }} aria-hidden>
                    {currency === 'VND' ? 'VND' : 'USDC'}
                  </span>
                </span>
                {mode === 'deposit' && (
                  <span className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label={t('free.quick')}>
                    {currency === 'VND'
                      ? QUICK_VND.map((v) => {
                          const active = amountText === String(v)
                          return (
                            <button
                              key={v}
                              type="button"
                              aria-pressed={active}
                              className="inner min-h-[44px] px-2 text-sm font-semibold tabular-nums"
                              style={{ background: active ? 'var(--accent)' : undefined, color: active ? 'var(--on-accent)' : 'var(--ink-2)', borderColor: active ? 'var(--accent)' : undefined }}
                              onClick={() => setTexts((prev) => ({ ...prev, VND: String(v) }))}
                            >
                              {money.vnd(v)}
                            </button>
                          )
                        })
                      : QUICK_USDC.map((v) => {
                          const active = amountText === v
                          return (
                            <button
                              key={v}
                              type="button"
                              aria-pressed={active}
                              className="inner min-h-[44px] px-2 text-sm font-semibold tabular-nums"
                              style={{ background: active ? 'var(--accent)' : undefined, color: active ? 'var(--on-accent)' : 'var(--ink-2)', borderColor: active ? 'var(--accent)' : undefined }}
                              onClick={() => setTexts((prev) => ({ ...prev, USDC: v }))}
                            >
                              {money.usdc(BigInt(v) * 1_000_000n)}
                            </button>
                          )
                        })}
                  </span>
                )}
                {currency === 'VND' && rate !== undefined && (
                  <span className="mt-2 block text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                    {t('free.rate', { rate: money.vnd(Number(rate)) })}
                  </span>
                )}
                {currency === 'VND' && depositAmount !== null && rate !== undefined && (
                  <span className="mt-0.5 block text-sm font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
                    {t('free.convUsdc', { usdc: money.usdc(depositAmount) })}
                  </span>
                )}
              </label>
              <label className="block">
                <span className="label">{t('free.note')}</span>
                <textarea
                  value={note}
                  onChange={(e) => {
                    setReviewing(false)
                    setNote(e.target.value)
                  }}
                  rows={2}
                  placeholder={t(mode === 'withdraw' ? 'free.notePlaceholderWithdraw' : 'free.notePlaceholder')}
                  className="inner mt-2 w-full resize-none bg-transparent px-3.5 py-3 text-sm outline-none focus:ring-2 focus:ring-[var(--focus)]"
                  style={{ color: 'var(--ink)' }}
                />
                <span className="mt-1 flex justify-between gap-3 text-xs" style={{ color: noteBytes > MAX_NOTE_BYTES ? 'var(--danger)' : 'var(--subtle)' }}>
                  <span className="text-pretty">{t('free.noteHint')}</span>
                  <span className="shrink-0 tabular-nums">
                    {noteBytes}/{MAX_NOTE_BYTES}
                  </span>
                </span>
              </label>
            </div>

            {error && <Problem text={error} small />}
            {mode === 'deposit' && walletShort && <Problem text={t('free.errWallet', { balance: money.both(wallet) })} />}
            {mode === 'deposit' && feeShort && typeof feeNow === 'bigint' && <Problem text={t('free.errFee', { fee: money.usdc(feeNow, true) })} />}
            {mode === 'withdraw' && balanceShort && <Problem text={t('free.errBalance', { balance: money.both(balance) })} />}

            {/* What the last action is doing: sits by the main button, clear of the corner where notices appear. */}
            {showStatus && ctx && (
              <FreeTxStatus tx={free.tx} step={ctx.step} amount={ctx.amount} onRetry={() => void retry()} onClose={() => setClosedStatus(statusKey)} />
            )}

            {mode === 'deposit' ? (
              <div className="space-y-3">
                <ol className="flex items-center gap-2 rounded-2xl p-3" aria-label={t('free.steps')} style={{ background: 'var(--surface-muted)' }}>
                  <StepItem n={1} label={t('free.step1')} state={depositAmount !== null && !needsApproval ? 'done' : 'active'} busy={free.busy && step === 'approve'} />
                  <li className="h-px flex-1" style={{ background: 'var(--border-strong)', opacity: 0.35 }} aria-hidden />
                  <StepItem n={2} label={t('free.step2')} state={depositAmount !== null && !needsApproval ? 'active' : 'todo'} busy={free.busy && step === 'deposit'} />
                </ol>
                {depositAmount !== null && (
                  <div className="inner space-y-2 p-3.5 text-xs">
                    <p className="flex items-start gap-2 text-pretty" style={{ color: 'var(--muted)' }}>
                      <ShieldCheck className="mt-0.5 size-3.5 shrink-0" style={{ color: 'var(--paid)' }} aria-hidden />
                      {t('free.onlyExact', { amount: money.usdc(depositAmount, true) })}
                    </p>
                    <p className="flex items-baseline justify-between gap-3 tabular-nums" style={{ color: 'var(--muted)' }}>
                      <span>{t('free.fee')}</span>
                      <span className="text-right font-semibold" style={{ color: 'var(--ink-2)' }}>
                        {feeText}
                      </span>
                    </p>
                  </div>
                )}
                <button className="btn-primary" disabled={!canDeposit} onClick={() => void onDeposit()}>
                  {free.busy ? <Loader2 className="size-4 animate-spin" /> : needsApproval ? <ShieldCheck className="size-4" /> : <ArrowDownToLine className="size-4" />}
                  <span className="truncate">{needsApproval ? t('free.step1') : t('free.step2')}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <ol className="flex items-center gap-2 rounded-2xl p-3" aria-label={t('free.steps')} style={{ background: 'var(--surface-muted)' }}>
                  <StepItem n={1} label={t('free.wStep1')} state={reviewing ? 'done' : 'active'} busy={false} />
                  <li className="h-px flex-1" style={{ background: 'var(--border-strong)', opacity: 0.35 }} aria-hidden />
                  <StepItem n={2} label={t('free.wStep2')} state={reviewing ? 'active' : 'todo'} busy={free.busy && reviewing} />
                </ol>
                {gasShort && typeof feeNow === 'bigint' && <Problem text={t('free.errGas', { fee: money.usdc(feeNow, true) })} />}
                {!reviewing ? (
                  <button
                    className="btn-primary"
                    disabled={!canWithdraw}
                    onClick={() => {
                      setTouched(true)
                      if (withdrawAmount !== null) setReviewing(true)
                    }}
                  >
                    <ArrowUpFromLine className="size-4" />
                    <span className="truncate">{t('free.wStep1')}</span>
                  </button>
                ) : (
                  withdrawAmount !== null && (
                    <div className="space-y-3" aria-live="polite">
                      <dl className="inner space-y-2.5 p-4 text-sm">
                        <div className="display text-balance text-lg font-bold leading-snug">{t('free.reviewTitle')}</div>
                        <ReviewRow k={t('free.from')} v={t('free.title')} />
                        <ReviewRow k={t('free.to')} v={t('free.walletBalance')} />
                        <ReviewRow k={t('send.amountLabel')} v={hidden ? MASKED : money.both(withdrawAmount, true)} strong />
                        <ReviewRow k={t('free.fee')} v={feeText} />
                        {note.trim() && <ReviewRow k={t('free.note')} v={note.trim()} />}
                      </dl>
                      <p className="flex items-start gap-2 text-pretty text-xs" style={{ color: 'var(--muted)' }}>
                        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" style={{ color: 'var(--paid)' }} aria-hidden />
                        {t('free.wNote')}
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[auto_1fr]">
                        <button className="btn-ghost" disabled={free.busy} onClick={() => setReviewing(false)}>
                          {t('free.back')}
                        </button>
                        <button className="btn-primary" disabled={!canWithdraw} onClick={() => void onWithdraw()}>
                          {free.busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                          <span className="truncate">{t('free.wStep2')}</span>
                        </button>
                      </div>
                    </div>
                  )
                )}
              </div>
            )}
          </section>
        </div>

        <div className="splurge-goals">
          <FreeGoals goals={goals.goals} balance={balance} onAdd={goals.add} onUpdate={goals.update} onRemove={goals.remove} />
        </div>
      </div>

      <div className="splurge-history" id="free-history">
        <FreeHistory entries={free.entries} count={free.count} user={address} loading={free.isLoading} />
      </div>
    </div>
  )
}

function Problem({ text, small }: { text: string; small?: boolean }) {
  return (
    <p
      className={`flex items-start gap-2 rounded-xl px-3 py-2.5 ${small ? 'text-xs' : 'text-sm font-medium'}`}
      style={{ color: 'var(--danger)', background: 'var(--danger-bg)' }}
      role="alert"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="min-w-0 text-pretty">{text}</span>
    </p>
  )
}

function StepItem({ n, label, state, busy }: { n: 1 | 2; label: string; state: 'done' | 'active' | 'todo'; busy: boolean }) {
  const done = state === 'done'
  const active = state === 'active'
  return (
    <li className="flex min-w-0 items-center gap-2" aria-current={active ? 'step' : undefined}>
      <span
        className="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold"
        style={{
          background: done ? 'var(--paid)' : active ? 'var(--accent)' : 'var(--surface-muted)',
          color: done ? 'var(--on-status)' : active ? 'var(--on-accent)' : 'var(--muted)',
        }}
      >
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : n}
      </span>
      <span className="min-w-0 text-balance text-xs font-semibold leading-tight" style={{ color: active || done ? 'var(--ink)' : 'var(--muted)' }}>
        {label}
      </span>
    </li>
  )
}

function ReviewRow({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="shrink-0" style={{ color: 'var(--muted)' }}>
        {k}
      </dt>
      <dd className={`min-w-0 break-words text-right tabular-nums ${strong ? 'font-bold' : 'font-medium'}`}>{v}</dd>
    </div>
  )
}
