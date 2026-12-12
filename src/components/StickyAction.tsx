import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useIsDesktop } from '@/hooks/useIsDesktop'

/**
 * On phones the main action floats near the bottom of the screen, in easy reach of the thumb.
 * It sits above the "Built with Arc Studio" label (fixed bottom-right, about 52px tall) so neither covers the other.
 * On larger screens it stays inline in its card. It is portalled because cards use backdrop-filter, which would trap `fixed`.
 *
 * While the place where the action belongs is on screen the action stays there, in its card. It only floats once that place has
 * scrolled out of view. Otherwise the floating bar would cover whatever sits under it at the top of the page (for example the
 * "Hide balances" button of the progress card), and a tap on that control would reach the bar's action instead.
 */
export function StickyAction({ children, sticky = true }: { children: ReactNode; sticky?: boolean }) {
  const isDesktop = useIsDesktop()
  const anchor = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(true)
  const floats = sticky && !isDesktop

  useEffect(() => {
    const el = anchor.current
    if (!floats || !el || typeof IntersectionObserver === 'undefined') return
    // The bottom 160px of the screen is where the floating bar would sit: an action only counts as "in its place" above that.
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: '0px 0px -160px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [floats])

  if (!floats) return <>{children}</>
  return (
    // The wrapper keeps the room of the action, so nothing jumps when the action floats away or comes back.
    <div ref={anchor} style={{ minHeight: 56 }}>
      {inView
        ? children
        : createPortal(
            <div className="pointer-events-none fixed inset-x-0 z-40 px-4" style={{ bottom: 'calc(64px + env(safe-area-inset-bottom))' }}>
              <div
                className="pointer-events-auto mx-auto max-w-md rounded-2xl p-2 shadow-xl [&>*]:!mt-0 [&>.btn-primary]:!min-h-[56px] [&>.btn-primary]:text-base"
                style={{ background: 'var(--sheet)', border: '1px solid var(--border)' }}
              >
                {children}
              </div>
            </div>,
            document.body,
          )}
    </div>
  )
}
