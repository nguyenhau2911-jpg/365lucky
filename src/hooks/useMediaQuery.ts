import { useSyncExternalStore } from 'react'

/** True while the screen matches the media query, and updates when the window is resized or rotated. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query)
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )
}

/** The navigation fits beside the content as a fixed column (1024px and up). Below that it is a drawer. */
export const SIDEBAR_QUERY = '(min-width: 1024px)'

/** Wide enough for two columns beside the navigation (1280px and up). */
export const WIDE_QUERY = '(min-width: 1280px)'
