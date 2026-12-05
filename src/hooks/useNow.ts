import { useEffect, useState } from 'react'

/** Current time in ms, refreshed every `everySeconds`. */
export function useNow(everySeconds = 30): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everySeconds * 1000)
    return () => clearInterval(id)
  }, [everySeconds])
  return now
}
