import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

const randomDigit = () => Math.floor(Math.random() * 10)

/** Decorative only: the digits are random, the real number comes from the chain. */
function Digit({ interval }: { interval: number }) {
  const reduce = useReducedMotion()
  const [digit, setDigit] = useState(0)

  useEffect(() => {
    if (reduce) return
    const id = setInterval(() => setDigit(randomDigit()), interval)
    return () => clearInterval(id)
  }, [reduce, interval])

  return (
    <div
      className="flex h-24 w-[4.5rem] items-center justify-center overflow-hidden rounded-2xl"
      style={{ background: 'var(--accent)', color: 'var(--on-accent)', boxShadow: 'var(--card-shadow)' }}
    >
      <motion.span
        key={digit}
        initial={reduce ? false : { opacity: 0.25, scale: 0.85, y: -8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.07 }}
        className="display text-6xl font-bold tabular-nums"
      >
        {digit}
      </motion.span>
    </div>
  )
}

export function NumberRoller() {
  return (
    <div className="flex items-center justify-center gap-3 py-2" aria-hidden>
      <Digit interval={85} />
      <Digit interval={110} />
      <Digit interval={95} />
    </div>
  )
}
