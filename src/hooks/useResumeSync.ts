import { useEffect, useRef } from 'react'
import { useAccount, useReconnect } from 'wagmi'

/**
 * Keeps the screen fresh without ever reloading the page:
 * - when you come back to the tab (or the network returns), reconnect the wallet you used last and refresh the data;
 * - when the wallet reports a different account or network, refresh the data in place.
 * Data already on screen stays visible while the new data loads.
 */
export function useResumeSync(refetch: () => Promise<unknown> | void): void {
  const { status, address, chainId } = useAccount()
  const { reconnect } = useReconnect()
  const latest = useRef({ refetch, reconnect, status })
  useEffect(() => {
    latest.current = { refetch, reconnect, status }
  })

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      const { refetch: reload, reconnect: restore, status: current } = latest.current
      // A wallet you disconnected on purpose stays disconnected; only a lost connection is restored.
      if (current === 'disconnected') restore()
      void reload()
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [])

  // The wallet switched account or network: read the new data, no reload.
  useEffect(() => {
    void latest.current.refetch()
  }, [address, chainId])
}
