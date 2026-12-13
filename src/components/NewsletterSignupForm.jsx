import { useState } from 'react'
import { useI18n } from '../i18n/useI18n'
import { supabase } from '../lib/supabase'

export function NewsletterSignupForm({ idPrefix = 'newsletter-signup' }) {
  const { t, locale } = useI18n()
  const [email, setEmail] = useState('')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')
  const [error, setError] = useState('')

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
    } catch (submitError) {
      const response = submitError?.context
      if (response && typeof response.clone === 'function') {
        try {
          const payload = await response.clone().json()
          const messageKey = {
            'Newsletter email settings are missing.': 'newsletter.configError',
            'Subscription is temporarily unavailable.': 'newsletter.storageError',
            'Confirmation email could not be sent. Please try again later.': 'newsletter.deliveryError',
          }[payload?.error]
          setError(messageKey ? t(messageKey) : t('newsletter.error'))
        } catch {
          setError(t('newsletter.error'))
        }
      } else {
        setError(t('newsletter.error'))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="newsletter-signup-form" onSubmit={submit}>
      <label htmlFor={`${idPrefix}-email`}>{t('newsletter.email')}</label>
      <input
        id={`${idPrefix}-email`}
        type="email"
        autoComplete="email"
        maxLength={254}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        required
      />
      <label className="newsletter-signup-form__consent">
        <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required />
        <span>{t('newsletter.consent')}</span>
      </label>
      {error ? <p className="admin-error" role="alert">{error}</p> : null}
      {result ? <p className="admin-success" role="status">{result}</p> : null}
      <button type="submit" className="btn btn--primary" disabled={busy || !consent}>
        {busy ? t('forms.formSending') : t('newsletter.subscribe')}
      </button>
    </form>
  )
}
