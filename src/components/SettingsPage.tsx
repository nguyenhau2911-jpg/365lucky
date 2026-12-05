import { useState } from 'react'
import { BellRing, Timer, Dices, Moon, Sun, BookOpen } from 'lucide-react'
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

  return (
    <div className="space-y-5">
      <ProfileSettings />

      {/* Language */}
      <div>
        <div className="label mb-2">{t('settings.language')}</div>
        <div className="inner grid grid-cols-2 gap-1 p-1" role="radiogroup" aria-label={t('settings.language')}>
          {([
            ['en', 'English'],
            ['vi', 'Ti\u1ebfng Vi\u1ec7t'],
          ] as [Lang, string][]).map(([code, name]) => (
            <button
              key={code}
              role="radio"
              aria-checked={lang === code}
              onClick={() => setLang(code)}
              className="min-h-[44px] rounded-xl text-sm font-semibold transition-colors"
              style={{
                background: lang === code ? 'var(--accent)' : 'transparent',
                color: lang === code ? 'var(--on-accent)' : 'var(--ink-2)',
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      {/* Appearance */}
      <div>
        <div className="label mb-2">{t('settings.theme')}</div>
        <div className="inner grid grid-cols-2 gap-1 p-1" role="radiogroup" aria-label={t('settings.theme')}>
          {([
            ['dark', t('settings.themeDark'), Moon],
            ['light', t('settings.themeLight'), Sun],
          ] as [Theme, string, typeof Moon][]).map(([mode, name, Icon]) => (
            <button
              key={mode}
              role="radio"
              aria-checked={theme === mode}
              onClick={() => setTheme(mode)}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors"
              style={{
                background: theme === mode ? 'var(--accent)' : 'transparent',
                color: theme === mode ? 'var(--on-accent)' : 'var(--ink-2)',
              }}
            >
              <Icon className="size-4" /> {name}
            </button>
          ))}
        </div>
      </div>

      {/* Deposit currency */}
      <div>
        <div className="label mb-2">{t('settings.currency')}</div>
        <div className="inner grid grid-cols-2 gap-1 p-1" role="radiogroup" aria-label={t('settings.currency')}>
          {(['USDC', 'VND'] as AmountCurrency[]).map((code) => (
            <button
              key={code}
              role="radio"
              aria-checked={currency === code}
              onClick={() => setCurrency(code)}
              className="min-h-[44px] rounded-xl text-sm font-semibold transition-colors"
              style={{
                background: currency === code ? 'var(--accent)' : 'transparent',
                color: currency === code ? 'var(--on-accent)' : 'var(--ink-2)',
              }}
            >
              {code === 'VND' ? 'VNĐ' : 'USDC'}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs" style={{ color: 'var(--subtle)' }}>
          {t('settings.currencyNote')}
        </p>
      </div>

      {/* Switches */}
      <div className="space-y-2">
        <div className="label">{t('settings.switches')}</div>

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

      </div>

      <MascotSettings />

      <BackupSection />

      <ReminderSection />

      {/* Wallet and contract */}
      <WalletPanel balance={balance} />

      {/* First-run guide */}
      <div>
        <div className="label mb-2">{t('settings.tour')}</div>
        <button
          type="button"
          className="btn-ghost w-full"
          onClick={startTour}
        >
          <BookOpen className="size-4" /> {t('settings.tourOpen')}
        </button>
      </div>
    </div>
  )
}

export function SettingsPage(props: Props) {
  return <SettingsContent {...props} />
}
