import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowLeft, Check, Circle, ClipboardCheck, Plus, Trash2, Users, Wallet } from 'lucide-react'
import { AmountField } from '@/components/AmountField'
import { GroupStep } from '@/components/GroupUi'
import { IdentityChoice } from '@/components/IdentityChoice'
import { useMoney } from '@/hooks/useMoney'
import { useProfile } from '@/hooks/useProfile'
import type { GroupWallet, RuleInput } from '@/hooks/useGroupFund'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { toast } from '@/lib/toast'
import { byteLength, MAX_FINE_CAP, MAX_NAME_BYTES, MAX_RULES, MAX_TEXT_BYTES, newInviteCode } from '@/lib/groupFund'
import { vndToUsdcText } from '@/lib/freeGoals'
import { DEFAULT_DRAFT, draftToChoice, type ChoiceDraft, type GroupChoice } from '@/lib/groupProfiles'
import type { NameError } from '@/lib/profile'
import { amountTextToRaw, goalUsdcFromVnd, parseMembers } from '@/lib/sharedVault'
import { getShareBase } from '@/lib/share'
import { buildInviteLink } from '@/lib/groupFund'

interface Draft {
  name: string
  description: string
  min: string
  max: string
}

/** Quick-add rules with sensible fine ranges, in VND. */
const TEMPLATES: { key: 'late' | 'noshow' | 'love'; min: number; max: number }[] = [
  { key: 'late', min: 20_000, max: 50_000 },
  { key: 'noshow', min: 50_000, max: 100_000 },
  { key: 'love', min: 100_000, max: 200_000 },
]
const DEFAULT_CAP_VND = 200_000

const field = 'inner mt-1 min-h-[48px] w-full bg-transparent px-3 text-base outline-none'

interface Props {
  wallet: GroupWallet
  onBack: () => void
  /** Called after the fund is created, with the invite link if a code was made. */
  onCreated: (inviteCode: `0x${string}` | undefined, choice: GroupChoice) => void
}

/** Create a group fund: name, goal, members, cap, rules and an optional invite code. */
export function GroupFundCreate({ wallet, onBack, onCreated }: Props) {
  const { t } = useI18n()
  const money = useMoney()
  const unit = money.showVnd ? 'VND' : 'USDC'
  const rate = money.rate
  const me = wallet.address

  const [name, setName] = useState('')
  const [goalName, setGoalName] = useState('')
  const [goalText, setGoalText] = useState('')
  const [maxMembers, setMaxMembers] = useState(5)
  const [minText, setMinText] = useState('')
  const [capText, setCapText] = useState('')
  const [allowWaive, setAllowWaive] = useState(true)
  const [rules, setRules] = useState<Draft[]>([])
  const [inviteesText, setInviteesText] = useState('')
  const [useCode, setUseCode] = useState(true)
  const [depositText, setDepositText] = useState('')
  const [touched, setTouched] = useState(false)
  // What to show in the group: the wallet address only, until you agree to more.
  const { profile } = useProfile(me)
  const [identity, setIdentity] = useState<ChoiceDraft>(DEFAULT_DRAFT)
  const [identityError, setIdentityError] = useState<NameError | 'noProfile' | null>(null)

  /** A VND amount as the text for the current unit. */
  const asText = (vnd: number): string => (unit === 'VND' ? String(vnd) : rate ? vndToUsdcText(vnd, rate) : '')
  const raw = (text: string): bigint | null => amountTextToRaw(text, unit, rate, 'up')

  const goalRaw = unit === 'VND' ? (/^\d+$/.test(goalText) && Number(goalText) > 0 && rate ? goalUsdcFromVnd(Number(goalText), rate) : null) : raw(goalText)
  const minRaw = minText === '' ? 0n : raw(minText)
  const capRaw = raw(capText)
  const depositRaw = depositText === '' ? 0n : raw(depositText)
  const parsed = useMemo(() => parseMembers(inviteesText), [inviteesText])
  const invitees = parsed.addresses.filter((a) => a.toLowerCase() !== me?.toLowerCase())

  const ruleInputs = rules.map((r) => ({ name: r.name.trim(), description: r.description.trim(), minFine: raw(r.min), maxFine: raw(r.max) }))
  let error: MessageKey | null = null
  if (byteLength(name.trim()) < 1 || byteLength(name.trim()) > MAX_NAME_BYTES) error = 'gf.c.err.name'
  else if (byteLength(goalName.trim()) < 1 || byteLength(goalName.trim()) > MAX_NAME_BYTES) error = 'gf.c.err.goalName'
  else if (goalRaw === null) error = 'gf.c.err.goal'
  else if (capRaw === null || capRaw > MAX_FINE_CAP) error = 'gf.c.err.cap'
  else if (ruleInputs.length < 1 || ruleInputs.length > MAX_RULES) error = 'gf.c.err.rules'
  else if (ruleInputs.some((r) => byteLength(r.name) < 1 || byteLength(r.name) > MAX_NAME_BYTES || byteLength(r.description) < 1 || byteLength(r.description) > MAX_TEXT_BYTES)) error = 'gf.c.err.ruleName'
  else if (ruleInputs.some((r) => r.minFine === null || r.maxFine === null || r.minFine > r.maxFine || r.maxFine > capRaw)) error = 'gf.c.err.ruleRange'
  else if (parsed.invalid.length > 0 || parsed.duplicates.length > 0 || invitees.length > maxMembers - 1) error = 'gf.c.err.invitees'
  else if (minRaw === null || depositRaw === null || depositRaw < minRaw || depositRaw > (wallet.walletBalance ?? 0n)) error = 'gf.c.err.deposit'

  const addRule = (draft: Draft) => setRules((list) => (list.length >= MAX_RULES ? list : [...list, draft]))
  const patchRule = (i: number, patch: Partial<Draft>) => setRules((list) => list.map((r, k) => (k === i ? { ...r, ...patch } : r)))

  const submit = async () => {
    setTouched(true)
    const picked = draftToChoice(identity, profile)
    setIdentityError(picked.ok ? null : picked.error)
    if (!picked.ok) return
    if (error || goalRaw === null || capRaw === null || minRaw === null || depositRaw === null) return
    const code = useCode ? newInviteCode() : null
    const list: RuleInput[] = ruleInputs.map((r) => ({ name: r.name, description: r.description, minFine: r.minFine ?? 0n, maxFine: r.maxFine ?? 0n }))
    if (depositRaw > 0n && (wallet.allowance ?? 0n) < depositRaw && !(await wallet.approveUsdc(depositRaw))) return
    const ok = await wallet.createFund(
      { name: name.trim(), goalName: goalName.trim(), goalAmount: goalRaw, maxMembers, allowWaive, minDeposit: minRaw, fineCap: capRaw, inviteHash: code?.hash ?? '0x0000000000000000000000000000000000000000000000000000000000000000' },
      list,
      invitees,
      depositRaw,
    )
    if (ok) onCreated(code?.code, picked.choice)
  }

  // What the review panel shows. These only repeat the checks above in a list; the real check is still `error`.
  const nameOk = byteLength(name.trim()) >= 1 && byteLength(name.trim()) <= MAX_NAME_BYTES
  const goalNameOk = byteLength(goalName.trim()) >= 1 && byteLength(goalName.trim()) <= MAX_NAME_BYTES
  const capOk = capRaw !== null && capRaw <= MAX_FINE_CAP
  const rulesOk = ruleInputs.length >= 1 && ruleInputs.length <= MAX_RULES && !ruleInputs.some((r) => byteLength(r.name) < 1 || byteLength(r.name) > MAX_NAME_BYTES || byteLength(r.description) < 1 || byteLength(r.description) > MAX_TEXT_BYTES)
  const rangeOk = ruleInputs.length > 0 && capRaw !== null && !ruleInputs.some((r) => r.minFine === null || r.maxFine === null || r.minFine > r.maxFine || r.maxFine > capRaw)
  const inviteesOk = parsed.invalid.length === 0 && parsed.duplicates.length === 0 && invitees.length <= maxMembers - 1
  const depositOk = minRaw !== null && depositRaw !== null && depositRaw >= minRaw && depositRaw <= (wallet.walletBalance ?? 0n)
  const checks = [
    { ok: nameOk, text: t('gf.c.ck.name') },
    { ok: goalNameOk, text: t('gf.c.ck.goalName') },
    { ok: goalRaw !== null, text: t('gf.c.ck.goal') },
    { ok: capOk, text: t('gf.c.ck.cap', { max: money.usdc(MAX_FINE_CAP) }) },
    { ok: rulesOk, text: t('gf.c.ck.rules') },
    { ok: rangeOk, text: t('gf.c.ck.range') },
    { ok: inviteesOk, text: t('gf.c.ck.invitees') },
    { ok: depositOk, text: t('gf.c.ck.deposit') },
  ]
  const row = (label: string, value: string) => (
    <div className="flex items-baseline justify-between gap-3 py-2 text-sm" style={{ borderBottom: '1px solid var(--border)' }}>
      <dt className="shrink-0" style={{ color: 'var(--muted)' }}>
        {label}
      </dt>
      <dd className="min-w-0 break-words text-right font-semibold tabular-nums">{value}</dd>
    </div>
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <button type="button" onClick={onBack} className="inline-flex min-h-[44px] items-center gap-1 pr-2 text-sm font-semibold" style={{ color: 'var(--link)' }}>
            <ArrowLeft className="size-4" aria-hidden /> {t('gf.back')}
          </button>
          <h2 className="display flex items-center gap-2 text-2xl font-bold">
            <Users className="size-6 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden /> {t('gf.c.title')}
          </h2>
          <p className="mt-1 max-w-prose text-pretty text-sm" style={{ color: 'var(--muted)' }}>
            {t('gf.c.intro')}
          </p>
        </div>
      </div>

      <div className="sw-grid">
        <div className="sw-col sw-left">
          <section className="card sw-o1 space-y-4 p-5 sm:p-6" aria-label={t('gf.c.s1')}>
            <GroupStep n={1} title={t('gf.c.s1')} hint={t('gf.c.s1h')} />
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="label">{t('gf.c.name')}</span>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('gf.c.namePh')} className={field} style={{ color: 'var(--ink)' }} />
              </label>
              <label className="block">
                <span className="label">{t('gf.c.goalName')}</span>
                <input value={goalName} onChange={(e) => setGoalName(e.target.value)} placeholder={t('gf.c.goalNamePh')} className={field} style={{ color: 'var(--ink)' }} />
              </label>
            </div>
            <AmountField label={t('gf.c.goalLabel')} value={goalText} onChange={setGoalText} placeholder={unit === 'VND' ? '5.000.000' : '200'} />
          </section>

          <section className="card sw-o2 space-y-4 p-5 sm:p-6" aria-label={t('gf.c.s2')}>
            <GroupStep n={2} title={t('gf.c.s2')} hint={t('gf.c.s2h')} />
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block">
                <span className="label">{t('gf.c.maxMembers')}</span>
                <select value={maxMembers} onChange={(e) => setMaxMembers(Number(e.target.value))} className={field} style={{ color: 'var(--ink)' }}>
                  {Array.from({ length: 9 }, (_, i) => i + 2).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <AmountField label={t('gf.c.minDeposit')} value={minText} onChange={setMinText} placeholder="0" />
              <AmountField label={t('gf.c.cap')} value={capText} onChange={setCapText} placeholder={asText(DEFAULT_CAP_VND)} hint={t('gf.c.capHint', { max: money.usdc(MAX_FINE_CAP) })} />
            </div>
            <label className="inner flex min-h-[48px] items-center gap-3 px-3 py-2 text-sm">
              <input type="checkbox" checked={allowWaive} onChange={(e) => setAllowWaive(e.target.checked)} className="size-5 shrink-0" />
              {t('gf.c.waive')}
            </label>
          </section>

          <section className="card sw-o3 space-y-4 p-5 sm:p-6" aria-label={t('gf.c.s3')}>
            <GroupStep n={3} title={t('gf.c.s3')} hint={t('gf.c.s3h')} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="label">
                {t('gf.c.rules')} ({rules.length}/{MAX_RULES})
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs" style={{ color: 'var(--muted)' }}>
                {t('gf.c.templates')}
              </span>
              {TEMPLATES.map((tpl) => (
                <button
                  key={tpl.key}
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    if (!capText && rate) setCapText(asText(DEFAULT_CAP_VND))
                    addRule({ name: t(`gf.t.${tpl.key}` as MessageKey), description: t(`gf.t.${tpl.key}Desc` as MessageKey), min: asText(tpl.min), max: asText(tpl.max) })
                  }}
                >
                  <Plus className="mr-1 inline size-4" aria-hidden />
                  {t(`gf.t.${tpl.key}` as MessageKey)}
                </button>
              ))}
              <button type="button" className="btn-ghost" onClick={() => addRule({ name: '', description: '', min: '', max: '' })}>
                {t('gf.c.addRule')}
              </button>
            </div>
            <ul className="space-y-3" role="list">
              {rules.map((r, i) => (
                <li key={i} className="inner space-y-3 p-3">
                  <div className="flex items-start gap-2">
                    <input value={r.name} onChange={(e) => patchRule(i, { name: e.target.value })} placeholder={t('gf.c.ruleName')} aria-label={t('gf.c.ruleName')} className={`${field} !mt-0 font-semibold`} style={{ color: 'var(--ink)' }} />
                    <button type="button" className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl" style={{ color: 'var(--muted)' }} aria-label={t('gf.c.removeRule')} onClick={() => setRules((list) => list.filter((_, k) => k !== i))}>
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                  <input value={r.description} onChange={(e) => patchRule(i, { description: e.target.value })} placeholder={t('gf.c.ruleDesc')} aria-label={t('gf.c.ruleDesc')} className={`${field} !mt-0 text-sm`} style={{ color: 'var(--ink)' }} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <AmountField label={t('gf.c.ruleMin')} value={r.min} onChange={(v) => patchRule(i, { min: v })} />
                    <AmountField label={t('gf.c.ruleMax')} value={r.max} onChange={(v) => patchRule(i, { max: v })} />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="card sw-o4 space-y-4 p-5 sm:p-6" aria-label={t('gf.c.s4')}>
            <GroupStep n={4} title={t('gf.c.s4')} hint={t('gf.c.s4h')} />
            <label className="block">
              <span className="label">{t('gf.c.invitees')}</span>
              <textarea value={inviteesText} onChange={(e) => setInviteesText(e.target.value)} rows={3} spellCheck={false} placeholder="0x..." className={`${field} py-2 font-mono text-sm`} style={{ color: 'var(--ink)' }} />
            </label>
            <label className="inner flex min-h-[48px] items-start gap-3 px-3 py-3 text-sm">
              <input type="checkbox" checked={useCode} onChange={(e) => setUseCode(e.target.checked)} className="mt-0.5 size-5 shrink-0" />
              <span>
                {t('gf.c.useCode')}
                <span className="block text-xs" style={{ color: 'var(--muted)' }}>
                  {t('gf.c.useCodeHint')}
                </span>
              </span>
            </label>
            <AmountField label={t('gf.c.firstDeposit')} value={depositText} onChange={setDepositText} placeholder="0" />
            <IdentityChoice draft={identity} onChange={setIdentity} profile={profile} address={me} error={identityError} />
          </section>
        </div>

        <div className="sw-col sw-right sw-stretch">
          <section className="card sw-o5 sw-sticky space-y-4 p-5 sm:p-6" aria-label={t('gf.c.review')}>
            <h3 className="label flex items-center gap-2">
              <ClipboardCheck className="size-4 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden /> {t('gf.c.review')}
            </h3>
            <dl>
              {row(t('gf.c.rv.name'), name.trim() || '-')}
              {row(t('gf.c.rv.goal'), `${goalName.trim() || '-'}${goalRaw !== null ? ` · ${money.usdc(goalRaw)}` : ''}`)}
              {row(t('gf.c.rv.members'), t('gf.c.rv.membersV', { n: maxMembers }))}
              {row(t('gf.c.rv.cap'), capRaw !== null ? money.usdc(capRaw) : '-')}
              {row(t('gf.c.rv.rules'), `${rules.length}/${MAX_RULES}`)}
              {row(t('gf.c.rv.invitees'), String(invitees.length))}
              {row(t('gf.c.rv.link'), useCode ? t('gf.c.rv.on') : t('gf.c.rv.off'))}
              {row(t('gf.c.rv.deposit'), depositRaw !== null ? money.usdc(depositRaw) : '-')}
            </dl>
            <p className="chip max-w-full" style={{ whiteSpace: 'normal' }}>
              <Wallet className="size-3.5 shrink-0" aria-hidden />
              <span className="min-w-0">
                {t('gf.c.balance')}
                <span className="ml-1.5 font-bold tabular-nums" style={{ color: 'var(--ink)' }}>
                  {wallet.walletBalance === undefined ? '...' : money.usdc(wallet.walletBalance)}
                </span>
              </span>
            </p>

            <div>
              <h4 className="label">{t('gf.c.ck.title')}</h4>
              <ul className="mt-2 space-y-2" role="list">
                {checks.map((c) => (
                  <li key={c.text} className="flex items-start gap-2 text-sm" style={{ color: c.ok ? 'var(--ink-2)' : 'var(--muted)' }}>
                    {c.ok ? <Check className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--paid)' }} aria-hidden /> : <Circle className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--subtle)' }} aria-hidden />}
                    <span className="min-w-0">{c.text}</span>
                  </li>
                ))}
              </ul>
            </div>

            {touched && error && (
              <p role="alert" className="flex items-start gap-2 rounded-xl p-3 text-sm" style={{ color: 'var(--danger)', background: 'var(--danger-bg)' }}>
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {t(error)}
              </p>
            )}
            <p className="flex items-start gap-2 text-xs" style={{ color: 'var(--pending)' }}>
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {t('gf.irreversible')}
            </p>
            <button type="button" className="btn-primary" disabled={wallet.busy} onClick={() => void submit()}>
              {t('gf.c.submit')}
            </button>
          </section>
        </div>
      </div>
    </div>
  )
}

/** Copy the invite link for a fund (used after creation and from the fund page). */
export async function copyInviteLink(fundId: bigint | number, code: `0x${string}`, message: string): Promise<void> {
  try {
    const link = buildInviteLink(await getShareBase(), fundId, code)
    await navigator.clipboard.writeText(link)
    toast.success(message, { kind: 'minor' })
  } catch {
    toast.error(message)
  }
}

