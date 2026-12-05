import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useIsDesktop } from '@/hooks/useIsDesktop'

/**
 * On phones the main action floats near the bottom of the screen, in easy reach of the thumb.
 * It sits above the "Built with Arc Studio" label (fixed bottom-right, about 52px tall) so neither covers the other.
 * On larger screens it stays inline in its card. It is portalled because cards use backdrop-filter, which would trap `fixed`.
 */
export function StickyAction({ children, sticky = true }: { children: ReactNode; sticky?: boolean }) {
  const isDesktop = useIsDesktop()
  if (!sticky || isDesktop) return <>{children}</>
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 z-40 px-4" style={{ bottom: 'calc(64px + env(safe-area-inset-bottom))' }}>
      <div
        className="pointer-events-auto mx-auto max-w-md rounded-2xl p-2 shadow-xl [&>*]:!mt-0 [&>.btn-primary]:!min-h-[56px] [&>.btn-primary]:text-base"
        style={{ background: 'var(--sheet)', border: '1px solid var(--border)' }}
      >
        {children}
      </div>
    </div>,
    document.body,
  )
}
