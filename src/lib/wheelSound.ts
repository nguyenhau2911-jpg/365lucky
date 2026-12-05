/** Small synthesized sounds for the wheel. No audio files: everything is made with the Web Audio API. */

let ctx: AudioContext | null = null

function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

function beep(freq: number, start: number, length: number, volume: number, type: OscillatorType = 'triangle'): void {
  const c = audio()
  if (!c) return
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, c.currentTime + start)
  gain.gain.setValueAtTime(0.0001, c.currentTime + start)
  gain.gain.exponentialRampToValueAtTime(volume, c.currentTime + start + 0.005)
  gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + length)
  osc.connect(gain).connect(c.destination)
  osc.start(c.currentTime + start)
  osc.stop(c.currentTime + start + length + 0.02)
}

/** The click of the pointer passing a slot. Pitch rises a little with `speed` (0 to 1). */
export function playTick(speed = 0.5): void {
  beep(520 + speed * 380, 0, 0.05, 0.08, 'square')
}

/** A rising arpeggio for a result that costs money (low) or a happy one for a waived fine (high). */
export function playResult(waived: boolean): void {
  const notes = waived ? [523, 659, 784, 1047] : [392, 330, 262, 196]
  notes.forEach((f, i) => beep(f, i * 0.12, 0.28, 0.12, waived ? 'triangle' : 'sawtooth'))
}
