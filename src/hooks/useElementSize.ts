import { useEffect, useState } from 'react'

/**
 * The size of an element, kept up to date as it changes (the window is resized, a card is folded open, a sidebar moves).
 * Give `ref` to the element. It also works when the element shows up later than the component does.
 */
export function useElementSize<T extends HTMLElement>(): { ref: (node: T | null) => void; width: number; height: number } {
  const [element, setElement] = useState<T | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      const box = entry.contentRect
      const next = { width: Math.round(box.width), height: Math.round(box.height) }
      setSize((prev) => (prev.width === next.width && prev.height === next.height ? prev : next))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])
  return { ref: setElement, ...size }
}
