import { useI18n } from '../i18n/useI18n'

export function LanguageToggle({ className = 'lang-switch' }) {
  const { locale, setLocale, t } = useI18n()
  const activeLocale = locale === 'en' ? 'en' : 'fr'
  const nextLocale = activeLocale === 'fr' ? 'en' : 'fr'
  const switchLabel = t(activeLocale === 'fr' ? 'header.switchToEnglish' : 'header.switchToFrench')
  const currentLanguageLabel = t('header.currentLanguage')

  return (
    <div className={className}>
      <button
        type="button"
        aria-label={`${currentLanguageLabel}: ${activeLocale.toUpperCase()}. ${switchLabel}`}
        title={switchLabel}
        data-locale={activeLocale}
        onClick={() => setLocale(nextLocale)}
      >
        {activeLocale.toUpperCase()}
      </button>
    </div>
  )
}
