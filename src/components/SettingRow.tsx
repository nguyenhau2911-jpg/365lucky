import type { LucideIcon } from 'lucide-react'
import { ChevronDown } from 'lucide-react'
import { Switch } from '@/components/Switch'
import { useI18n } from '@/i18n'

interface Props {
  icon: LucideIcon
  title: string
  caption: string
  checked: boolean
  onChange: (next: boolean) => void
  /** Accessible name of the switch. */
  switchLabel: string
  busy?: boolean
  /** Makes the text area an expand button; omit for a plain row. */
  expand?: { open: boolean; onToggle: () => void; controls: string; disabled?: boolean }
}

/** One setting: icon tile, title with a one-line status, On/Off word, and the switch. */
export function SettingRow({ icon: Icon, title, caption, checked, onChange, switchLabel, busy, expand }: Props) {
  const { t } = useI18n()

  const text = (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl" style={{ background: 'var(--surface-muted)', color: 'var(--link)' }}>
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-snug">{title}</span>
        <span className="block text-pretty text-xs leading-snug" style={{ color: 'var(--subtle)' }}>
          {caption}
        </span>
      </span>
      {expand && !expand.disabled && (
        <ChevronDown className="size-4 shrink-0 transition-transform" style={{ color: 'var(--subtle)', transform: expand.open ? 'rotate(180deg)' : 'none' }} />
      )}
    </>
  )

  return (
    <div className="inner flex items-center gap-1 py-2 pl-3 pr-2">
      {expand ? (
        <button
          type="button"
          className="flex min-h-[48px] min-w-0 flex-1 items-center gap-3 rounded-xl text-left disabled:cursor-default"
          aria-expanded={expand.open}
          aria-controls={expand.controls}
          disabled={expand.disabled}
          onClick={expand.onToggle}
        >
          {text}
        </button>
      ) : (
        <div className="flex min-h-[48px] min-w-0 flex-1 items-center gap-3">{text}</div>
      )}
      <span className="w-8 shrink-0 text-right text-xs font-semibold uppercase tracking-wide" style={{ color: checked ? 'var(--link)' : 'var(--subtle)' }}>
        {checked ? t('toggle.on') : t('toggle.off')}
      </span>
      <Switch checked={checked} label={switchLabel} onChange={onChange} busy={busy} />
    </div>
  )
}
