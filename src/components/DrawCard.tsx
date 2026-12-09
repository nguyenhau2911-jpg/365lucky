import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { CheckCircle2, Clock, Dices, KeyRound, Loader2, PartyPopper, ShieldCheck, Square, TriangleAlert, Wallet } from 'lucide-react'
import { ConnectKitButton } from 'connectkit'
import { useAccount, usePublicClient, useSwitchChain } from 'wagmi'
import { BackupImportButton } from '@/components/BackupImportButton'
import { PigIcon } from '@/components/Mascot'
import { NumberRoller } from '@/components/NumberRoller'
import { StickyAction } from '@/components/StickyAction'
import { useMoney } from '@/hooks/useMoney'
import { useI18n } from '@/i18n'
import { exportBackupFile, markBackupReminded, wasBackupReminded } from '@/lib/backupIo'
import { toast } from '@/lib/toast'
import type { SavingsView } from '@/hooks/useSavings'
import type { useSavingsTx } from '@/hooks/useSavingsTx'
import {
  CHAIN_ID,
  DrawState,
  PLAN_LENGTH,
  PlanStatus,
  fmtCountdown,
  loadSecret,
  vndFor,
} from '@/lib/savings'

type Actions = ReturnType<typeof useSavingsTx>

function useNowSeconds() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000)
    return () => clearInterval(id)
  }, [])
  return now
}

function Spinner() {
  return <Loader2 className="size-4 animate-spin" />
}

/**
 * The frame of every state: the highest card on the page. It holds the greeting (when connected), a small caption for the
 * state, and the state's own content, with the main action last. The id is what the history card scrolls to.
 */
function Shell({ label, hero, children }: { label: string; hero?: ReactNode; children: ReactNode }) {
  return (
    <section id="draw-card" className="card-hero draw-shell scroll-mt-24 p-5 sm:p-6">
      {hero && <div className="mb-4">{hero}</div>}
      <div className="label mb-2 !text-xs">{label}</div>
      {children}
    </section>
  )
}

/** The time until the next day starts. It keeps its own one-second clock, so only this small piece re-renders every second. */
function Countdown({ nextDayStart }: { nextDayStart: number }) {
  const now = useNowSeconds()
  return <span className="mono text-base font-semibold tabular-nums">{fmtCountdown(nextDayStart - now)}</span>
}

/** A round badge with an icon: the same shape for every state, so the eye finds the state first. */
function Badge({ tone, children }: { tone: 'warn' | 'mint' | 'gold' | 'danger'; children: ReactNode }) {
  const color = tone === 'warn' ? 'var(--warn)' : tone === 'mint' ? 'var(--mint-ink)' : tone === 'danger' ? 'var(--danger)' : 'var(--accent)'
  const bg = tone === 'warn' ? 'var(--warn-bg)' : tone === 'mint' ? 'var(--mint-bg)' : tone === 'danger' ? 'var(--danger-bg)' : 'rgba(247, 198, 90, 0.16)'
  return (
    <span className="flex size-14 shrink-0 items-center justify-center rounded-full" style={{ background: bg, color }} aria-hidden>
      {children}
    </span>
  )
}

/** The lucky number as big gold tiles, one per digit. */
function NumberTiles({ value, size = 'md' }: { value: number; size?: 'md' | 'lg' }) {
  return (
    <div className="flex items-center gap-2">
      {String(value)
        .split('')
        .map((digit, i) => (
          <div
            key={`${value}-${i}`}
            className={`flex items-center justify-center rounded-2xl ${size === 'lg' ? 'h-[4.5rem] w-14' : 'h-16 w-12'}`}
            style={{ background: 'var(--accent-gradient)', color: 'var(--on-accent)', boxShadow: 'var(--card-shadow)' }}
          >
            <span className={`display font-bold tabular-nums ${size === 'lg' ? 'text-5xl' : 'text-4xl'}`}>{digit}</span>
          </div>
        ))}
    </div>
  )
}

/** Three question marks where the number will appear: a hint of what is coming, nothing more. */
function NumberHint() {
  return (
    <div className="flex items-center gap-2" aria-hidden>
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex h-16 w-12 items-center justify-center rounded-2xl" style={{ background: 'var(--surface-muted)', border: '1px dashed var(--hero-border)', color: 'var(--accent)' }}>
          <span className="display text-3xl font-bold">?</span>
        </div>
      ))}
    </div>
  )
}

interface DrawCardProps {
  view: SavingsView
  actions: Actions
  /** Float the main action near the bottom on phones. Off when the card is shown inside a sheet. */
  sticky?: boolean
  /** The greeting and today's summary, shown at the top of the same card. */
  hero?: ReactNode
}

export function DrawCard({ view, actions, sticky = true, hero }: DrawCardProps) {
  const { isConnected, chainId } = useAccount()
  const { switchChain, isPending: switching } = useSwitchChain()
  const publicClient = usePublicClient({ chainId: CHAIN_ID })
  const { t } = useI18n()
  const m = useMoney()
  const { plan, drawState, draws, vndPerUsdc, targetRaw, balance, allowance, nextDayStart, address, planId } = view
  const { busy } = actions
  const [phase, setPhase] = useState<'idle' | 'spinning'>('idle')
  const [stopping, setStopping] = useState(false)
  // Re-render after a backup is restored, so the draw can continue at once.
  const [, bump] = useState(0)

  if (!isConnected) {
    return (
      <Shell label={t('draw.today')}>
        <div className="draw-split">
          <PigIcon happy className="mx-auto size-24 sm:size-28" />
          <div>
            <h2 className="display text-balance text-3xl font-bold">{t('draw.connect.title')}</h2>
            <p className="mt-2 text-pretty text-sm" style={{ color: 'var(--muted)' }}>
              {t('draw.connect.body')}
            </p>
            <div className="mt-5">
              <ConnectKitButton.Custom>
                {({ show }) => (
                  <button className="btn-primary" onClick={show}>
                    <Wallet className="size-5" aria-hidden /> {t('draw.connect.button')}
                  </button>
                )}
              </ConnectKitButton.Custom>
            </div>
          </div>
        </div>
      </Shell>
    )
  }

  if (chainId !== CHAIN_ID) {
    return (
      <Shell hero={hero} label={t('draw.wrong.label')}>
        <div className="draw-split">
          <Badge tone="warn">
            <TriangleAlert className="size-7" />
          </Badge>
          <div>
            <h2 className="display text-balance text-2xl font-bold">{t('draw.wrong.title')}</h2>
            <p className="mt-2 text-pretty text-sm" style={{ color: 'var(--muted)' }}>
              {t('draw.wrong.body')}
            </p>
            <button className="btn-primary mt-5" disabled={switching} onClick={() => switchChain({ chainId: CHAIN_ID })}>
              {switching ? <Spinner /> : null} {t('draw.wrong.button')}
            </button>
          </div>
        </div>
      </Shell>
    )
  }

  if (view.isLoading || !plan || vndPerUsdc === undefined) {
    return (
      <Shell hero={hero} label={t('draw.today')}>
        <div className="space-y-3" aria-busy="true">
          <div className="h-8 w-2/3 animate-pulse rounded-xl" style={{ background: 'var(--surface-muted)' }} />
          <div className="h-4 w-full animate-pulse rounded-full" style={{ background: 'var(--surface-muted)' }} />
          <div className="h-14 w-full animate-pulse rounded-2xl" style={{ background: 'var(--surface-muted)' }} />
        </div>
      </Shell>
    )
  }

  const lastDraw = draws[draws.length - 1]
  const todayDay = nextDayStart > 0 ? nextDayStart / 86_400 - 1 : 0
  const drewToday = lastDraw !== undefined && Number(lastDraw.day) === todayDay
  const hasSecret = address ? Boolean(loadSecret(address, plan.commitment)) : false
  // One approval for the whole plan, so each day needs a single signature.
  const budget = (targetRaw ?? 0n) + BigInt(PLAN_LENGTH) - plan.totalDeposited

  /* ---- no plan yet ---- */
  if (drawState === DrawState.NoPlan) {
    const ended = plan.status === PlanStatus.Withdrawn || plan.status === PlanStatus.Cancelled
    const start = async () => {
      const ok = await actions.startPlan()
      if (!ok) return
      // Once per wallet: the secret for the next draw lives only in this browser, so ask for a backup.
      if (address && !wasBackupReminded(address)) {
        markBackupReminded(address)
        toast.show({
          tone: 'info',
          kind: 'milestone',
          title: t('backup.reminder.title'),
          body: t('backup.reminder.body'),
          actions: [{ label: t('backup.reminder.action'), onClick: () => void exportBackupFile(address) }],
        })
      }
      await actions.approveUsdc((targetRaw ?? 0n) + BigInt(PLAN_LENGTH))
    }
    return (
      <Shell hero={hero} label={ended ? t('draw.none.labelEnded') : t('draw.none.labelNew')}>
        <h2 className="display text-balance text-3xl font-bold">{ended ? t('draw.none.titleEnded') : t('draw.none.titleNew')}</h2>
        <ul className="mt-3 space-y-2 text-sm" style={{ color: 'var(--ink-2)' }}>
          <li className="flex items-start gap-2.5">
            <Dices className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden />
            <span className="text-pretty">{t('draw.none.how1')}</span>
          </li>
          <li className="flex items-start gap-2.5">
            <Wallet className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden />
            <span className="text-pretty">{t('draw.none.how2')}</span>
          </li>
        </ul>
        <div className="mt-auto pt-5">
          <StickyAction sticky={sticky}>
          <button className="btn-primary" disabled={busy} onClick={() => void start()}>
            {busy ? <Spinner /> : null} {t('draw.none.start')}
          </button>
          </StickyAction>
        </div>
        <p className="mt-3 flex items-start gap-1.5 text-pretty text-xs" style={{ color: 'var(--subtle)' }}>
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {t('draw.none.sigNote')}
        </p>
      </Shell>
    )
  }

  /* ---- all 365 numbers done ---- */
  if (drawState === DrawState.Completed) {
    return (
      <Shell hero={hero} label={t('draw.done.label')}>
        <div className="draw-split">
          <Badge tone="mint">
            <PartyPopper className="size-7" />
          </Badge>
          <div>
            <h2 className="display text-balance text-2xl font-bold sm:text-3xl">{t('draw.done.title')}</h2>
            <p className="mt-2 text-pretty text-sm" style={{ color: 'var(--muted)' }}>
              {t('draw.done.body', { amount: m.both(plan.totalDeposited) })}
            </p>
          </div>
        </div>
        <div className="mt-auto pt-5">
          <StickyAction sticky={sticky}>
          <button className="btn-primary" disabled={busy} onClick={() => void actions.withdraw()}>
            {busy ? <Spinner /> : null} {t('draw.done.button')}
          </button>
          </StickyAction>
        </div>
      </Shell>
    )
  }

  /* ---- a number is locked: it must be paid, today or any later day ---- */
  if (drawState === DrawState.DepositDue && plan.pendingNumber > 0) {
    const need = plan.pendingAmount
    const funded = (balance ?? 0n) >= need
    const approved = (allowance ?? 0n) >= need
    const payNow = async () => {
      if (!approved) {
        const ok = await actions.approveUsdc(budget > need ? budget : need)
        if (!ok) return
      }
      await actions.deposit({ planId, number: plan.pendingNumber })
    }
    return (
      <Shell hero={hero} label={t('draw.pay.title')}>
        <motion.div key={plan.pendingNumber} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.25 }}>
          <div className="draw-split">
            <div role="status" aria-label={`${t('draw.pay.title')}: ${plan.pendingNumber}`}>
              <NumberTiles value={plan.pendingNumber} size="lg" />
            </div>
            <div>
              <div className="label !text-xs">{t('draw.pay.amount')}</div>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <span className="display text-4xl font-bold leading-none tabular-nums sm:text-5xl">{m.num(need, true)}</span>
                <span className="text-lg font-semibold" style={{ color: 'var(--subtle)' }}>
                  USDC
                </span>
              </div>
              {m.showVnd && (
                <div className="mt-1 text-base font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
                  ≈ {m.vnd(vndFor(plan.pendingNumber))}
                </div>
              )}
            </div>
          </div>
        </motion.div>

        {/* One approval for the whole plan comes first, only the first time. The button below does both, in this order. */}
        {!approved && (
          <ol className="mt-4 grid gap-2 text-sm font-medium sm:grid-cols-2" aria-label={t('draw.due.approve')}>
            <li className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ background: 'var(--surface-strong)', border: '1px solid var(--hero-border)' }}>
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold" style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}>
                1
              </span>
              {t('draw.due.approve')}
            </li>
            <li className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ background: 'var(--surface-strong)', border: '1px solid var(--border)', color: 'var(--muted)' }}>
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold" style={{ background: 'var(--surface-muted)' }}>
                2
              </span>
              {t('draw.due.step2')}
            </li>
          </ol>
        )}

        <p className="mt-3 flex items-start gap-2 text-sm font-medium" style={{ color: 'var(--warn)' }}>
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t('draw.pay.mustPay')}
        </p>
        {!funded && (
          <p className="mt-2 flex items-start gap-2 text-xs" style={{ color: 'var(--danger)' }}>
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {t('draw.due.lowBalance', { balance: m.both(balance ?? 0n) })}
          </p>
        )}
        <div className="mt-auto pt-5">
          <StickyAction sticky={sticky}>
          <button className="btn-primary" disabled={busy || !funded} onClick={() => void payNow()}>
            {busy ? <Spinner /> : null} {t('draw.due.pay')}
          </button>
          </StickyAction>
        </div>
        <div className="mt-3 space-y-1 text-pretty text-xs" style={{ color: 'var(--subtle)' }}>
          <p>{t('draw.due.carry')}</p>
          {!approved && <p>{t('draw.due.approveNote', { amount: m.both(budget > need ? budget : need) })}</p>}
        </div>
      </Shell>
    )
  }

  /* ---- drew and deposited today, see you tomorrow (no button) ---- */
  if (drawState === DrawState.DoneToday || (drawState === DrawState.WaitingForBlock && drewToday && !view.instantDraws)) {
    return (
      <Shell hero={hero} label={t('draw.today')}>
        <div className="draw-split">
          {lastDraw ? (
            <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.25 }}>
              <NumberTiles value={Number(lastDraw.number)} size="lg" />
            </motion.div>
          ) : (
            <Badge tone="mint">
              <CheckCircle2 className="size-7" />
            </Badge>
          )}
          <div>
            <span className="chip chip-mint">
              <CheckCircle2 className="size-3.5" aria-hidden />
              {t('draw.already.done')}
            </span>
            <h2 className="display mt-2 text-balance text-2xl font-bold sm:text-3xl">{t('draw.already.title')}</h2>
            {lastDraw && (
              <p className="mt-1 text-pretty text-sm tabular-nums" style={{ color: 'var(--muted)' }}>
                {t('draw.already.body', { n: lastDraw.number, amount: m.both(lastDraw.amount) })}
              </p>
            )}
          </div>
        </div>
        <div className="mt-auto pt-5">
          <div className="inner flex items-center justify-between p-3.5 text-sm" role="timer">
            <span className="flex items-center gap-1.5" style={{ color: 'var(--muted)' }}>
              <Clock className="size-4" aria-hidden /> {t('draw.already.next')}
            </span>
            <Countdown nextDayStart={nextDayStart} />
          </div>
        </div>
      </Shell>
    )
  }

  /* ---- the secret for this draw is missing in this browser ---- */
  if (drawState === DrawState.NeedsCommit || (drawState === DrawState.ReadyToDraw && !hasSecret)) {
    return (
      <Shell hero={hero} label={t('draw.today')}>
        <div className="draw-split">
          <Badge tone="warn">
            <KeyRound className="size-7" />
          </Badge>
          <div>
            <h2 className="display text-balance text-xl font-bold sm:text-2xl">{t('draw.recover.title')}</h2>
            <p className="mt-2 text-pretty text-sm" style={{ color: 'var(--muted)' }}>
              {t('draw.recover.body')}
            </p>
          </div>
        </div>
        <div className="mt-auto pt-5">
          <StickyAction sticky={sticky}>
          <button className="btn-primary" disabled={busy} onClick={() => void actions.recommit()}>
            {busy ? <Spinner /> : <KeyRound className="size-4" />} {t('draw.recover.button')}
          </button>
          </StickyAction>
        </div>
        <div className="mt-2">
          <BackupImportButton onImported={() => bump((n) => n + 1)} />
        </div>
      </Shell>
    )
  }

  /* ---- getting ready: one block must pass (no signature) ---- */
  if (drawState === DrawState.WaitingForBlock) {
    return (
      <Shell hero={hero} label={t('draw.today')}>
        <NumberRoller />
        <h2 className="display mt-3 text-balance text-center text-2xl font-bold">{t('draw.prepare.title')}</h2>
        <p className="mt-1 text-pretty text-center text-sm" style={{ color: 'var(--muted)' }}>
          {t('draw.prepare.body')}
        </p>
        <div className="inner mt-4 flex items-center justify-center gap-2 p-3 text-sm" role="status" aria-live="polite">
          <Spinner /> {t('draw.wait.waitingBlock')}
        </div>
      </Shell>
    )
  }

  /* ---- ready to draw: Quay, Dừng, sign once to lock the number, then pay it ---- */
  const stopAndLock = async () => {
    if (!address || !publicClient) return
    const secret = loadSecret(address, plan.commitment)
    if (!secret) return
    setStopping(true)
    try {
      // The number comes from your secret and the latest block. It stays hidden until the lock is on chain.
      const anchorBlock = await publicClient.getBlockNumber()
      const ok = await actions.lockNumber({ secret, anchorBlock })
      if (ok) setPhase('idle')
    } catch {
      // The wallet or the network refused. The banner above explains why, and you can press Stop again.
    } finally {
      setStopping(false)
    }
  }

  if (phase === 'spinning') {
    const walletPhase = actions.tx.phase
    const status =
      walletPhase === 'wallet' ? t('tx.confirmWallet') : walletPhase === 'confirming' ? t('tx.waiting') : null
    return (
      <Shell hero={hero} label={t('draw.today')}>
        <NumberRoller />
        <h2 className="display mt-3 text-balance text-center text-2xl font-bold">{t('draw.roll.title')}</h2>
        <p className="mt-1 text-pretty text-center text-sm" style={{ color: 'var(--muted)' }}>
          {t('draw.spin.hint')}
        </p>
        {status && (
          <div className="inner mt-4 flex items-center justify-center gap-2 p-3 text-sm" role="status" aria-live="polite">
            <Spinner /> {status}
          </div>
        )}
        <div className="mt-auto pt-5">
          <StickyAction sticky={sticky}>
          <button className="btn-primary" disabled={stopping || busy} onClick={() => void stopAndLock()}>
            {stopping || busy ? <Spinner /> : <Square className="size-4" fill="currentColor" />} {t('draw.stop.button')}
          </button>
          </StickyAction>
        </div>
      </Shell>
    )
  }

  return (
    <Shell hero={hero} label={t('draw.today')}>
      <div className="draw-split">
        <NumberHint />
        <div>
          <h2 className="display text-balance text-2xl font-bold sm:text-3xl">
            {plan.drawCount === 0 ? t('draw.can.titleFirst') : t('draw.can.titleNext')}
          </h2>
          <p className="mt-1.5 text-pretty text-sm" style={{ color: 'var(--muted)' }}>
            {t('draw.can.body', { n: plan.remaining })}
          </p>
        </div>
      </div>
      <div className="mt-auto pt-5">
        <StickyAction sticky={sticky}>
          <button className="btn-primary" onClick={() => setPhase('spinning')}>
            <Dices className="size-5" aria-hidden /> {t('draw.can.button')}
          </button>
        </StickyAction>
      </div>
    </Shell>
  )
}
