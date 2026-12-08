import { useId } from 'react'

interface Props {
  /** 0 to 100. */
  pct: number
  size?: number
  stroke?: number
  /** The words read out for the ring, for example "Saved so far". */
  label: string
  /** Text in the middle, for example "2.1%". */
  center: string
}

/** A ring that fills as the goal is reached. Gold while saving, mint once the goal is complete. */
export function ProgressRing({ pct, size = 104, stroke = 10, label, center }: Props) {
  const id = useId().replace(/:/g, '')
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, pct))
  const done = clamped >= 100
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(clamped * 10) / 10} aria-label={label} className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden focusable="false" className="-rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={done ? 'var(--mint)' : 'var(--accent-hover)'} />
            <stop offset="100%" stopColor={done ? 'var(--mint)' : 'var(--accent)'} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--surface-muted)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped / 100)}
          style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="display text-xl font-bold tabular-nums">{center}</span>
      </div>
    </div>
  )
}
