import { ChevronDown } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'

interface Props {
  title: string
  /** A short line shown next to the title while it is closed. */
  summary?: string
  defaultOpen?: boolean
  children: ReactNode
}

/** A card whose body folds away. Used for the secondary parts on narrow screens, instead of hiding them. */
export function Accordion({ title, summary, defaultOpen = false, children }: Props) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  return (
    <section className="card p-5 sm:p-6">
      <button
        type="button"
        className="-m-2 flex min-h-[44px] w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-xl p-2 text-left"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="min-w-0">
          <span className="label block">{title}</span>
          {!open && summary && (
            <span className="mt-0.5 block truncate text-xs" style={{ color: 'var(--muted)' }}>
              {summary}
            </span>
          )}
        </span>
        <ChevronDown className="size-5 shrink-0 transition-transform" style={{ color: 'var(--subtle)', transform: open ? 'rotate(180deg)' : 'none' }} aria-hidden />
      </button>
      {open && (
        <div id={id} className="mt-3">
          {children}
        </div>
      )}
    </section>
  )
}
