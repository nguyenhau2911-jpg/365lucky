/** A placeholder with the shape of a card, shown while data loads so the screen is never empty. */
export function CardSkeleton({ rows = 3, tall = false }: { rows?: number; tall?: boolean }) {
  return (
    <section className="card p-5 sm:p-6" aria-busy="true" aria-live="polite">
      <div className="h-3 w-24 animate-pulse rounded-full" style={{ background: 'var(--surface-muted)' }} />
      <div className={`mt-4 animate-pulse rounded-2xl ${tall ? 'h-32' : 'h-16'}`} style={{ background: 'var(--surface-muted)' }} />
      <div className="mt-4 space-y-2.5">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="h-3 animate-pulse rounded-full" style={{ background: 'var(--surface-muted)', width: `${90 - i * 14}%` }} />
        ))}
      </div>
    </section>
  )
}
