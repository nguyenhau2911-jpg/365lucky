import { useSyncExternalStore } from 'react'

const QUERY = '(min-width: 640px)'

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(QUERY)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

/** True from about 640px up, where the navigation sits in a left column. Below that the app is the one-column phone layout. */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches)
}
