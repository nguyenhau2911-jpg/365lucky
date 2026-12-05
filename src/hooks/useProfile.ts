import { useCallback, useSyncExternalStore } from 'react'
import { clearProfile, loadProfile, saveProfile, type Profile } from '@/lib/profile'

/** Profiles are kept per wallet address in this browser only. This keeps one reading per address and tells every screen when it changes. */
const cache = new Map<string, Profile | null>()
const listeners = new Set<() => void>()

const keyOf = (address: string) => address.toLowerCase()
const notify = () => {
  for (const listener of listeners) listener()
}

function read(address: string): Profile | null {
  const key = keyOf(address)
  if (!cache.has(key)) cache.set(key, loadProfile(address))
  return cache.get(key) ?? null
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// Another tab changed a profile: read again.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === null || e.key.startsWith('lucky365-profile:')) {
      cache.clear()
      notify()
    }
  })
}

export function setProfile(address: string, profile: Profile | null): void {
  if (profile) saveProfile(address, profile)
  else clearProfile(address)
  cache.set(keyOf(address), profile)
  notify()
}

/** The saved profile of this wallet, or null when none was set (or no wallet is connected). */
export function useProfile(address: string | undefined) {
  const profile = useSyncExternalStore(subscribe, () => (address ? read(address) : null))
  const save = useCallback((next: Profile) => address && setProfile(address, next), [address])
  const remove = useCallback(() => address && setProfile(address, null), [address])
  return { profile, save, remove }
}
