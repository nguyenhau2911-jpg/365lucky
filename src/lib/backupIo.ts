import type { Address } from 'viem'
import { backupFileName, buildBackup, parseBackup, type BackupResult } from '@/lib/backup'
import { downloadText } from '@/lib/download'
import { importSecrets, listSecrets, SAVINGS_ADDRESS } from '@/lib/savings'

/** Saves the draw secrets of this wallet as a file. Returns how many were saved. */
export function exportBackupFile(address: Address): number {
  const secrets = listSecrets(address)
  const count = Object.keys(secrets).length
  if (count === 0) return 0
  const now = Date.now()
  downloadText(backupFileName(address, now), JSON.stringify(buildBackup(address, SAVINGS_ADDRESS, secrets, now), null, 2), 'application/json')
  return count
}

/** Checks a backup file and, when it is good, adds its secrets to this browser. */
export function importBackupText(address: Address, text: string): BackupResult {
  const result = parseBackup(text, { address, contract: SAVINGS_ADDRESS })
  if (result.ok) importSecrets(address, result.backup.secrets)
  return result
}

const remindedKey = (address: Address) => `lucky365-backup-reminded:${address.toLowerCase()}`

export function wasBackupReminded(address: Address): boolean {
  try {
    return localStorage.getItem(remindedKey(address)) === '1'
  } catch {
    return true
  }
}

export function markBackupReminded(address: Address): void {
  try {
    localStorage.setItem(remindedKey(address), '1')
  } catch {
    /* storage unavailable */
  }
}
