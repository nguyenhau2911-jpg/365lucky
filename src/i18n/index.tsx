import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { en, type MessageKey } from './en'
import { vi } from './vi'

export type Lang = 'en' | 'vi'

const STORAGE_KEY = 'lucky365-lang'
const dictionaries: Record<Lang, Record<MessageKey, string>> = { en, vi }

export type TFunction = (key: MessageKey, vars?: Record<string, string | number>) => string

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'en' || saved === 'vi') return saved
  } catch {
    /* storage unavailable */
  }
  return navigator.language.toLowerCase().startsWith('vi') ? 'vi' : 'en'
}

interface I18nValue {
  lang: Lang
  setLang: (lang: Lang) => void
  t: TFunction
  /** Locale used for dates and VND grouping. */
  locale: string
}

const I18nContext = createContext<I18nValue | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)

  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      /* storage unavailable */
    }
    document.documentElement.lang = next
  }, [])

  // The page language for screen readers and the browser follows the chosen language from the first render, not only after a change.
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const t = useCallback<TFunction>(
    (key, vars) => {
      const template = dictionaries[lang][key] ?? en[key]
      if (!vars) return template
      return template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`))
    },
    [lang],
  )

  const value = useMemo<I18nValue>(
    () => ({ lang, setLang, t, locale: lang === 'vi' ? 'vi-VN' : 'en-US' }),
    [lang, setLang, t],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider')
  return ctx
}
