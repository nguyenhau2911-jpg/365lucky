import { Download } from 'lucide-react'
import { useAccount } from 'wagmi'
import { BackupImportButton } from '@/components/BackupImportButton'
import { useI18n } from '@/i18n'
import { exportBackupFile } from '@/lib/backupIo'
import { toast } from '@/lib/toast'

/** Settings: keep a copy of your draw secret, and restore it. */
export function BackupSection() {
  const { t } = useI18n()
  const { address } = useAccount()

  const onExport = () => {
    if (!address) return
    const count = exportBackupFile(address)
    if (count === 0) toast.info(t('backup.none'), { kind: 'minor' })
    else toast.minor(t('backup.exported'))
  }

  return (
    <div>
      <div className="label mb-2">{t('backup.title')}</div>
      <p className="mb-3 text-pretty text-xs" style={{ color: 'var(--muted)' }}>
        {t('backup.body')}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" className="btn-ghost w-full" disabled={!address} onClick={onExport}>
          <Download className="size-4" aria-hidden /> {t('backup.export')}
        </button>
        <BackupImportButton />
      </div>
      {!address && (
        <p className="mt-2 text-xs" style={{ color: 'var(--subtle)' }}>
          {t('backup.connect')}
        </p>
      )}
    </div>
  )
}
