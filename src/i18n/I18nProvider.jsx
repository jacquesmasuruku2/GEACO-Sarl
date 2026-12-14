import { useCallback, useMemo, useState, useEffect } from 'react'
import { messages } from './messages'
import { I18nContext } from './i18nContext'
import { localizedPath, localeFromPath } from './localeRouting'

const STORAGE_KEY = 'geaco-locale'

function resolvePath(obj, path) {
  return path.split('.').reduce((acc, key) => (acc != null ? acc[key] : undefined), obj)
}

function readStoredLocale() {
  if (typeof window === 'undefined') return 'fr'
  const pathLocale = localeFromPath(window.location.pathname)
  if (pathLocale) return pathLocale
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'fr'
  } catch {
    return 'fr'
  }
}

function writeStoredLocale(locale) {
  try {
    window.localStorage.setItem(STORAGE_KEY, locale)
  } catch {
    /* navigation privée / quota : ignorer */
  }
}

export function I18nProvider({ children }) {
  const [locale] = useState(() => readStoredLocale())

  useEffect(() => {
    writeStoredLocale(locale)
    document.documentElement.lang = locale
  }, [locale])

  const setLocale = useCallback((next) => {
    if (next !== 'fr' && next !== 'en') return
    writeStoredLocale(next)
    const { pathname, search, hash } = window.location
    window.location.assign(localizedPath(next, pathname, search, hash))
  }, [])

  const dict = messages[locale] || messages.fr

  const t = useCallback(
    (path) => {
      const value = resolvePath(dict, path)
      if (value === undefined) {
        console.warn(`[i18n] Missing key: ${path} (${locale})`)
        return path
      }
      return value
    },
    [dict, locale],
  )

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}
