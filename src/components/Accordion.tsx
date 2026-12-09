import { ChevronDown } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'

interface Props {
  title: string
  /** A short line shown next to the title while it is closed. */
  summary?: string
  defaultOpen?: boolean
  /** Extra classes for the title line (for example a larger size). */
  titleClassName?: string
  /** Let the body use the card's full height (for a card stretched beside a taller one). */
  fill?: boolean
  children: ReactNode
}

/** A card whose body folds away. Used for the secondary parts on narrow screens, instead of hiding them. */
export function Accordion({ title, summary, defaultOpen = false, titleClassName = '', fill = false, children }: Props) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  return (
    <section className={`card p-5 sm:p-6 ${fill ? 'flex flex-col' : ''}`}>
      {/* The title is a heading with the button inside it, so the page outline and the fold control both work. */}
      <h2 className="m-0">
        <button
          type="button"
          className="-m-2 flex min-h-[44px] w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-xl p-2 text-left"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
        >
          <span className="min-w-0">
            <span className={`label block ${titleClassName}`}>{title}</span>
            {!open && summary && (
              <span className="mt-0.5 block truncate text-xs" style={{ color: 'var(--muted)' }}>
                {summary}
              </span>
            )}
          </span>
          <ChevronDown className="size-5 shrink-0 transition-transform" style={{ color: 'var(--subtle)', transform: open ? 'rotate(180deg)' : 'none' }} aria-hidden />
        </button>
      </h2>
      {open && (
        <div id={id} className={`mt-3 ${fill ? 'flex min-h-0 flex-1 flex-col' : ''}`}>
          {children}
        </div>
      )}
    </section>
  )
}
