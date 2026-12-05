import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useProfile } from '@/hooks/useProfile'
import { addReport, choiceIdentity, DEFAULT_CHOICE, loadChoice, loadReports, publishIdentity, readDirectory, removeReport, resolveMember, saveChoice, type GroupChoice, type MemberView, type NameReport, type ReportReason } from '@/lib/groupProfiles'
import { loadProfile } from '@/lib/profile'

/**
 * Names and pictures inside groups, kept outside the chain (this browser only for now).
 * One small store tells every screen when a choice, a report or the demo switch changes.
 */
const listeners = new Set<() => void>()
let version = 0
const bump = () => {
  version += 1
  for (const l of listeners) l()
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

const DEMO_KEY = 'lucky365-group-demo'
let demoOn = (() => {
  try {
    return localStorage.getItem(DEMO_KEY) === '1'
  } catch {
    return false
  }
})()

export function setGroupDemo(next: boolean): void {
  demoOn = next
  try {
    localStorage.setItem(DEMO_KEY, next ? '1' : '0')
  } catch {
    /* storage unavailable */
  }
  bump()
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === null || e.key.startsWith('lucky365-group-') || e.key.startsWith('lucky365-mock-directory') || e.key.startsWith('lucky365-name-reports')) bump()
  })
}

/** Saves what you show in one group and shares (or stops sharing) it in the mock directory. */
export function saveGroupChoice(me: string, fundId: number, choice: GroupChoice): void {
  saveChoice(me, fundId, choice)
  publishIdentity(fundId, me, choiceIdentity(choice, loadProfile(me)))
  bump()
}

export function reportName(me: string, fundId: number, target: string, reason: ReportReason, note: string): void {
  addReport(me, { fundId, target, reason, note }, Date.now())
  bump()
}

export function unreportName(me: string, fundId: number, target: string): void {
  removeReport(me, fundId, target)
  bump()
}

/** Everything a screen needs to show the members of one group with their names and pictures. */
export function useGroupIdentities(fundId: number, me: string | undefined) {
  const tick = useSyncExternalStore(subscribe, () => version)
  const demo = useSyncExternalStore(subscribe, () => demoOn)
  const { profile } = useProfile(me)

  const data = useMemo(
    () => ({
      choice: me ? loadChoice(me, fundId) : DEFAULT_CHOICE,
      directory: readDirectory(fundId),
      reports: me ? loadReports(me) : ([] as NameReport[]),
    }),
    // `tick` changes whenever any stored choice, report or directory entry changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [me, fundId, tick],
  )

  const resolve = useCallback(
    (address: string): MemberView => resolveMember({ address, me, myChoice: data.choice, myProfile: profile, directory: data.directory, reports: data.reports, fundId, demo }),
    [me, data, profile, fundId, demo],
  )
  return { resolve, choice: data.choice, demo, profile }
}
