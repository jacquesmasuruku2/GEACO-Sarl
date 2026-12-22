import { useEffect, useState } from 'react'
import { Link, useSearchParams } from '../lib/routerCompat.jsx'
import { useI18n } from '../i18n/useI18n'
import { useAuthSession } from '../hooks/useAuthSession'
import { supabase } from '../lib/supabase'
import { publicDataErrorMessage } from '../lib/publicDataMessage'

const MAX_PDF_SIZE = 10 * 1024 * 1024

function trim(value) {
  return String(value ?? '').trim()
}

/**
 * Three-step authenticated job application with private PDF attachments.
 * @param {{ offer: { id: string, slug: string, title: string } }} props
 */
export function JobApplicationForm({ offer }) {
  const { t, locale } = useI18n()
  const { user, loading: sessionLoading } = useAuthSession()
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedPage = Number(searchParams.get('page'))
  const step = Number.isInteger(requestedPage) && requestedPage >= 1 && requestedPage <= 3 ? requestedPage : 1
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [fullName, setFullName] = useState('')
  const [city, setCity] = useState('')
  const [address, setAddress] = useState('')
  const [birthDate, setBirthDate] = useState('')
  const [cv, setCv] = useState(null)
  const [letter, setLetter] = useState(null)
  const [consent, setConsent] = useState(false)
  const [newsletterConsent, setNewsletterConsent] = useState(false)
  const [newsletterStatus, setNewsletterStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (searchParams.get('page') === String(step)) return
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('page', String(step))
    setSearchParams(nextParams, { replace: true })
  }, [searchParams, setSearchParams, step])

  useEffect(() => {
    if (!user) return
    setEmail(user.email || '')
    setFullName(user.user_metadata?.full_name || '')
    setPhone(user.user_metadata?.phone || '')
    setCity(user.user_metadata?.city || '')
    setAddress(user.user_metadata?.address || '')
    setBirthDate(user.user_metadata?.birth_date || '')
  }, [user])

  async function choosePdf(file, setFile, input) {
    setError('')
    if (!file) {
      setFile(null)
      return
    }
    let hasPdfSignature = false
    if (
      file.size <= MAX_PDF_SIZE
      && (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'))
    ) {
      try {
        hasPdfSignature = (await file.slice(0, 1024).text()).includes('%PDF-')
      } catch {
        hasPdfSignature = false
      }
    }
    if (!hasPdfSignature) {
      setFile(null)
      if (input) input.value = ''
      setError(t('jobApplication.pdfOnly'))
      return
    }
    setFile(file)
  }

  function nextStep() {
    setError('')
    if (step === 1 && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trim(email)) || trim(phone).length < 5)) {
      setError(t('contact.formValidationError'))
      return
    }
    if (step === 2 && (!trim(fullName) || !trim(city) || !trim(address))) {
      setError(t('jobApplication.submitError'))
      return
    }
    goToStep(Math.min(step + 1, 3))
  }

  function goToStep(page) {
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('page', String(page))
    setSearchParams(nextParams)
  }

  async function removeUploadedFiles(paths) {
    if (!supabase || !paths.length) return
    try {
      const { error: cleanupError } = await supabase.storage.from('job-applications').remove(paths)
      if (cleanupError) console.error('Could not remove unlinked application documents.', cleanupError)
    } catch (cleanupError) {
      console.error('Could not remove unlinked application documents.', cleanupError)
    }
  }

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    if (!user || !supabase) {
      setError(t('jobApplication.submitError'))
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trim(email)) || trim(phone).length < 5) {
      setError(t('contact.formValidationError'))
      goToStep(1)
      return
    }
    if (!trim(fullName) || !trim(city) || !trim(address)) {
      setError(t('jobApplication.submitError'))
      goToStep(2)
      return
    }
    if (!cv || !letter || !consent) {
      setError(t('jobApplication.submitError'))
      goToStep(3)
      return
    }

    setBusy(true)
    const applicationId = crypto.randomUUID()
    const cvPath = `${user.id}/${applicationId}/cv.pdf`
    const letterPath = `${user.id}/${applicationId}/letter.pdf`
    let uploadedPaths = []

    try {
      const { error: cvError } = await supabase.storage
        .from('job-applications')
        .upload(cvPath, cv, { contentType: 'application/pdf', upsert: false })
      if (cvError) throw cvError
      uploadedPaths = [cvPath]

      const { error: letterError } = await supabase.storage
        .from('job-applications')
        .upload(letterPath, letter, { contentType: 'application/pdf', upsert: false })
      if (letterError) throw letterError
      uploadedPaths = [cvPath, letterPath]

      const { error: insertError } = await supabase.from('site_job_applications').insert({
        id: applicationId,
        offer_id: offer.id,
        offer_title: offer.title,
        offer_slug: offer.slug,
        user_id: user.id,
        email: trim(email),
        phone: trim(phone),
        full_name: trim(fullName),
        city: trim(city),
        address: trim(address),
        birth_date: birthDate || null,
        cv_path: cvPath,
        letter_path: letterPath,
      })
      if (insertError) {
        await removeUploadedFiles(uploadedPaths)
        if (insertError.code === '23505') {
          setError(t('jobApplication.alreadyApplied'))
        } else {
          setError(publicDataErrorMessage(insertError, t, 'jobApplication.submitError'))
        }
        return
      }

      let nextNewsletterStatus = ''
      if (newsletterConsent) {
        try {
          const { error: subscriptionError } = await supabase.functions.invoke('newsletter-subscription', {
            body: { email: trim(email), locale, consent: true },
          })
          if (subscriptionError) throw subscriptionError
          nextNewsletterStatus = 'success'
        } catch (subscriptionError) {
          console.error('Job applicant newsletter opt-in failed.', subscriptionError)
          nextNewsletterStatus = 'error'
        }
      }

      setNewsletterStatus(nextNewsletterStatus)
      setSubmitted(true)
      setConsent(false)
      setNewsletterConsent(false)
    } catch (submitError) {
      await removeUploadedFiles(uploadedPaths)
      setError(publicDataErrorMessage(submitError, t, 'jobApplication.submitError'))
    } finally {
      setBusy(false)
    }
  }

  if (sessionLoading) {
    return <p className="form-note">{t('account.title')}…</p>
  }

  if (!user) {
    const returnPath = `/offres/emploi/${encodeURIComponent(offer.slug)}`
    return (
      <div className="job-application">
        <h2>{t('jobApplication.title')}</h2>
        <p>{t('jobApplication.signInRequired')}</p>
        <Link className="btn btn--primary" to={`/compte?next=${encodeURIComponent(returnPath)}`}>
          {t('account.signIn')} / {t('account.signUp')}
        </Link>
      </div>
    )
  }

  if (submitted) {
    return (
      <div className="job-application" role="status">
        <h2>{t('jobApplication.success')}</h2>
        {newsletterStatus === 'success' ? <p>{t('newsletter.optInSuccess')}</p> : null}
        {newsletterStatus === 'error' ? <p className="admin-error" role="alert">{t('newsletter.optInError')}</p> : null}
        <Link className="btn btn--outline" to="/compte?tab=applications">
          {t('account.applications')}
        </Link>
      </div>
    )
  }

  const stepTitles = [
    t('jobApplication.contact'),
    t('jobApplication.identity'),
    t('jobApplication.documents'),
  ]

  return (
    <form className="job-application" onSubmit={onSubmit} noValidate>
      <h2>{t('jobApplication.title')}</h2>
      <p className="job-application__lead">{t('jobApplication.lead')}</p>
      <ol className="job-application__steps" aria-label={`${t('jobApplication.step')} ${step} / 3`}>
        {stepTitles.map((title, index) => (
          <li className={index + 1 === step ? 'is-active' : index + 1 < step ? 'is-complete' : ''} key={title}>
            <span>{index + 1}</span>
            <strong>{title}</strong>
          </li>
        ))}
      </ol>

      {step === 1 ? (
        <div className="job-application__fields">
          <label>
            {t('jobApplication.email')}
            <input type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label>
            {t('jobApplication.phone')}
            <input type="tel" autoComplete="tel" maxLength={60} required value={phone} onChange={(event) => setPhone(event.target.value)} />
          </label>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="job-application__fields">
          <label>
            {t('jobApplication.fullName')}
            <input autoComplete="name" maxLength={200} required value={fullName} onChange={(event) => setFullName(event.target.value)} />
          </label>
          <label>
            {t('jobApplication.city')}
            <input autoComplete="address-level2" maxLength={160} required value={city} onChange={(event) => setCity(event.target.value)} />
          </label>
          <label>
            {t('jobApplication.address')}
            <input autoComplete="street-address" maxLength={400} required value={address} onChange={(event) => setAddress(event.target.value)} />
          </label>
          <label>
            {t('jobApplication.birthDate')}
            <input type="date" autoComplete="bday" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} />
          </label>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="job-application__fields">
          <label>
            {t('jobApplication.cv')}
            <input type="file" accept="application/pdf,.pdf" required onChange={(event) => void choosePdf(event.target.files?.[0] || null, setCv, event.currentTarget)} />
            {cv ? <span className="job-application__filename">{cv.name}</span> : null}
          </label>
          <label>
            {t('jobApplication.letter')}
            <input type="file" accept="application/pdf,.pdf" required onChange={(event) => void choosePdf(event.target.files?.[0] || null, setLetter, event.currentTarget)} />
            {letter ? <span className="job-application__filename">{letter.name}</span> : null}
          </label>
          <label className="job-application__consent">
            <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required />
            <span>{t('jobApplication.consent')}</span>
          </label>
          <label className="form-consent__check">
            <input
              type="checkbox"
              checked={newsletterConsent}
              onChange={(event) => setNewsletterConsent(event.target.checked)}
            />
            <span>{t('newsletter.applicationOptIn')}</span>
          </label>
        </div>
      ) : null}

      {error ? <p className="admin-error" role="alert">{error}</p> : null}
      <div className="job-application__actions">
        {step > 1 ? (
          <button type="button" className="btn btn--outline" onClick={() => { setError(''); goToStep(step - 1) }}>
            {t('jobApplication.previous')}
          </button>
        ) : null}
        {step < 3 ? (
          <button type="button" className="btn btn--primary" onClick={nextStep}>
            {t('jobApplication.next')}
          </button>
        ) : (
          <button type="submit" className="btn btn--primary" disabled={busy || !cv || !letter || !consent}>
            {busy ? t('forms.formSending') : t('jobApplication.submit')}
          </button>
        )}
      </div>
    </form>
  )
}
