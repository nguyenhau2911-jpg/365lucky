import { useState } from 'react'
import { CheckCircle2, Pencil, Plus, Target, Trash2 } from 'lucide-react'
import { useMoney } from '@/hooks/useMoney'
import { useI18n } from '@/i18n'
import { GOAL_SUGGESTIONS, goalMissingVnd, goalPct, jarVnd, MAX_GOALS, MAX_NAME_LENGTH, usdcTextToVnd, validateGoal, vndToUsdcText, type Goal, type GoalError } from '@/lib/freeGoals'
import { MASKED, useHideBalance } from '@/lib/prefs'

interface Props {
  goals: Goal[]
  /** What is in the splurge wallet now, in USDC base units. */
  balance: bigint
  onAdd: (name: string, targetVnd: number) => void
  onUpdate: (id: string, name: string, targetVnd: number) => void
  onRemove: (id: string) => void
}

const grouped = (digits: string): string => (digits ? Number(digits).toLocaleString('vi-VN') : '')

/** Savings goals ("Đi du lịch", "Mua điện thoại mới"...) with a target in VND, measured against the jar. */
export function FreeGoals({ goals, balance, onAdd, onUpdate, onRemove }: Props) {
  const { t } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()
  const rate = money.rate
  // With the amount unit on USDC the target is typed and shown in USDC; it is still stored as VND.
  const usdcMode = !money.showVnd
  const [editing, setEditing] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [error, setError] = useState<GoalError | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  const open = (goal?: Goal) => {
    setEditing(goal ? goal.id : 'new')
    setName(goal?.name ?? '')
    setTarget(goal ? (usdcMode && rate !== undefined ? vndToUsdcText(goal.targetVnd, rate) : String(goal.targetVnd)) : '')
    setError(null)
    setConfirmDelete(null)
  }

  const save = () => {
    const targetVnd = usdcMode ? (rate !== undefined ? (usdcTextToVnd(target, rate) ?? 0) : 0) : Number(target)
    const problem = validateGoal(name, targetVnd, goals.length, editing === 'new')
    if (problem) {
      setError(problem)
      return
    }
    if (editing === 'new') onAdd(name, targetVnd)
    else if (editing) onUpdate(editing, name, targetVnd)
    setEditing(null)
  }

  const jar = rate !== undefined ? jarVnd(balance, rate) : null

  return (
    <section className="card flex flex-col p-5 sm:p-6" aria-label={t('goals.title')}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="label flex items-center gap-1.5">
          <Target className="size-3.5" aria-hidden /> {t('goals.title')}
        </h2>
        {editing === null && goals.length > 0 && goals.length < MAX_GOALS && (
          <button
            type="button"
            className="btn-ghost !min-h-[44px] shrink-0"
            onClick={() => open()}
          >
            <Plus className="size-4" aria-hidden /> {t('goals.add')}
          </button>
        )}
      </div>

      {goals.length === 0 && editing === null && (
        <div className="mt-4 flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl px-4 py-8 text-center" style={{ background: 'var(--surface-strong)', border: '1px dashed var(--border-strong)' }}>
          <span className="flex size-12 items-center justify-center rounded-full" style={{ background: 'var(--surface-muted)', color: 'var(--ink)' }}>
            <Target className="size-6" aria-hidden />
          </span>
          <p className="max-w-sm text-pretty text-sm" style={{ color: 'var(--ink-2)' }}>
            {t('goals.empty')}
          </p>
          <button type="button" className="btn-primary !w-auto px-5" onClick={() => open()}>
            <Plus className="size-4" aria-hidden /> {t('goals.add')}
          </button>
        </div>
      )}

      {goals.length > 0 && (
        <ul className="mt-4 grid grid-cols-1 gap-3" role="list">
          {goals.map((goal) => {
            const pct = rate !== undefined ? goalPct(balance, goal.targetVnd, rate) : 0
            const missing = rate !== undefined ? goalMissingVnd(balance, goal.targetVnd, rate) : goal.targetVnd
            const reached = rate !== undefined && missing === 0
            const isEditing = editing === goal.id
            if (isEditing) return null
            return (
              <li key={goal.id} className="inner p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold" style={{ color: 'var(--ink)' }}>
                      {goal.name}
                    </p>
                    <p className="text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                      {t('goals.progress', { saved: hidden ? MASKED : jar !== null ? money.fromVnd(jar) : '...', target: money.fromVnd(goal.targetVnd) })}
                    </p>
                    {money.showVnd && (
                      <p className="text-xs tabular-nums" style={{ color: 'var(--subtle)' }}>
                        ≈ {t('goals.progress', { saved: hidden ? MASKED : money.usdc(balance), target: money.usdcOfVnd(goal.targetVnd) })}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center">
                    <button
                      type="button"
                      className="inline-flex size-11 items-center justify-center rounded-xl"
                      style={{ color: 'var(--muted)' }}
                      aria-label={`${t('goals.edit')}: ${goal.name}`}
                      onClick={() => open(goal)}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </button>
                    {confirmDelete === goal.id ? (
                      <button
                        type="button"
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-xs font-bold"
                        style={{ color: 'var(--danger)' }}
                        onClick={() => {
                          onRemove(goal.id)
                          setConfirmDelete(null)
                        }}
                      >
                        <Trash2 className="size-4" aria-hidden /> {t('goals.confirmDelete')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="inline-flex size-11 items-center justify-center rounded-xl"
                        style={{ color: 'var(--muted)' }}
                        aria-label={`${t('goals.delete')}: ${goal.name}`}
                        onClick={() => setConfirmDelete(goal.id)}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    )}
                  </div>
                </div>
                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={pct}
                  aria-label={goal.name}
                  className="mt-3 h-2.5 w-full overflow-hidden rounded-full"
                  style={{ background: 'color-mix(in srgb, var(--ink) 9%, transparent)' }}
                >
                  <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: reached ? 'var(--paid)' : 'var(--accent-gradient)' }} />
                </div>
                <p className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                  <span className="inline-flex items-center gap-1 text-sm font-bold" style={{ color: reached ? 'var(--paid)' : 'var(--ink-2)' }}>
                    {reached && <CheckCircle2 className="size-3.5" aria-hidden />}
                    {reached ? t('goals.reached') : `${pct.toFixed(0)}%`}
                  </span>
                  {!reached && <span>{t('goals.missing', { vnd: hidden ? MASKED : money.showVnd ? `${money.vnd(missing)} ≈ ${money.usdcOfVnd(missing)}` : money.fromVnd(missing) })}</span>}
                </p>
              </li>
            )
          })}
        </ul>
      )}

      {editing !== null && (
        <form
          className="mt-4 space-y-3 rounded-2xl p-4"
          style={{ background: 'var(--surface-muted)', border: '1px solid var(--border)' }}
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <p className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            {editing === 'new' ? t('goals.add') : t('goals.edit')}
          </p>
          <label className="block">
            <span className="label">{t('goals.name')}</span>
            <input
              value={name}
              maxLength={MAX_NAME_LENGTH}
              onChange={(e) => {
                setName(e.target.value)
                setError(null)
              }}
              placeholder={t('goals.namePlaceholder')}
              className="inner mt-1 min-h-[48px] w-full bg-transparent px-3 text-base outline-none"
              style={{ color: 'var(--ink)' }}
            />
          </label>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('goals.suggest')}>
            <span className="text-xs" style={{ color: 'var(--subtle)' }}>
              {t('goals.suggest')}
            </span>
            {GOAL_SUGGESTIONS.map((key) => (
              <button
                key={key}
                type="button"
                className="inline-flex min-h-[44px] items-center rounded-full px-3 text-sm font-semibold"
                style={{ background: 'var(--surface-strong)', color: 'var(--ink-2)', border: '1px solid var(--border)' }}
                onClick={() => {
                  setName(t(key))
                  setError(null)
                }}
              >
                {t(key)}
              </button>
            ))}
          </div>
          <label className="block">
            <span className="label">{usdcMode ? t('goals.targetUsdc') : t('goals.target')}</span>
            <input
              inputMode={usdcMode ? 'decimal' : 'numeric'}
              value={usdcMode ? target : grouped(target)}
              onChange={(e) => {
                setTarget(
                  usdcMode
                    ? e.target.value.replace(/[^\d.,]/g, '').slice(0, 16)
                    : e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 12),
                )
                setError(null)
              }}
              placeholder={usdcMode ? '400' : '10.000.000'}
              className="inner mt-1 min-h-[48px] w-full bg-transparent px-3 text-base font-semibold tabular-nums outline-none"
              style={{ color: 'var(--ink)' }}
            />
          </label>
          {money.showVnd && Number(target) > 0 && rate !== undefined && (
            <p className="-mt-1 text-sm font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
              ≈ {money.usdcOfVnd(Number(target))}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm" style={{ color: 'var(--danger)' }}>
              {error === 'limit' ? t('goals.err.limit', { n: MAX_GOALS }) : t(error === 'name' ? 'goals.err.name' : 'goals.err.target')}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-primary !w-auto px-5">
              {t('goals.save')}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>
              {t('goals.cancel')}
            </button>
          </div>
        </form>
      )}

      {goals.length > 0 && (
        <p className="mt-3 text-xs" style={{ color: 'var(--subtle)' }}>
          {t('goals.basis')} {t('goals.local')}
        </p>
      )}
    </section>
  )
}
