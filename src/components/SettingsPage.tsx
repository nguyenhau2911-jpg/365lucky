import { useState } from 'react'
import { BellRing, Timer, Dices, Moon, Sun, SunMoon, BookOpen, Globe, Coins } from 'lucide-react'
import type { TxStatus } from '@/hooks/useSavingsTx'
import { useI18n, type Lang } from '@/i18n'
import { BackupSection } from '@/components/BackupSection'
import { MascotSettings } from '@/components/MascotSettings'
import { ProfileSettings } from '@/components/ProfileSettings'
import { ReminderSection } from '@/components/ReminderSection'
import { WalletPanel } from '@/components/WalletPanel'
import { SettingRow } from '@/components/SettingRow'
import { notifyPermission, requestNotifyPermission, type NotifyPermission } from '@/lib/notify'
import { useAmountCurrency, useDailyReminder, useLongToasts, type AmountCurrency, useTour } from '@/lib/prefs'
import { useTheme, type Theme } from '@/lib/theme'

interface Props {
  balance: bigint | undefined
  busy: boolean
  /** Per-user setting: draw again without waiting for the next UTC day. */
  instantDraws: boolean
  onToggleInstant: (enabled: boolean) => void
  tx: TxStatus
}

function SettingsContent({ balance, busy, instantDraws, onToggleInstant, tx }: Props) {
  const { t, lang, setLang } = useI18n()
  const { start: startTour } = useTour()
  const { theme, setTheme } = useTheme()
  const { currency, setCurrency } = useAmountCurrency()
  const { reminder, setReminder } = useDailyReminder()
  const { longer, setLonger } = useLongToasts()
  const [permission, setPermission] = useState<NotifyPermission>(() => notifyPermission())
  const instantBusy = busy && tx.label === t('label.instant')

  const toggleReminder = async (next: boolean) => {
    setReminder(next)
    if (next && notifyPermission() === 'default') setPermission(await requestNotifyPermission())
  }

  const reminderCaption = !reminder
    ? t('settings.reminderOff')
    : permission === 'denied' || permission === 'unsupported'
      ? t('settings.reminderBlocked')
      : t('settings.reminderOn')

  const languages: [Lang, string, undefined][] = [
    ['en', 'English', undefined],
    ['vi', 'Ti\u1ebfng Vi\u1ec7t', undefined],
  ]
  const themes: [Theme, string, typeof Moon][] = [
    ['dark', t('settings.themeDark'), Moon],
    ['light', t('settings.themeLight'), Sun],
  ]
  const currencies: [AmountCurrency, string, undefined][] = [
    ['USDC', 'USDC', undefined],
    ['VND', 'VN\u0110', undefined],
  ]

  return (
    <div className="splurge-grid">
      <div className="splurge-col splurge-left">
        <section className="card order-2 p-5 sm:p-6">
          <ProfileSettings />
        </section>

        <section className="card order-3 space-y-5 p-5 sm:p-6" aria-label={t('settings.theme')}>
          <Segmented icon={Globe} label={t('settings.language')} value={lang} options={languages} onPick={setLang} />
          <Segmented icon={SunMoon} label={t('settings.theme')} value={theme} options={themes} onPick={setTheme} />
          <div>
            <Segmented icon={Coins} label={t('settings.currency')} value={currency} options={currencies} onPick={setCurrency} />
            <p className="mt-2 text-pretty text-xs" style={{ color: 'var(--subtle)' }}>
              {t('settings.currencyNote')}
            </p>
          </div>
        </section>

        <section className="card order-4 space-y-2 p-5 sm:p-6" aria-label={t('settings.switches')}>
          <h2 className="label mb-1">{t('settings.switches')}</h2>

          <SettingRow
            icon={Dices}
            title={t('settings.instant')}
            caption={instantDraws ? t('settings.instantOn') : t('settings.instantOff')}
            checked={instantDraws}
            onChange={onToggleInstant}
            switchLabel={t('settings.instant')}
            busy={instantBusy}
          />
          {instantDraws && (
            <p className="px-1 text-pretty text-xs" style={{ color: 'var(--subtle)' }}>
              {t('settings.instantHelp')}
            </p>
          )}

          <SettingRow
            icon={BellRing}
            title={t('settings.reminder')}
            caption={reminderCaption}
            checked={reminder}
            onChange={(next) => void toggleReminder(next)}
            switchLabel={t('settings.reminder')}
          />
          {reminder && (
            <p className="px-1 text-pretty text-xs" style={{ color: 'var(--subtle)' }}>
              {t('settings.reminderHelp')}
            </p>
          )}

          <SettingRow
            icon={Timer}
            title={t('settings.longerToasts')}
            caption={t('settings.longerToastsHint')}
            checked={longer}
            onChange={setLonger}
            switchLabel={t('settings.longerToasts')}
          />
        </section>

        <section className="card order-5 p-5 sm:p-6">
          <MascotSettings />
        </section>
      </div>

      <div className="splurge-col splurge-right">
        {/* Wallet and contract */}
        <WalletPanel balance={balance} />

        <section className="card order-6 p-5 sm:p-6">
          <BackupSection />
        </section>

        <section className="card order-7 p-5 sm:p-6">
          <ReminderSection />
        </section>

        {/* First-run guide */}
        <section className="card order-8 p-5 sm:p-6">
          <h2 className="label mb-2">{t('settings.tour')}</h2>
          <button type="button" className="btn-ghost w-full" onClick={startTour}>
            <BookOpen className="size-4" /> {t('settings.tourOpen')}
          </button>
        </section>
      </div>
    </div>
  )
}

/** A two-option choice (language, appearance, currency), shown as one segmented control. */
function Segmented<T extends string>({
  icon: Icon,
  label,
  value,
  options,
  onPick,
}: {
  icon: typeof Globe
  label: string
  value: T
  options: [T, string, typeof Moon | undefined][]
  onPick: (next: T) => void
}) {
  return (
    <div>
      <div className="label mb-2 flex items-center gap-2">
        <Icon className="size-3.5" aria-hidden /> {label}
      </div>
      <div className="inner grid grid-cols-2 gap-1 p-1" role="radiogroup" aria-label={label}>
        {options.map(([code, name, OptionIcon]) => (
          <button
            key={code}
            type="button"
            role="radio"
            aria-checked={value === code}
            onClick={() => onPick(code)}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors"
            style={{
              background: value === code ? 'var(--accent)' : 'transparent',
              color: value === code ? 'var(--on-accent)' : 'var(--ink-2)',
            }}
          >
            {OptionIcon && <OptionIcon className="size-4" aria-hidden />} {name}
          </button>
        ))}
      </div>
    </div>
  )
}

export function SettingsPage(props: Props) {
  return <SettingsContent {...props} />
}
