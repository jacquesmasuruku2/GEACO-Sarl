import { useCallback, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useI18n } from '../i18n/useI18n'
import { supabase } from '../lib/supabase'

const SESSION_KEY = 'geaco-newsletter-popup-shown'

export function NewsletterPopup() {
  const { t, locale } = useI18n()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')
  const [error, setError] = useState('')

  const close = useCallback(() => {
    setOpen(false)
    try {
      window.sessionStorage.setItem(SESSION_KEY, '1')
    } catch {
      // Closing the prompt still works when storage is disabled.
    }
  }, [])

  useEffect(() => {
    if (pathname === '/compte' || pathname.startsWith('/auth-admin')) return undefined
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

  async function submit(event) {
    event.preventDefault()
    setError('')
    setResult('')
    if (!supabase || !consent) {
      setError(t('newsletter.error'))
      return
    }

    setBusy(true)
    try {
      const { error: invokeError } = await supabase.functions.invoke('newsletter-subscription', {
        body: { email: email.trim(), locale, consent },
      })
      if (invokeError) throw invokeError
      setResult(t('newsletter.success'))
      setEmail('')
      setConsent(false)
    } catch {
      setError(t('newsletter.error'))
    } finally {
      setBusy(false)
    }
  }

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
        <form onSubmit={submit}>
          <label htmlFor="newsletter-email">{t('newsletter.email')}</label>
          <input
            id="newsletter-email"
            type="email"
            autoComplete="email"
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <label className="newsletter-popup__consent">
            <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required />
            <span>{t('newsletter.consent')}</span>
          </label>
          {error ? <p className="admin-error" role="alert">{error}</p> : null}
          {result ? <p className="admin-success" role="status">{result}</p> : null}
          <button type="submit" className="btn btn--primary" disabled={busy || !consent}>
            {busy ? t('forms.formSending') : t('newsletter.subscribe')}
          </button>
        </form>
      </section>
    </div>
  )
}
