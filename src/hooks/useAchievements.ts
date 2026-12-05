import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { Address } from 'viem'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { computeAchievements, evaluateNew, loadSeen, longestStreak, saveSeen, type Achievement, type AchievementId } from '@/lib/achievements'
import { PlanStatus, SAVINGS_ADDRESS, type DrawRecord, type PlanData } from '@/lib/savings'
import { emitMascot } from '@/lib/mascot'
import { renderShareCard, shareOrDownload } from '@/lib/shareCard'
import { toast } from '@/lib/toast'

interface Args {
  plan: PlanData | undefined
  draws: readonly DrawRecord[]
  planId: bigint
  user: Address | undefined
}

/** Badge list for this plan, with a notice the first time each one is earned. */
export function useAchievements({ plan, draws, planId, user }: Args) {
  const { t } = useI18n()
  const live = plan !== undefined && (plan.status === PlanStatus.Active || plan.status === PlanStatus.Completed)

  const list: Achievement[] = useMemo(() => {
    if (!live) return computeAchievements({ paidCount: 0, bestStreak: 0 })
    const paidDays = draws.filter((d) => d.paid).map((d) => Number(d.day))
    return computeAchievements({ paidCount: plan.paidCount, bestStreak: longestStreak(paidDays) })
  }, [live, plan, draws])

  /** Makes a picture of one badge and shares it, or saves it when sharing is not available. */
  const share = useCallback(
    async (id: AchievementId) => {
      const progress = live ? Math.min(100, (plan.paidCount / 365) * 100) : 0
      const name = t(`ach.${id}.title` as MessageKey)
      try {
        const blob = await renderShareCard({
          appName: t('app.name'),
          heading: t('ach.cardHeading'),
          badge: name,
          description: t(`ach.${id}.desc` as MessageKey),
          progress,
          progressLabel: t('ach.cardProgress', { pct: Math.floor(progress) }),
          footer: t('ach.cardFooter'),
        })
        const outcome = await shareOrDownload(blob, `365lucky-${id}.png`, t('ach.shareText', { name }))
        if (outcome === 'downloaded') toast.minor(t('ach.saved'))
      } catch {
        toast.error(t('ach.shareFailed'), { kind: 'minor' })
      }
    },
    [live, plan, t],
  )

  const latest = useRef({ t, share })
  useEffect(() => {
    latest.current = { t, share }
  })

  // Announce badges earned since last time. Wait until every draw is loaded so a streak is not judged on half the data.
  useEffect(() => {
    if (!user || !live || draws.length !== plan.drawCount) return
    const key = `lucky365-achievements:${SAVINGS_ADDRESS.toLowerCase()}:${user.toLowerCase()}:${planId}`
    const { announce, nextSeen } = evaluateNew(list, loadSeen(localStorage, key))
    if (announce.length === 0 && loadSeen(localStorage, key) !== null) return
    saveSeen(localStorage, key, nextSeen)
    const { t: tr, share: doShare } = latest.current
    if (announce.length > 0) emitMascot('milestone')
    for (const badge of announce) {
      toast.show({
        tone: 'success',
        kind: 'milestone',
        title: tr('ach.unlocked', { name: tr(`ach.${badge.id}.title` as MessageKey) }),
        body: tr(`ach.${badge.id}.desc` as MessageKey),
        actions: [{ label: tr('ach.share'), onClick: () => void doShare(badge.id) }],
      })
    }
  }, [list, user, live, plan, draws.length, planId])

  return { list, share }
}
