import { useState } from 'react'
import { EyeOff, FlaskConical } from 'lucide-react'
import { IdentityChoice } from '@/components/IdentityChoice'
import { MemberIdentity } from '@/components/MemberIdentity'
import { SettingRow } from '@/components/SettingRow'
import { saveGroupChoice, setGroupDemo, useGroupIdentities } from '@/hooks/useGroupIdentity'
import { useI18n } from '@/i18n'
import { DEFAULT_CHOICE, draftFromChoice, draftToChoice, type ChoiceDraft } from '@/lib/groupProfiles'
import type { NameError } from '@/lib/profile'
import { toast } from '@/lib/toast'

interface Props {
  fundId: number
  me: string
  /** Every group you joined, so one choice can be applied to all of them. */
  allFundIds: readonly number[]
}

/** Change or hide your name and picture in this group at any time; optionally apply the choice to every group you joined. */
export function GroupIdentityCard({ fundId, me, allFundIds }: Props) {
  const { t } = useI18n()
  const { resolve, choice, demo, profile } = useGroupIdentities(fundId, me)
  const [draft, setDraft] = useState<ChoiceDraft>(() => draftFromChoice(choice, profile))
  const [error, setError] = useState<NameError | 'noProfile' | null>(null)
  const [applyAll, setApplyAll] = useState(false)

  const save = () => {
    const result = draftToChoice(draft, profile)
    if (!result.ok) return setError(result.error)
    setError(null)
    const targets = applyAll ? [...new Set([fundId, ...allFundIds])] : [fundId]
    for (const id of targets) saveGroupChoice(me, id, result.choice)
    toast.minor(applyAll && targets.length > 1 ? t('gi.applyAllDone', { n: targets.length }) : t('gi.saved'))
  }
  const hide = () => {
    for (const id of applyAll ? [...new Set([fundId, ...allFundIds])] : [fundId]) saveGroupChoice(me, id, DEFAULT_CHOICE)
    setDraft({ ...draftFromChoice(DEFAULT_CHOICE, profile), mode: 'address' })
    setError(null)
    toast.minor(t('gi.hidden'))
  }

  return (
    <section className="card space-y-4 p-5 sm:p-6" aria-label={t('gi.card.title')}>
      <h3 className="label">{t('gi.card.title')}</h3>
      <div className="inner flex flex-wrap items-center justify-between gap-2 p-3">
        <MemberIdentity view={resolve(me)} size={40} />
        <span className="text-xs" style={{ color: 'var(--muted)' }}>
          {t(`gi.card.current.${choice.mode}` as 'gi.card.current.address')}
        </span>
      </div>

      <IdentityChoice draft={draft} onChange={setDraft} profile={profile} address={me} error={error} />

      <label className="flex min-h-[44px] items-center gap-3 text-sm">
        <input type="checkbox" checked={applyAll} onChange={(e) => setApplyAll(e.target.checked)} className="size-5" />
        {t('gi.applyAll')}
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary !w-auto px-6" onClick={save}>
          {t('gi.save')}
        </button>
        {choice.mode !== 'address' && (
          <button type="button" className="btn-ghost inline-flex items-center gap-2" onClick={hide}>
            <EyeOff className="size-4" aria-hidden /> {t('gi.hide')}
          </button>
        )}
      </div>

      <SettingRow icon={FlaskConical} title={t('gi.demo')} caption={t('gi.demoHint')} checked={demo} onChange={setGroupDemo} switchLabel={t('gi.demo')} />
    </section>
  )
}
