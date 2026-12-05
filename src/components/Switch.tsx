import { Loader2 } from 'lucide-react'

interface Props {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  /** True while the change is being confirmed; the switch keeps its state and ignores taps. */
  busy?: boolean
}

/** Accessible on/off switch: a 52x44 tap target around a 44x26 track. */
export function Switch({ checked, onChange, label, busy = false }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-busy={busy}
      aria-label={label}
      disabled={busy}
      onClick={() => onChange(!checked)}
      className="group flex h-11 w-[52px] shrink-0 items-center justify-center rounded-full disabled:cursor-wait"
    >
      <span
        className="relative block h-[26px] w-[44px] rounded-full transition-colors duration-200 group-active:scale-95"
        style={{
          background: checked ? 'var(--accent)' : 'var(--surface-muted)',
          boxShadow: `inset 0 0 0 1px ${checked ? 'transparent' : 'var(--border-strong)'}`,
          opacity: busy ? 0.7 : 1,
        }}
      >
        <span
          className="absolute left-[3px] top-[3px] flex size-5 items-center justify-center rounded-full transition-transform duration-200"
          style={{
            transform: checked ? 'translateX(18px)' : 'translateX(0)',
            background: '#ffffff',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.35)',
          }}
        >
          {busy && <Loader2 className="size-3 animate-spin" style={{ color: '#0b2545' }} />}
        </span>
      </span>
    </button>
  )
}
