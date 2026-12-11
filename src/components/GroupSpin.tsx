import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Dices, Gavel, Info, Share2, Volume2, VolumeX } from 'lucide-react'
import { useBlockNumber } from 'wagmi'
import { GroupWheel, type WheelSlot } from '@/components/GroupWheel'
import { GroupEmpty, GroupTitle } from '@/components/GroupUi'
import { ShortHex } from '@/components/ShortHex'
import { useMoney } from '@/hooks/useMoney'
import type { CaseView, GroupFundData, GroupWallet } from '@/hooks/useGroupFund'
import { useNow } from '@/hooks/useNow'
import { useI18n } from '@/i18n'
import { CASE_STATUS, SPIN_GRACE_SECONDS, wheelSlots } from '@/lib/groupFund'
import type { FundTexts } from '@/lib/groupText'
import { renderGroupShare } from '@/lib/groupShare'
import { useWheelSound } from '@/lib/prefs'
import { CHAIN_ID } from '@/lib/savings'
import { shareOrDownload } from '@/lib/shareCard'
import { toast } from '@/lib/toast'

interface Props {
  fundId: bigint
  data: GroupFundData
  wallet: GroupWallet
  texts: FundTexts
}

const short = (a: string) => `${a.slice(0, 6)}...${a.slice(-4)}`

/** The wheel screen: spin when you are fined, watch the contract settle it, see the result and share it. */
export function GroupSpin({ fundId, data, wallet, texts }: Props) {
  const { t } = useI18n()
  const money = useMoney()
  const sound = useWheelSound()
  const now = useNow(30)
  const { data: block } = useBlockNumber({ chainId: CHAIN_ID, watch: true })
  const me = wallet.address?.toLowerCase()
  const fund = data.fund

  // The case on the wheel: your own confirmed case first, then any spinning one, then the latest settled one.
  const focus = useMemo(() => {
    const list = data.cases.filter((c): c is { id: number; view: CaseView } => Boolean(c.view))
    return (
      list.find((c) => c.view.status === CASE_STATUS.Confirmed && c.view.accused.toLowerCase() === me) ??
      list.find((c) => c.view.status === CASE_STATUS.Spinning) ??
      list.find((c) => c.view.status === CASE_STATUS.Confirmed) ??
      list.find((c) => c.view.status === CASE_STATUS.Fined)
    )
  }, [data.cases, me])

  // The case seen spinning in this visit: only then does the wheel play the landing animation.
  const [watching, setWatching] = useState<number | null>(null)
  const [landed, setLanded] = useState<number | null>(null)
  const autoFinalized = useRef<number | null>(null)
  const view = focus?.view
  const caseId = focus?.id

  // If you saw it spinning, play the landing animation when the result arrives; otherwise just show it.
  const spinning = view?.status === CASE_STATUS.Spinning
  if (spinning && caseId !== undefined && watching !== caseId) setWatching(caseId)

  const ready = Boolean(view && spinning && block !== undefined && block >= view.commitBlock + 2n)
  const iAmAccused = Boolean(view && view.accused.toLowerCase() === me)
  useEffect(() => {
    if (ready && iAmAccused && caseId !== undefined && autoFinalized.current !== caseId) {
      autoFinalized.current = caseId
      void wallet.finalizeSpin(fundId, BigInt(caseId))
    }
  }, [ready, iAmAccused, caseId, wallet, fundId])

  if (!fund || !view || caseId === undefined) {
    return (
      <section className="card space-y-4 p-5 sm:p-6">
        <GroupTitle icon={Dices}>{t('gf.w.title')}</GroupTitle>
        <GroupEmpty icon={Dices}>{t('gf.w.none')}</GroupEmpty>
        <p className="flex items-start gap-2 text-xs" style={{ color: 'var(--subtle)' }}>
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {t('gf.w.note')}
        </p>
      </section>
    )
  }

  const slots: WheelSlot[] = wheelSlots(view.minFine, view.maxFine, view.allowWaive).map((s) => ({ label: s.waive ? t('gf.w.slot.waive') : money.usdc(s.amount), waive: s.waive }))
  const fined = view.status === CASE_STATUS.Fined
  const phase = fined ? (watching === caseId && landed !== caseId ? 'landing' : 'done') : spinning ? 'spinning' : 'idle'
  const reason = texts.notes.get(caseId) ?? ''
  const canForce = view.status === CASE_STATUS.Confirmed && !iAmAccused && data.isMember && Number(view.confirmedAt) + SPIN_GRACE_SECONDS <= now / 1000
  const showResult = fined && (phase === 'done' || landed === caseId)
  const fineText = view.fine === 0n ? t('gf.w.waived') : t('gf.w.result', { fine: money.both(view.fine) })

  const share = async () => {
    try {
      const blob = await renderGroupShare({ title: t('gf.sh.title'), who: t('gf.sh.sub', { who: short(view.accused) }), reason: t('gf.sh.reason', { reason }), fine: view.fine === 0n ? t('gf.w.waived') : t('gf.sh.fine', { fine: money.usdc(view.fine) }), footer: t('gf.sh.footer'), waived: view.fine === 0n })
      const result = await shareOrDownload(blob, `quy-nhom-${fundId}-${caseId}.png`, t('gf.sh.text', { who: short(view.accused), fine: money.usdc(view.fine), reason }))
      toast.success(result === 'shared' ? t('gf.w.shared') : t('gf.w.saved'), { kind: 'minor' })
    } catch {
      toast.error(t('err.generic'))
    }
  }

  // Where the case stands on its way to a result (display only: it reads the case status the contract already holds).
  const stage = fined ? 3 : spinning ? 2 : 1
  const steps = [
    { n: 1, text: t('gf.w.stepConfirmed') },
    { n: 2, text: t('gf.w.stepSpin') },
    { n: 3, text: t('gf.w.stepResult') },
  ]

  return (
    <div className="sw-grid">
      <div className="sw-col sw-left">
        <section className="card sw-o1 space-y-4 p-5 sm:p-6" aria-label={t('gf.w.title')}>
          <GroupTitle
            icon={Dices}
            aside={
              <button type="button" className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-sm font-semibold" style={{ color: 'var(--link)' }} aria-pressed={sound.on} onClick={sound.toggle}>
                {sound.on ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />} {t('gf.w.sound')}
              </button>
            }
          >
            {t('gf.w.title')}
          </GroupTitle>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            {t('gf.w.whoWho', { who: short(view.accused), reason })}
          </p>

          <GroupWheel slots={slots} phase={phase} target={fined ? view.outcome : null} sound={sound.on} onLanded={() => setLanded(caseId)} />

          {view.status === CASE_STATUS.Confirmed && iAmAccused && (
            <div>
              <p className="mb-2 text-center text-sm font-semibold">{t('gf.w.yours', { reason })}</p>
              <button type="button" className="btn-primary" disabled={wallet.busy} onClick={() => void wallet.commitSpin(fundId, BigInt(caseId))}>
                {t('gf.w.spin')}
              </button>
            </div>
          )}
          {canForce && (
            <div>
              <p className="mb-2 text-center text-xs" style={{ color: 'var(--pending)' }}>
                {t('gf.w.waitSince')}
              </p>
              <button type="button" className="btn-ghost w-full" disabled={wallet.busy} onClick={() => void wallet.commitSpin(fundId, BigInt(caseId))}>
                {t('gf.w.forceFor', { who: short(view.accused) })}
              </button>
            </div>
          )}
          {view.status === CASE_STATUS.Confirmed && !iAmAccused && !canForce && (
            <p className="text-center text-sm" style={{ color: 'var(--muted)' }}>
              {t('gf.w.pending')}: <ShortHex value={view.accused} kind="address" />
            </p>
          )}
          {spinning && (
            <div className="space-y-2 text-center">
              <p role="status" className="text-sm font-semibold" style={{ color: 'var(--today)' }}>
                {ready ? t('gf.w.spinning') : t('gf.w.waiting')}
              </p>
              {ready && !iAmAccused && data.isMember && (
                <button type="button" className="btn-primary" disabled={wallet.busy} onClick={() => void wallet.finalizeSpin(fundId, BigInt(caseId))}>
                  {t('gf.w.finalize')}
                </button>
              )}
              {ready && iAmAccused && (
                <button type="button" className="btn-ghost" disabled={wallet.busy} onClick={() => void wallet.finalizeSpin(fundId, BigInt(caseId))}>
                  {t('gf.w.finalize')}
                </button>
              )}
            </div>
          )}
          {showResult && (
            <div className="space-y-3 rounded-2xl p-4 text-center" style={{ background: 'var(--surface-strong)', border: '1px solid var(--border)' }}>
              <p className="display text-2xl font-bold" style={{ color: view.fine === 0n ? 'var(--paid)' : 'var(--accent)' }}>
                {fineText}
              </p>
              <button type="button" className="btn-ghost inline-flex items-center gap-2" onClick={() => void share()}>
                <Share2 className="size-4" aria-hidden /> {t('gf.w.share')}
              </button>
            </div>
          )}
        </section>
      </div>

      <div className="sw-col sw-right">
        <section className="card sw-o2 space-y-4 p-5 sm:p-6" aria-label={t('gf.w.case', { id: String(caseId) })}>
          <GroupTitle icon={Gavel} aside={<span className="chip tabular-nums">{t('gf.w.case', { id: String(caseId) })}</span>}>
            {t('gf.w.progress')}
          </GroupTitle>
          <ol className="flex items-center gap-2" aria-label={t('gf.w.case', { id: String(caseId) })}>
            {steps.map((s, i) => (
              <li key={s.n} className="flex min-w-0 flex-1 items-center gap-2">
                <span className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
                  <span
                    className="flex size-8 items-center justify-center rounded-full text-xs font-bold tabular-nums"
                    aria-current={stage === s.n ? 'step' : undefined}
                    style={{ background: stage >= s.n ? 'var(--accent)' : 'var(--surface-muted)', color: stage >= s.n ? 'var(--on-accent)' : 'var(--ink-2)', border: '1px solid var(--border)' }}
                  >
                    {stage > s.n ? <Check className="size-4" aria-hidden /> : s.n}
                  </span>
                  <span className="text-xs font-semibold leading-tight" style={{ color: stage >= s.n ? 'var(--ink)' : 'var(--muted)' }}>
                    {s.text}
                  </span>
                </span>
                {i < steps.length - 1 && <span aria-hidden className="mb-5 h-0.5 w-4 shrink-0 rounded" style={{ background: stage > s.n ? 'var(--accent)' : 'var(--border)' }} />}
              </li>
            ))}
          </ol>
          <div>
            <h4 className="label">{t('gf.w.slots')}</h4>
            <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-3" role="list">
              {slots.map((s, i) => (
                <li key={i} className="inner px-2 py-2 text-center text-xs font-bold tabular-nums" style={{ color: s.waive ? 'var(--paid)' : 'var(--ink)' }}>
                  {s.label}
                </li>
              ))}
            </ul>
          </div>
          <p className="flex items-start gap-2 text-xs" style={{ color: 'var(--subtle)' }}>
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {t('gf.w.note')}
          </p>
        </section>
      </div>
    </div>
  )
}
