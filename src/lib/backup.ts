import { encodeAbiParameters, getAddress, isAddress, keccak256, type Address, type Hex } from 'viem'

/**
 * A file with the draw secrets saved in this browser. The secret of your next draw lives only here,
 * so a copy lets you keep drawing after clearing the browser or switching device.
 */
export interface BackupFile {
  app: '365-lucky'
  version: 1
  exportedAt: number
  address: Address
  contract: string
  secrets: Record<string, Hex>
}

export type BackupResult =
  | { ok: true; backup: BackupFile; count: number }
  | { ok: false; reason: 'invalid' | 'version' | 'address' | 'contract' | 'secret' | 'empty' }

const HEX32 = /^0x[0-9a-fA-F]{64}$/

export function commitmentOf(secret: Hex, user: Address): Hex {
  return keccak256(encodeAbiParameters([{ type: 'bytes32' }, { type: 'address' }], [secret, user]))
}

export function buildBackup(address: Address, contract: string, secrets: Record<string, Hex>, now: number): BackupFile {
  return { app: '365-lucky', version: 1, exportedAt: now, address, contract: contract.toLowerCase(), secrets }
}

export function backupFileName(address: Address, now: number): string {
  const day = new Date(now).toISOString().slice(0, 10)
  return `365lucky-backup-${address.slice(2, 8).toLowerCase()}-${day}.json`
}

/** Reads and checks a backup. Every secret must match its commitment for this wallet, so a damaged or foreign file is refused. */
export function parseBackup(text: string, expect: { address: Address; contract: string }): BackupResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'invalid' }
  }
  if (typeof data !== 'object' || data === null) return { ok: false, reason: 'invalid' }
  const file = data as Partial<BackupFile>
  if (file.app !== '365-lucky' || typeof file.secrets !== 'object' || file.secrets === null) return { ok: false, reason: 'invalid' }
  if (file.version !== 1) return { ok: false, reason: 'version' }
  if (typeof file.address !== 'string' || !isAddress(file.address) || getAddress(file.address) !== getAddress(expect.address)) {
    return { ok: false, reason: 'address' }
  }
  if (typeof file.contract !== 'string' || file.contract.toLowerCase() !== expect.contract.toLowerCase()) return { ok: false, reason: 'contract' }

  const entries = Object.entries(file.secrets)
  if (entries.length === 0) return { ok: false, reason: 'empty' }
  const secrets: Record<string, Hex> = {}
  for (const [commitment, secret] of entries) {
    if (!HEX32.test(commitment) || typeof secret !== 'string' || !HEX32.test(secret)) return { ok: false, reason: 'secret' }
    if (commitmentOf(secret, expect.address).toLowerCase() !== commitment.toLowerCase()) return { ok: false, reason: 'secret' }
    secrets[commitment] = secret
  }
  return {
    ok: true,
    count: entries.length,
    backup: { app: '365-lucky', version: 1, exportedAt: Number(file.exportedAt ?? 0), address: getAddress(expect.address), contract: file.contract.toLowerCase(), secrets },
  }
}
