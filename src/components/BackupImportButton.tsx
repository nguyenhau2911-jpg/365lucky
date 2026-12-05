import { Upload } from 'lucide-react'
import { useRef } from 'react'
import { useAccount } from 'wagmi'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { importBackupText } from '@/lib/backupIo'
import { toast } from '@/lib/toast'

/** Picks a backup file and restores its secrets. Shown in Settings and where a lost secret is reported. */
export function BackupImportButton({ onImported }: { onImported?: () => void }) {
  const { t } = useI18n()
  const { address } = useAccount()
  const input = useRef<HTMLInputElement>(null)

  const onFile = async (file: File | undefined) => {
    if (!file || !address) return
    const result = importBackupText(address, await file.text())
    if (result.ok) {
      toast.success(t('backup.imported', { n: result.count }), { kind: 'milestone' })
      onImported?.()
    } else {
      toast.error(t(`backup.err.${result.reason}` as MessageKey), { kind: 'minor' })
    }
    // Allow choosing the same file again.
    if (input.current) input.current.value = ''
  }

  return (
    <>
      <input ref={input} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void onFile(e.target.files?.[0])} />
      <button type="button" className="btn-ghost w-full" disabled={!address} onClick={() => input.current?.click()}>
        <Upload className="size-4" aria-hidden /> {t('backup.import')}
      </button>
    </>
  )
}
