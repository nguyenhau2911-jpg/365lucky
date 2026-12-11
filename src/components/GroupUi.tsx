import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

/** A dashed box with an icon and a line of text: the empty state of a list. */
export function GroupEmpty({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl px-4 py-8 text-center" style={{ background: 'var(--surface-strong)', border: '1px dashed var(--border-strong)' }}>
      <span className="flex size-12 items-center justify-center rounded-full" style={{ background: 'var(--surface-muted)', color: 'var(--ink)' }}>
        <Icon className="size-6" aria-hidden />
      </span>
      <div className="max-w-sm text-pretty text-sm" style={{ color: 'var(--ink-2)' }}>
        {children}
      </div>
    </div>
  )
}

/** A number with a small caption and an icon, in the same tile used on the other pages. */
export function GroupStat({ icon: Icon, label, value, className }: { icon: LucideIcon; label: string; value: ReactNode; className?: string }) {
  return (
    <div className={`stat ${className ?? ''}`}>
      <span className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--muted)' }}>
        <Icon className="size-3.5 shrink-0" aria-hidden />
        <span className="min-w-0 break-words">{label}</span>
      </span>
      <span className="display text-xl font-bold tabular-nums">{value}</span>
    </div>
  )
}

/** The title of a card: a small icon and an upper-case label, with room on the right for a button or a count. */
export function GroupTitle({ icon: Icon, color = 'var(--accent)', children, aside }: { icon: LucideIcon; color?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="label flex min-w-0 items-center gap-2">
        <Icon className="size-4 shrink-0" style={{ color }} aria-hidden />
        <span className="min-w-0">{children}</span>
      </h3>
      {aside}
    </div>
  )
}

/** A numbered step heading used by the create and join forms. */
export function GroupStep({ n, title, hint }: { n: number; title: string; hint?: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums" style={{ background: 'var(--accent)', color: 'var(--on-accent)' }} aria-hidden>
        {n}
      </span>
      <div className="min-w-0">
        <h3 className="display text-base font-bold leading-tight">{title}</h3>
        {hint && (
          <p className="mt-0.5 text-pretty text-sm" style={{ color: 'var(--muted)' }}>
            {hint}
          </p>
        )}
      </div>
    </div>
  )
}

/** Percent text that follows the language (31,3 in Vietnamese, 31.3 in English). */
export const pctText = (n: number, locale: string): string => n.toLocaleString(locale, { maximumFractionDigits: 1 })
