import { encodeAbiParameters, keccak256, toHex, type Address, type Hex } from 'viem'
import { arcTestnet } from 'viem/chains'
import { getUsdc } from '@/onchain-facts'
import { Amount, usdcDecimalsFor } from '@/onchain-money'

export const CHAIN_ID = arcTestnet.id
export const PLAN_LENGTH = 365
export const VND_PER_NUMBER_UNIT = 1000n

const rawAddress = import.meta.env.VITE_SAVINGS_CONTRACT as string | undefined
export const SAVINGS_ADDRESS = (rawAddress ?? '') as Address

const usdcFact = getUsdc(CHAIN_ID)
if (!usdcFact) throw new Error(`USDC is not registered for chain ${CHAIN_ID}`)
export const USDC_ADDRESS = usdcFact.address as Address
export const USDC_DECIMALS = usdcDecimalsFor(CHAIN_ID)

/** Mirrors the contract's DrawState enum. */
export const DrawState = {
  NoPlan: 0,
  NeedsCommit: 1,
  WaitingForBlock: 2,
  ReadyToDraw: 3,
  DepositDue: 4,
  DoneToday: 5,
  Completed: 6,
} as const
export type DrawStateValue = (typeof DrawState)[keyof typeof DrawState]

/** Mirrors the contract's Status enum. */
export const PlanStatus = { None: 0, Active: 1, Completed: 2, Withdrawn: 3, Cancelled: 4 } as const

export interface PlanData {
  status: number
  startedAt: bigint
  vndPerUsdc: bigint
  remaining: number
  drawCount: number
  paidCount: number
  lastCommitDayPlusOne: bigint
  totalDeposited: bigint
  pendingNumber: number
  pendingAmount: bigint
  commitment: Hex
  commitBlock: bigint
}

export interface DrawRecord {
  number: number
  day: bigint
  revealedAt: bigint
  amount: bigint
  paid: boolean
  paidAt: bigint
  seed: Hex
  blockHashUsed: Hex
}

/** Deposit for a number, rounded up like the contract does. */
export function requiredDepositRaw(number: number, vndPerUsdc: bigint): bigint {
  const numerator = BigInt(number) * VND_PER_NUMBER_UNIT * 10n ** BigInt(USDC_DECIMALS)
  return (numerator + vndPerUsdc - 1n) / vndPerUsdc
}

export function vndFor(number: number): number {
  return number * Number(VND_PER_NUMBER_UNIT)
}

/** VND equivalent of a raw USDC amount at the plan's fixed rate (rounded down). */
export function usdcToVnd(raw: bigint, vndPerUsdc: bigint): number {
  return Number((raw * vndPerUsdc) / 10n ** BigInt(USDC_DECIMALS))
}

export function fmtUsdcExact(raw: bigint): string {
  return Amount.fromRaw(raw, USDC_DECIMALS).toString()
}

export function fmtCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':')
}

/* ---------- draw secrets (stay in this browser until the reveal) ---------- */

const secretKey = (user: Address) => `savings-secrets:${SAVINGS_ADDRESS.toLowerCase()}:${user.toLowerCase()}`

type SecretMap = Record<string, Hex>

function readSecrets(user: Address): SecretMap {
  try {
    const raw = localStorage.getItem(secretKey(user))
    return raw ? (JSON.parse(raw) as SecretMap) : {}
  } catch {
    return {}
  }
}

export function createCommit(user: Address): { secret: Hex; commitment: Hex } {
  const secret = toHex(crypto.getRandomValues(new Uint8Array(32)))
  const commitment = keccak256(encodeAbiParameters([{ type: 'bytes32' }, { type: 'address' }], [secret, user]))
  return { secret, commitment }
}

export function saveSecret(user: Address, commitment: Hex, secret: Hex): void {
  const map = readSecrets(user)
  map[commitment] = secret
  // Keep only the most recent few; older commitments are long expired.
  const keys = Object.keys(map)
  for (const old of keys.slice(0, Math.max(0, keys.length - 5))) delete map[old]
  localStorage.setItem(secretKey(user), JSON.stringify(map))
}

/** Every saved draw secret for this wallet, for the backup file. */
export function listSecrets(user: Address): Record<string, Hex> {
  return readSecrets(user)
}

/** Adds secrets from a backup file without dropping the ones already saved. */
export function importSecrets(user: Address, incoming: Record<string, Hex>): void {
  localStorage.setItem(secretKey(user), JSON.stringify({ ...readSecrets(user), ...incoming }))
}

export function loadSecret(user: Address, commitment: Hex): Hex | undefined {
  return readSecrets(user)[commitment]
}
