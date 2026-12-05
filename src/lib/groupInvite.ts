import type { Hex } from 'viem'

/** The invite code is secret and only its hash is onchain, so the device that made it keeps the code to rebuild the link later. */
const key = (fundId: number | bigint) => `lucky365-group-code:${String(fundId)}`

export function loadInviteCode(fundId: number | bigint): Hex | null {
  try {
    const v = localStorage.getItem(key(fundId))
    return v && /^0x[0-9a-fA-F]{32,128}$/.test(v) ? (v as Hex) : null
  } catch {
    return null
  }
}

export function saveInviteCode(fundId: number | bigint, code: Hex | null): void {
  try {
    if (code) localStorage.setItem(key(fundId), code)
    else localStorage.removeItem(key(fundId))
  } catch {
    /* storage unavailable */
  }
}
