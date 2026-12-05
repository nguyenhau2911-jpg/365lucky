import { FileDown } from 'lucide-react'
import { useI18n } from '@/i18n'
import { downloadText } from '@/lib/download'
import { toast } from '@/lib/toast'

interface Props {
  /** Builds the file when the button is pressed. Return null when there is nothing to export yet. */
  build: () => string | null
  /** File name without the date, for example "365lucky-savings". */
  name: string
}

/** Exports a history as a CSV file that opens in any spreadsheet. */
export function CsvButton({ build, name }: Props) {
  const { t } = useI18n()
  const onClick = () => {
    const text = build()
    if (text === null) {
      toast.info(t('csv.nothing'), { kind: 'minor' })
      return
    }
    downloadText(`${name}-${new Date().toISOString().slice(0, 10)}.csv`, text, 'text/csv;charset=utf-8')
    toast.minor(t('csv.done'))
  }
  return (
    <button type="button" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-xs font-semibold" style={{ color: 'var(--link)' }} onClick={onClick}>
      <FileDown className="size-4" aria-hidden /> {t('csv.export')}
    </button>
  )
}
