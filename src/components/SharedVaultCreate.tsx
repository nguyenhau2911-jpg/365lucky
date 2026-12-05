import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowLeft, Plus, Users, X } from 'lucide-react'
import { ShortHex } from '@/components/ShortHex'
import { useMoney } from '@/hooks/useMoney'
import type { SharedWallets } from '@/hooks/useSharedWallets'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { amountTextToRaw, goalUsdcFromVnd, MAX_MEMBERS, MAX_NAME_BYTES, parseMembers, thresholdOptions, validateCreate, type CreateError } from '@/lib/sharedVault'

interface Props {
  wallets: SharedWallets
  onBack: () => void
  /** Called once the wallet is created, so the page can open it. */
  onCreated: () => void
}

const field = 'inner mt-1 min-h-[48px] w-full bg-transparent px-3 text-base outline-none'

/** Create a shared wallet: name, goal, 2 to 5 members and the signature threshold. */
export function SharedVaultCreate({ wallets, onBack, onCreated }: Props) {
  const { t } = useI18n()
  const money = useMoney()
  const me = wallets.address
  const [name, setName] = useState('')
  const [goalName, setGoalName] = useState('')
  const [goalText, setGoalText] = useState('')
  const [others, setOthers] = useState<`0x${string}`[]>([])
  const [draft, setDraft] = useState('')
  const [addError, setAddError] = useState<'invalid' | 'duplicate' | 'full' | null>(null)
  const [threshold, setThreshold] = useState(2)
  const [touched, setTouched] = useState(false)

  const unit = money.showVnd ? 'VND' : 'USDC'
  const members = useMemo(() => (me ? [me, ...others] : others), [me, others])
  const goalRaw = useMemo(() => {
    if (unit === 'USDC') return amountTextToRaw(goalText, 'USDC', money.rate, 'up')
    return /^\d+$/.test(goalText) && Number(goalText) > 0 && money.rate !== undefined ? goalUsdcFromVnd(Number(goalText), money.rate) : null
  }, [goalText, unit, money.rate])
  const options = thresholdOptions(members.length)
  const effectiveThreshold = options.includes(threshold) ? threshold : (options[0] ?? 2)

  const problem: CreateError | null = me
    ? validateCreate({ name, goalName, goalVnd: goalRaw === null ? 0 : 1, members, threshold: effectiveThreshold, creator: me })
    : 'creator'

  const addMember = () => {
    const parsed = parseMembers(draft)
    if (parsed.invalid.length > 0 || parsed.addresses.length === 0) return setAddError('invalid')
    const next = [...others]
    for (const a of parsed.addresses) {
      if (a.toLowerCase() === me?.toLowerCase() || next.some((o) => o.toLowerCase() === a.toLowerCase())) return setAddError('duplicate')
      if (members.length + (next.length - others.length) + 1 > MAX_MEMBERS) return setAddError('full')
      next.push(a)
    }
    setOthers(next)
    setDraft('')
    setAddError(null)
  }

  const submit = async () => {
    setTouched(true)
    if (problem || goalRaw === null) return
    const ok = await wallets.createVault(name, goalName, goalRaw, members, effectiveThreshold)
    if (ok) onCreated()
  }

  const errorKey = (e: CreateError): MessageKey => `sv.err.${e}` as MessageKey

  return (
    <section className="card space-y-5 p-5 sm:p-6">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} className="inline-flex min-h-[44px] items-center gap-1 pr-2 text-sm font-semibold" style={{ color: 'var(--link)' }}>
          <ArrowLeft className="size-4" aria-hidden /> {t('sv.back')}
        </button>
      </div>
      <h2 className="display flex items-center gap-2 text-lg font-bold">
        <Users className="size-5" style={{ color: 'var(--accent)' }} aria-hidden /> {t('sv.create')}
      </h2>

      <label className="block">
        <span className="label">{t('sv.f.name')}</span>
        <input value={name} maxLength={MAX_NAME_BYTES} onChange={(e) => setName(e.target.value)} placeholder={t('sv.f.namePh')} className={field} style={{ color: 'var(--ink)' }} />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">{t('sv.f.goalName')}</span>
          <input value={goalName} maxLength={MAX_NAME_BYTES} onChange={(e) => setGoalName(e.target.value)} placeholder={t('sv.f.goalNamePh')} className={field} style={{ color: 'var(--ink)' }} />
        </label>
        <label className="block">
          <span className="label">{unit === 'VND' ? t('sv.f.goalVnd') : t('sv.f.goalUsdc')}</span>
          <input
            inputMode={unit === 'VND' ? 'numeric' : 'decimal'}
            value={unit === 'VND' && goalText ? Number(goalText).toLocaleString('vi-VN') : goalText}
            onChange={(e) => setGoalText(unit === 'VND' ? e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 12) : e.target.value.replace(/[^\d.,]/g, '').slice(0, 16))}
            placeholder={unit === 'VND' ? '10.000.000' : '400'}
            className={`${field} font-semibold tabular-nums`}
            style={{ color: 'var(--ink)' }}
          />
          {unit === 'VND' && goalRaw !== null && (
            <span className="mt-1 block text-sm font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
              {t('sv.f.goalConv', { usdc: money.usdc(goalRaw) })}
            </span>
          )}
        </label>
      </div>

      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="label">{t('sv.f.members')}</span>
          <span className="text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
            {t('sv.f.count', { n: members.length })}
          </span>
        </div>
        <ul className="mt-2 space-y-2" role="list">
          {members.map((m, i) => (
            <li key={m} className="inner flex items-center justify-between gap-2 p-3">
              <span className="flex min-w-0 flex-wrap items-center gap-2">
                <ShortHex value={m} kind="address" />
                {i === 0 && (
                  <span className="rounded-full px-2 py-0.5 text-xs font-bold" style={{ background: 'var(--today)', color: 'var(--on-status)' }}>
                    {t('sv.f.you')}
                  </span>
                )}
              </span>
              {i > 0 && (
                <button
                  type="button"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl"
                  style={{ color: 'var(--muted)' }}
                  aria-label={`${t('sv.f.remove')} ${m}`}
                  onClick={() => setOthers((list) => list.filter((a) => a !== m))}
                >
                  <X className="size-4" aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
        {members.length < MAX_MEMBERS && (
          <div className="mt-3">
            <label className="block">
              <span className="label">{t('sv.f.addMember')}</span>
              <div className="mt-1 flex gap-2">
                <input
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value)
                    setAddError(null)
                  }}
                  placeholder="0x..."
                  spellCheck={false}
                  className="inner min-h-[48px] min-w-0 flex-1 bg-transparent px-3 font-mono text-sm outline-none"
                  style={{ color: 'var(--ink)' }}
                />
                <button type="button" className="btn-ghost inline-flex items-center gap-1" disabled={!draft.trim()} onClick={addMember}>
                  <Plus className="size-4" aria-hidden /> {t('sv.f.add')}
                </button>
              </div>
            </label>
            {addError && (
              <p role="alert" className="mt-1 text-sm" style={{ color: 'var(--danger)' }}>
                {addError === 'invalid' ? t('sv.err.invalidAddress') : addError === 'duplicate' ? t('sv.err.duplicate') : t('sv.err.members')}
              </p>
            )}
          </div>
        )}
        <p className="mt-2 text-xs" style={{ color: 'var(--subtle)' }}>
          {t('sv.f.nonConsent')}
        </p>
      </div>

      <div>
        <span className="label">{t('sv.f.threshold')}</span>
        <div className="mt-1 flex flex-wrap gap-2" role="radiogroup" aria-label={t('sv.f.threshold')}>
          {options.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={effectiveThreshold === k}
              onClick={() => setThreshold(k)}
              className="inline-flex min-h-[44px] min-w-[64px] items-center justify-center rounded-xl px-4 text-sm font-bold tabular-nums"
              style={{ background: effectiveThreshold === k ? 'var(--accent)' : 'var(--surface-muted)', color: effectiveThreshold === k ? 'var(--on-accent)' : 'var(--ink-2)', border: '1px solid var(--border)' }}
            >
              {k}/{members.length}
            </button>
          ))}
        </div>
        {options.length > 0 && (
          <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>
            {t('sv.f.thresholdHint', { k: effectiveThreshold, n: members.length })}
          </p>
        )}
      </div>

      {touched && (problem || goalRaw === null) && (
        <p role="alert" className="flex items-start gap-2 text-sm" style={{ color: 'var(--danger)' }}>
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {goalRaw === null && !problem ? t('sv.err.goal') : problem === 'goal' ? t('sv.err.goal') : t(errorKey(problem ?? 'goal'))}
        </p>
      )}

      <button type="button" className="btn-primary" disabled={wallets.busy} onClick={() => void submit()}>
        {t('sv.f.submit')}
      </button>
    </section>
  )
}
