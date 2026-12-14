import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useI18n } from '../i18n/useI18n'

const SESSION_KEY = 'geaco-newsletter-popup-shown'

export function NewsletterPopup() {
  const { t } = useI18n()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const close = useCallback(() => {
    setOpen(false)
    try {
      window.sessionStorage.setItem(SESSION_KEY, '1')
    } catch {
      // Closing the prompt still works when storage is disabled.
    }
  }, [])

  useEffect(() => {
    if (
      pathname === '/compte'
      || pathname === '/newsletter'
      || pathname.startsWith('/auth-admin')
    ) return undefined
    try {
      if (window.sessionStorage.getItem(SESSION_KEY)) return undefined
    } catch {
      // The timed prompt remains available when session storage is disabled.
    }

    const timerId = window.setTimeout(() => setOpen(true), 18000)
    return () => window.clearTimeout(timerId)
  }, [pathname])

  useEffect(() => {
    if (!open) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKeyDown(event) {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [close, open])

  if (!open) return null

  return (
    <div className="newsletter-popup" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) close()
    }}>
      <section className="newsletter-popup__dialog" role="dialog" aria-modal="true" aria-labelledby="newsletter-title">
        <button type="button" className="newsletter-popup__close" onClick={close} aria-label={t('newsletter.close')}>
          ×
        </button>
        <p className="section-kicker">GEACO SARL</p>
        <h2 id="newsletter-title">{t('newsletter.title')}</h2>
        <p>{t('newsletter.lead')}</p>
        <Link className="btn btn--primary" to="/newsletter" onClick={close}>
          {t('newsletter.popupLink')}
        </Link>
      </section>
    </div>
  )
}
