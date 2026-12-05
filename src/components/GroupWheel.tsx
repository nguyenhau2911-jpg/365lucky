import { useEffect, useRef } from 'react'
import { playResult, playTick } from '@/lib/wheelSound'

export interface WheelSlot {
  label: string
  waive: boolean
}

interface Props {
  slots: WheelSlot[]
  /** idle: still; spinning: turning until the result is known; landing: slows down onto `target`; done: still on `target`. */
  phase: 'idle' | 'spinning' | 'landing' | 'done'
  target: number | null
  sound: boolean
  onLanded?: () => void
}

const COLORS = ['var(--accent)', 'var(--paid)', 'var(--today)', 'var(--pending)', 'var(--danger)', 'var(--large)', '#a78bfa', '#f472b6']
const SPIN_DEG_PER_SEC = 540
const LAND_MS = 4200
const EXTRA_TURNS = 5

/** The angle (clockwise, degrees) that puts the middle of slot `k` under the pointer at the top. */
export function landingAngle(k: number, count: number): number {
  const step = 360 / count
  return (360 - ((k + 0.5) * step) % 360) % 360
}

/** Which slot is under the pointer when the wheel is turned `deg` degrees clockwise. */
export function slotAtPointer(deg: number, count: number): number {
  const step = 360 / count
  return Math.floor(((((360 - (deg % 360)) % 360) + 360) % 360) / step) % count
}

const polar = (r: number, deg: number): [number, number] => {
  const rad = ((deg - 90) * Math.PI) / 180
  return [150 + r * Math.cos(rad), 150 + r * Math.sin(rad)]
}

/**
 * A prize wheel drawn in SVG. It only plays the animation: which slot it stops on is `target`, chosen by the contract.
 * Sound is made of small synthesized ticks; it is skipped when `sound` is false or the person prefers reduced motion.
 */
export function GroupWheel({ slots, phase, target, sound, onLanded }: Props) {
  const rotor = useRef<SVGGElement | null>(null)
  const angle = useRef(0)
  const lastSlot = useRef(-1)
  const onLandedRef = useRef(onLanded)
  useEffect(() => {
    onLandedRef.current = onLanded
  })
  const count = slots.length
  const step = 360 / count

  useEffect(() => {
    const apply = (deg: number) => {
      angle.current = deg
      rotor.current?.setAttribute('transform', `rotate(${deg} 150 150)`)
    }
    const slotUnderPointer = (deg: number) => slotAtPointer(deg, count)
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (phase === 'done' && target !== null) {
      apply(landingAngle(target, count))
      return
    }
    if (phase === 'idle') return

    let raf = 0
    let last = performance.now()

    if (phase === 'spinning') {
      if (reduced) return
      const loop = (now: number) => {
        const dt = (now - last) / 1000
        last = now
        apply(angle.current + SPIN_DEG_PER_SEC * dt)
        const s = slotUnderPointer(angle.current)
        if (sound && s !== lastSlot.current) playTick(0.9)
        lastSlot.current = s
        raf = requestAnimationFrame(loop)
      }
      raf = requestAnimationFrame(loop)
      return () => cancelAnimationFrame(raf)
    }

    // landing
    if (target === null) return
    const from = angle.current % 360
    const to = from + 360 * EXTRA_TURNS + ((landingAngle(target, count) - from + 360) % 360)
    if (reduced) {
      apply(landingAngle(target, count))
      onLandedRef.current?.()
      return
    }
    const startedAt = performance.now()
    const loop = (now: number) => {
      const p = Math.min(1, (now - startedAt) / LAND_MS)
      const eased = 1 - Math.pow(1 - p, 3)
      apply(from + (to - from) * eased)
      const s = slotUnderPointer(angle.current)
      if (sound && s !== lastSlot.current) playTick(1 - p)
      lastSlot.current = s
      if (p < 1) raf = requestAnimationFrame(loop)
      else {
        apply(landingAngle(target, count))
        if (sound) playResult(slots[target]?.waive ?? false)
        onLandedRef.current?.()
      }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [phase, target, count, step, sound, slots])

  return (
    <div className="mx-auto w-full max-w-[22rem]" role="img" aria-label={slots.map((s) => s.label).join(', ')}>
      <svg viewBox="0 0 300 300" className="w-full drop-shadow-lg">
        <g ref={rotor}>
          {slots.map((slot, i) => {
            const [x1, y1] = polar(140, i * step)
            const [x2, y2] = polar(140, (i + 1) * step)
            const [tx, ty] = polar(98, (i + 0.5) * step)
            const mid = (i + 0.5) * step
            return (
              <g key={i}>
                <path d={`M150 150 L${x1} ${y1} A140 140 0 0 1 ${x2} ${y2} Z`} fill={slot.waive ? 'var(--surface-muted)' : COLORS[i % COLORS.length]} stroke="var(--bg)" strokeWidth="2" />
                <text x={tx} y={ty} fill={slot.waive ? 'var(--ink)' : '#0b1020'} fontSize={count > 8 ? 10 : 11} fontWeight="700" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${mid} ${tx} ${ty})`}>
                  {slot.label}
                </text>
              </g>
            )
          })}
        </g>
        <circle cx="150" cy="150" r="18" fill="var(--bg)" stroke="var(--accent)" strokeWidth="4" />
        <path d="M150 4 L138 30 L162 30 Z" fill="var(--ink)" stroke="var(--bg)" strokeWidth="2" />
      </svg>
    </div>
  )
}
