import { useEffect, useState } from 'react'
import { useI18n } from '../i18n/useI18n'

export function OfflineNotice() {
  const { t } = useI18n()
  const [online, setOnline] = useState(() => navigator.onLine)

  useEffect(() => {
    const updateConnection = () => setOnline(navigator.onLine)
    window.addEventListener('online', updateConnection)
    window.addEventListener('offline', updateConnection)
    return () => {
      window.removeEventListener('online', updateConnection)
      window.removeEventListener('offline', updateConnection)
    }
  }, [])

  if (online) return null

  return (
    <div className="site-offline-notice" role="alert" aria-live="assertive">
      <a className="site-offline-notice__link" href="ms-settings:network-status">
        {t('common.noInternet')}
      </a>
    </div>
  )
}
