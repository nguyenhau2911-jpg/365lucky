import { PiggyBank } from 'lucide-react'
import { SettingRow } from '@/components/SettingRow'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { emitMascot, MASCOT_FREQUENCIES, MASCOT_TONES, type MascotFrequency, type MascotTone } from '@/lib/mascot'
import { useMascotPrefs } from '@/lib/prefs'

function Choice<T extends string>({ label, value, options, onPick, name }: { label: string; value: T; options: readonly T[]; onPick: (next: T) => void; name: (v: T) => string }) {
  return (
    <div>
      <div className="label mb-2">{label}</div>
      <div className="inner grid gap-1 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={value === o} onClick={() => onPick(o)} className="min-h-[44px] rounded-xl px-1 text-sm font-semibold transition-colors" style={{ background: value === o ? 'var(--accent)' : 'transparent', color: value === o ? 'var(--on-accent)' : 'var(--ink-2)' }}>
            {name(o)}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Settings for the piggy mascot: on or off, its tone and how often it speaks. */
export function MascotSettings() {
  const { t } = useI18n()
  const prefs = useMascotPrefs()
  return (
    <div className="space-y-3">
      <SettingRow icon={PiggyBank} title={t('mascot.title')} caption={prefs.enabled ? t('mascot.captionOn') : t('mascot.captionOff')} checked={prefs.enabled} onChange={(enabled) => prefs.set({ enabled })} switchLabel={t('mascot.title')} />
      {prefs.enabled && (
        <>
          <Choice<MascotTone> label={t('mascot.tone')} value={prefs.tone} options={MASCOT_TONES} onPick={(tone) => prefs.set({ tone })} name={(v) => t(`mascot.tone.${v}` as MessageKey)} />
          <p className="px-1 text-xs" style={{ color: 'var(--subtle)' }}>
            {t(`mascot.toneHint.${prefs.tone}` as MessageKey)}
          </p>
          <Choice<MascotFrequency> label={t('mascot.freq')} value={prefs.frequency} options={MASCOT_FREQUENCIES} onPick={(frequency) => prefs.set({ frequency })} name={(v) => t(`mascot.freq.${v}` as MessageKey)} />
          <button type="button" className="btn-ghost w-full" onClick={() => emitMascot('preview')}>
            {t('mascot.preview')}
          </button>
        </>
      )}
      <p className="px-1 text-pretty text-xs" style={{ color: 'var(--subtle)' }}>
        {t('mascot.privacy')}
      </p>
    </div>
  )
}
