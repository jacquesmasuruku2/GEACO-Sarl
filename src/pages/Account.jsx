import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from '../lib/routerCompat.jsx'
import { ContentSkeleton } from '../components/ContentSkeleton'
import { MemberSupportChat } from '../components/MemberSupportChat'
import { NewsletterSignupForm } from '../components/NewsletterSignupForm'
import { PageHero } from '../components/PageHero'
import { Seo } from '../components/Seo'
import { useAuthSession } from '../hooks/useAuthSession'
import { useI18n } from '../i18n/useI18n'
import { supabase } from '../lib/supabase'
import { useSiteJobOffers } from '../hooks/useSiteJobOffers'
import { formatJobOfferDate, jobOfferPath } from '../lib/jobOfferDisplay'

const ACCOUNT_TABS = ['profile', 'applications', 'trainings', 'comments', 'chat']
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const REMEMBERED_EMAIL_KEY = 'geaco-account-remembered-email'

function readRememberedEmail() {
  try {
    return window.localStorage.getItem(REMEMBERED_EMAIL_KEY) ?? ''
  } catch {
    return ''
  }
}

function safeNextPath(value) {
  const path = String(value ?? '')
  return path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/compte') ? path : '/compte'
}

function getStatusLabel(status, t) {
  if (status === 'approved') return t('account.statusApproved')
  if (status === 'rejected') return t('account.statusRejected')
  return t('account.statusPending')
}

function applicationDate(value, locale) {
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'fr-FR', {
    dateStyle: 'medium',
  }).format(new Date(value))
}

export function Account() {
  const { t, locale } = useI18n()
  const { user, loading: sessionLoading } = useAuthSession()
  const { rows: jobOffers, loading: jobOffersLoading, error: jobOffersError } = useSiteJobOffers(locale)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [mode, setMode] = useState(() => params.get('mode') === 'recovery' ? 'recovery' : 'login')
  const [tab, setTab] = useState(ACCOUNT_TABS.includes(params.get('tab')) ? params.get('tab') : 'profile')
  const [email, setEmail] = useState(readRememberedEmail)
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [authName, setAuthName] = useState('')
  const [authError, setAuthError] = useState('')
  const [authNotice, setAuthNotice] = useState('')
  const [rememberMe, setRememberMe] = useState(() => Boolean(readRememberedEmail()))
  const [busy, setBusy] = useState(false)
  const [profile, setProfile] = useState({ fullName: '', phone: '', city: '', address: '', birthDate: '' })
  const [profileError, setProfileError] = useState('')
  const [profileNotice, setProfileNotice] = useState('')
  const [accountData, setAccountData] = useState({ jobs: [], trainings: [], comments: [] })
  const [signedDocuments, setSignedDocuments] = useState({})
  const [dataLoading, setDataLoading] = useState(false)
  const [dataError, setDataError] = useState('')
  const [commentDrafts, setCommentDrafts] = useState({})
  const [commentError, setCommentError] = useState('')
  const [commentNotice, setCommentNotice] = useState('')

  useEffect(() => {
    const queryTab = params.get('tab')
    if (ACCOUNT_TABS.includes(queryTab)) setTab(queryTab)
  }, [params])

  useEffect(() => {
    if (!user) return
    setEmail(user.email || '')
    setProfile({
      fullName: user.user_metadata?.full_name || '',
      phone: user.user_metadata?.phone || '',
      city: user.user_metadata?.city || '',
      address: user.user_metadata?.address || '',
      birthDate: user.user_metadata?.birth_date || '',
    })
  }, [user])

  const loadAccountData = useCallback(async () => {
    if (!supabase || !user?.id) return
    setDataLoading(true)
    setDataError('')
    try {
      const [jobResult, trainingResult, commentResult] = await Promise.all([
        supabase
          .from('site_job_applications')
          .select('id,offer_title,offer_slug,status,created_at,cv_path,letter_path')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('site_formation_registrations')
          .select('id,formation_title,status,review_note,created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('site_blog_post_comments')
          .select('id,post_id,comment,created_at,post:site_blog_posts(title,slug)')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
      ])
      if (jobResult.error || trainingResult.error || commentResult.error) throw new Error('Account data unavailable.')

      const signedEntries = await Promise.all((jobResult.data ?? []).map(async (application) => {
        const { data, error } = await supabase.storage
          .from('job-applications')
          .createSignedUrls([application.cv_path, application.letter_path], 3600)
        if (error || !data) return [application.id, null]
        return [
          application.id,
          data.map((item) => item.signedUrl).filter(Boolean),
        ]
      }))
      setAccountData({
        jobs: jobResult.data ?? [],
        trainings: trainingResult.data ?? [],
        comments: commentResult.data ?? [],
      })
      setSignedDocuments(Object.fromEntries(signedEntries))
    } catch {
      setDataError(t('common.contentUnavailable'))
    } finally {
      setDataLoading(false)
    }
  }, [t, user?.id])

  useEffect(() => {
    loadAccountData()
  }, [loadAccountData])

  const tabs = useMemo(() => ACCOUNT_TABS.map((key) => ({ key, label: t(`account.${key}`) })), [t])
  const recentJobOffers = jobOffers.slice(0, 3)
  const isGuestAuth = !user && mode !== 'recovery'
  const guestAuthTitle = mode === 'signup'
    ? t('account.createCandidateProfile')
    : mode === 'forgot'
      ? t('account.forgotPassword')
      : t('account.signIn')
  const guestAuthLead = mode === 'signup'
    ? t('account.signupLead')
    : mode === 'forgot'
      ? t('account.forgotPasswordLead')
      : t('account.signinLead')

  function saveRememberedEmail() {
    try {
      if (rememberMe) window.localStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim())
      else window.localStorage.removeItem(REMEMBERED_EMAIL_KEY)
      return true
    } catch {
      return false
    }
  }

  async function submitAuth(event) {
    event.preventDefault()
    setAuthError('')
    setAuthNotice('')
    if (!supabase || !EMAIL_PATTERN.test(email.trim())) {
      setAuthError(t('account.authError'))
      return
    }

    if (mode === 'forgot') {
      setBusy(true)
      try {
        const redirectTo = new URL(`/${locale}/compte?mode=recovery`, window.location.origin).toString()
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo })
        if (error) throw error
        setAuthNotice(t('account.resetEmailSent'))
      } catch {
        setAuthError(t('account.resetEmailError'))
      } finally {
        setBusy(false)
      }
      return
    }

    if (password.length < 8) {
      setAuthError(t('account.authError'))
      return
    }
    if (mode === 'signup' && !authName.trim()) {
      setAuthError(t('account.authError'))
      return
    }

    setBusy(true)
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: authName.trim() } },
        })
        if (error) throw error
        if (!data.session) {
          setAuthError(t('account.signupConfirmationRequired'))
          return
        }
        if (!saveRememberedEmail()) setAuthNotice(t('account.rememberEmailUnavailable'))
        navigate(safeNextPath(params.get('next')), { replace: true })
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (error) throw error
        if (!saveRememberedEmail()) setAuthNotice(t('account.rememberEmailUnavailable'))
        navigate(safeNextPath(params.get('next')), { replace: true })
      }
    } catch (error) {
      const code = String(error?.code ?? '').toLowerCase()
      if (mode === 'signup' && code === 'user_already_exists') {
        setMode('login')
        setAuthError(t('account.accountExists'))
      } else if (code === 'email_not_confirmed') {
        setAuthError(t('account.emailNotConfirmed'))
      } else if (code === 'weak_password') {
        setAuthError(t('account.weakPassword'))
      } else if (error?.status === 429) {
        setAuthError(t('account.authRateLimited'))
      } else {
        setAuthError(t('account.authError'))
      }
    } finally {
      setBusy(false)
    }
  }

  async function submitPasswordRecovery(event) {
    event.preventDefault()
    setAuthError('')
    setAuthNotice('')
    if (!supabase || !user) {
      setAuthError(t('account.recoveryLinkInvalid'))
      return
    }
    if (newPassword.length < 8 || newPassword !== confirmPassword) {
      setAuthError(t(newPassword.length < 8 ? 'account.weakPassword' : 'account.passwordsDoNotMatch'))
      return
    }

    setBusy(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) throw error
      setAuthNotice(t('account.passwordUpdated'))
      setNewPassword('')
      setConfirmPassword('')
      setMode('login')
      navigate('/compte', { replace: true })
    } catch {
      setAuthError(t('account.passwordUpdateError'))
    } finally {
      setBusy(false)
    }
  }

  async function saveProfile(event) {
    event.preventDefault()
    if (!supabase || !user) return
    setProfileError('')
    setProfileNotice('')
    if (profile.fullName.trim().length < 2 || profile.city.trim().length < 2 || profile.address.trim().length < 2) {
      setProfileError(t('account.authError'))
      return
    }
    setBusy(true)
    try {
      const { error } = await supabase.auth.updateUser({
        data: {
          full_name: profile.fullName.trim(),
          phone: profile.phone.trim(),
          city: profile.city.trim(),
          address: profile.address.trim(),
          birth_date: profile.birthDate || null,
        },
      })
      if (error) throw error
      setProfileNotice(t('account.profileSaved'))
    } catch {
      setProfileError(t('common.contentUnavailable'))
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    if (!supabase) return
    setBusy(true)
    try {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
      navigate('/compte', { replace: true })
    } catch {
      setAuthError(t('common.contentUnavailable'))
    } finally {
      setBusy(false)
    }
  }

  async function updateComment(commentId) {
    if (!supabase) return
    const comment = String(commentDrafts[commentId] ?? '').trim()
    if (comment.length < 2 || comment.length > 3000) {
      setCommentError(t('common.contentUnavailable'))
      return
    }
    setCommentError('')
    setCommentNotice('')
    try {
      const { error } = await supabase
        .from('site_blog_post_comments')
        .update({ comment })
        .eq('id', commentId)
      if (error) throw error
    } catch {
      setCommentError(t('common.contentUnavailable'))
      return
    }
    setCommentNotice(t('account.commentSaved'))
    setCommentDrafts((current) => {
      const next = { ...current }
      delete next[commentId]
      return next
    })
    loadAccountData()
  }

  async function deleteComment(commentId) {
    if (!supabase || !window.confirm(t('account.deleteComment') + '?')) return
    setCommentError('')
    setCommentNotice('')
    try {
      const { error } = await supabase.from('site_blog_post_comments').delete().eq('id', commentId)
      if (error) throw error
    } catch {
      setCommentError(t('common.contentUnavailable'))
      return
    }
    setCommentNotice(t('account.commentDeleted'))
    loadAccountData()
  }

  async function openDocuments(applicationId) {
    const urls = signedDocuments[applicationId]
    if (!urls?.length) {
      setDataError(t('account.documentsUnavailable'))
      return
    }
    urls.forEach((url) => window.open(url, '_blank', 'noopener,noreferrer'))
  }

  return (
    <>
      <Seo title={`${t('account.portalTitle')} — GEACO SARL`} description={t('account.portalLead')} path="/compte" />
      {!isGuestAuth ? (
        <PageHero
          breadcrumbItems={[{ href: '/', label: t('nav.home') }, { label: t('account.title') }]}
          title={t('account.portalTitle')}
          lead={t('account.portalLead')}
          heroImage="/media/geaco/equipe.jpg"
        />
      ) : null}
      <section className={`section account-page${isGuestAuth ? ' account-page--guest' : ''}`}>
        <div className="container account-portal">
          {user ? (
            <div className="account-portal__intro">
              <div>
                <p className="section-kicker">{t('account.portalEyebrow')}</p>
                <h2>{t('account.portalWelcomeBack')}</h2>
                <p>{t('account.portalDescription')}</p>
              </div>
              <Link to="/offres/emploi" className="btn btn--primary">
                {t('account.exploreJobs')}
              </Link>
            </div>
          ) : null}

          {sessionLoading ? <ContentSkeleton label={t('account.title')} count={1} variant="article" /> : null}

          {!sessionLoading && mode === 'recovery' ? (
            user ? (
              <form className="account-card account-card--auth account-card--recovery" onSubmit={submitPasswordRecovery}>
                <div>
                  <p className="section-kicker">{t('account.candidateAccess')}</p>
                  <h2>{t('account.chooseNewPassword')}</h2>
                  <p>{t('account.recoveryLead')}</p>
                </div>
                <label>
                  {t('account.newPassword')}
                  <input
                    type="password"
                    name="new-password"
                    autoComplete="new-password"
                    minLength={8}
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    required
                  />
                </label>
                <label>
                  {t('account.confirmPassword')}
                  <input
                    type="password"
                    name="confirm-password"
                    autoComplete="new-password"
                    minLength={8}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                  />
                </label>
                {authError ? <p className="admin-error" role="alert">{authError}</p> : null}
                <button type="submit" className="btn btn--primary" disabled={busy}>
                  {busy ? t('forms.formSending') : t('account.updatePassword')}
                </button>
              </form>
            ) : (
              <div className="account-card account-card--auth account-portal__recovery-invalid">
                <h2>{t('account.recoveryLinkInvalid')}</h2>
                <button
                  type="button"
                  className="btn btn--outline"
                  onClick={() => {
                    setMode('forgot')
                    setAuthError('')
                    setAuthNotice('')
                  }}
                >
                  {t('account.requestNewResetLink')}
                </button>
              </div>
            )
          ) : null}

          {!sessionLoading && mode !== 'recovery' && !user ? (
            <div className="account-auth-layout">
              <div className="account-auth-layout__form">
                <Link to="/" className="account-auth-layout__brand" aria-label={t('brand.long')}>
                  <img src="/geaco-logo-transparent.png" alt="" />
                  <span>GEACO SARL</span>
                </Link>
                <div className="account-auth-layout__heading">
                  <p className="section-kicker">{t('account.candidateAccess')}</p>
                  <h1>{guestAuthTitle}</h1>
                  <p>{guestAuthLead}</p>
                </div>
                <form className="account-card account-card--auth" onSubmit={submitAuth}>
                  {mode === 'login' || mode === 'signup' ? (
                    <div className="account-card__switch" role="group" aria-label={t('account.title')}>
                      <button type="button" className={mode === 'login' ? 'is-active' : ''} onClick={() => { setMode('login'); setAuthError(''); setAuthNotice('') }}>
                        {t('account.signIn')}
                      </button>
                      <button type="button" className={mode === 'signup' ? 'is-active' : ''} onClick={() => { setMode('signup'); setAuthError(''); setAuthNotice('') }}>
                        {t('account.signUp')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="account-portal__text-button"
                      onClick={() => {
                        setMode('login')
                        setAuthError('')
                        setAuthNotice('')
                      }}
                    >
                      {t('account.backToSignIn')}
                    </button>
                  )}
                  {mode === 'signup' ? (
                    <label>
                      {t('account.fullName')}
                      <input type="text" name="name" autoComplete="name" maxLength={200} value={authName} onChange={(event) => setAuthName(event.target.value)} required />
                    </label>
                  ) : null}
                  <label>
                    {t('account.email')}
                    <input type="email" name="email" autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} required />
                  </label>
                  {mode === 'login' || mode === 'signup' ? (
                    <>
                      <label>
                        {t('account.password')}
                        <input type="password" name="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required />
                      </label>
                      {mode === 'login' ? (
                        <>
                          <div className="account-portal__auth-options">
                            <label className="account-portal__remember">
                              <input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} />
                              <span>
                                {t('account.rememberMe')}
                                <small>{t('account.rememberMeNote')}</small>
                              </span>
                            </label>
                            <button
                              type="button"
                              className="account-portal__text-button"
                              onClick={() => {
                                setMode('forgot')
                                setAuthError('')
                                setAuthNotice('')
                              }}
                            >
                              {t('account.forgotPassword')}
                            </button>
                          </div>
                          <p className="account-portal__auth-note">{t('account.passwordManagerNote')}</p>
                        </>
                      ) : null}
                    </>
                  ) : null}
                  {authError ? <p className="admin-error" role="alert">{authError}</p> : null}
                  {authNotice ? <p className="account-portal__notice" role="status">{authNotice}</p> : null}
                  <button type="submit" className="btn btn--primary" disabled={busy}>
                    {busy
                      ? t('forms.formSending')
                      : mode === 'forgot'
                        ? t('account.sendResetLink')
                        : t(mode === 'signup' ? 'account.signUp' : 'account.signIn')}
                  </button>
                  <p className="account-portal__auth-note">{t('account.privacyNote')}</p>
                </form>
              </div>
              <aside className="account-auth-layout__visual">
                <div className="account-auth-layout__visual-content">
                  <p className="account-auth-layout__visual-eyebrow">{t('account.portalEyebrow')}</p>
                  <h2>{t('account.portalWelcome')}</h2>
                  <p className="account-auth-layout__visual-lead">{t('account.portalDescription')}</p>
                  <div className="account-auth-layout__steps">
                    {[
                      ['01', t('account.portalStepBrowse'), t('account.portalStepBrowseText')],
                      ['02', t('account.portalStepApply'), t('account.portalStepApplyText')],
                      ['03', t('account.portalStepTrack'), t('account.portalStepTrackText')],
                    ].map(([number, title, description]) => (
                      <article key={number}>
                        <span aria-hidden="true">{number}</span>
                        <div>
                          <h3>{title}</h3>
                          <p>{description}</p>
                        </div>
                      </article>
                    ))}
                  </div>
                  <Link to="/offres/emploi" className="account-auth-layout__offers-link">
                    {t('account.exploreJobs')} <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </aside>
            </div>
          ) : null}

          {!sessionLoading && user && mode !== 'recovery' ? (
            <div className="account-dashboard">
              <header className="account-dashboard__head">
                <div>
                  <p className="section-kicker">{t('account.candidateSpace')}</p>
                  <h2>{t('account.portalHello')}</h2>
                  <p>{user.email}</p>
                </div>
                <div className="account-dashboard__actions">
                  <Link to="/offres/emploi" className="btn btn--primary">{t('account.exploreJobs')}</Link>
                  <button type="button" className="btn btn--outline" onClick={signOut} disabled={busy}>
                    {t('account.signOut')}
                  </button>
                </div>
              </header>
              {authNotice ? <p className="account-portal__notice" role="status">{authNotice}</p> : null}
              <div className="account-dashboard__stats" aria-label={t('account.candidateSummary')}>
                <article><strong>{accountData.jobs.length}</strong><span>{t('account.applications')}</span></article>
                <article><strong>{accountData.trainings.length}</strong><span>{t('account.trainings')}</span></article>
                <article><strong>{accountData.comments.length}</strong><span>{t('account.comments')}</span></article>
              </div>
              <nav className="account-tabs" aria-label={t('account.title')}>
                {tabs.map((item) => (
                  <button
                    type="button"
                    className={tab === item.key ? 'is-active' : ''}
                    aria-current={tab === item.key ? 'page' : undefined}
                    onClick={() => setTab(item.key)}
                    key={item.key}
                  >
                    {item.label}
                  </button>
                ))}
              </nav>

              {dataLoading ? <ContentSkeleton label={t('account.title')} count={2} /> : null}
              {dataError ? <p className="admin-error" role="alert">{dataError}</p> : null}

              {!dataLoading && tab === 'profile' ? (
                <>
                  <form className="account-panel" onSubmit={saveProfile}>
                    <h2>{t('account.profile')}</h2>
                    <div className="account-panel__fields">
                      <label>
                        {t('account.fullName')}
                        <input autoComplete="name" maxLength={200} required value={profile.fullName} onChange={(event) => setProfile({ ...profile, fullName: event.target.value })} />
                      </label>
                      <label>
                        {t('account.phone')}
                        <input type="tel" autoComplete="tel" maxLength={60} value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} />
                      </label>
                      <label>
                        {t('account.city')}
                        <input autoComplete="address-level2" maxLength={160} required value={profile.city} onChange={(event) => setProfile({ ...profile, city: event.target.value })} />
                      </label>
                      <label>
                        {t('account.address')}
                        <input autoComplete="street-address" maxLength={400} required value={profile.address} onChange={(event) => setProfile({ ...profile, address: event.target.value })} />
                      </label>
                      <label>
                        {t('account.birthDate')}
                        <input type="date" autoComplete="bday" value={profile.birthDate} onChange={(event) => setProfile({ ...profile, birthDate: event.target.value })} />
                      </label>
                    </div>
                    {profileError ? <p className="admin-error" role="alert">{profileError}</p> : null}
                    {profileNotice ? <p className="admin-success" role="status">{profileNotice}</p> : null}
                    <button type="submit" className="btn btn--primary" disabled={busy}>
                      {busy ? t('forms.formSending') : t('account.saveProfile')}
                    </button>
                  </form>
                  <section className="account-panel">
                    <h2>{t('newsletter.title')}</h2>
                    <p>{t('newsletter.lead')}</p>
                    <NewsletterSignupForm
                      key={user.id}
                      idPrefix="account-newsletter"
                      initialEmail={user.email || ''}
                    />
                  </section>
                </>
              ) : null}

              {!dataLoading && tab === 'applications' ? (
                <section className="account-panel">
                  <div className="account-panel__head">
                    <h2>{t('account.applications')}</h2>
                    <button type="button" className="btn btn--outline" onClick={loadAccountData} disabled={dataLoading}>
                      {t('account.refresh')}
                    </button>
                  </div>
                  {accountData.jobs.map((application) => (
                    <article className="account-record" key={application.id}>
                      <div>
                        <h3><Link to={`/offres/emploi/${encodeURIComponent(application.offer_slug)}`}>{application.offer_title}</Link></h3>
                        <p>{applicationDate(application.created_at, locale)}</p>
                        <span className={`admin-status-pill ${application.status === 'approved' ? 'is-live' : 'is-draft'}`}>
                          {getStatusLabel(application.status, t)}
                        </span>
                      </div>
                      <button type="button" className="btn btn--outline" onClick={() => openDocuments(application.id)}>
                        {t('account.viewDocuments')}
                      </button>
                    </article>
                  ))}
                  {!accountData.jobs.length ? <p className="form-note">{t('account.emptyApplications')}</p> : null}
                </section>
              ) : null}

              {!dataLoading && tab === 'trainings' ? (
                <section className="account-panel">
                  <div className="account-panel__head">
                    <h2>{t('account.trainings')}</h2>
                    <button type="button" className="btn btn--outline" onClick={loadAccountData} disabled={dataLoading}>
                      {t('account.refresh')}
                    </button>
                  </div>
                  {accountData.trainings.map((application) => (
                    <article className="account-record" key={application.id}>
                      <div>
                        <h3>{application.formation_title}</h3>
                        <p>{applicationDate(application.created_at, locale)}</p>
                        <span className={`admin-status-pill ${application.status === 'approved' ? 'is-live' : 'is-draft'}`}>
                          {getStatusLabel(application.status, t)}
                        </span>
                        {application.review_note ? <p>{application.review_note}</p> : null}
                      </div>
                    </article>
                  ))}
                  {!accountData.trainings.length ? <p className="form-note">{t('account.emptyTrainings')}</p> : null}
                </section>
              ) : null}

              {!dataLoading && tab === 'comments' ? (
                <section className="account-panel">
                  <h2>{t('account.comments')}</h2>
                  {commentError ? <p className="admin-error" role="alert">{commentError}</p> : null}
                  {commentNotice ? <p className="admin-success" role="status">{commentNotice}</p> : null}
                  {accountData.comments.map((comment) => {
                    const draft = commentDrafts[comment.id]
                    return (
                      <article className="account-record account-record--comment" key={comment.id}>
                        <div>
                          <h3>
                            {comment.post?.slug
                              ? <Link to={`/blog/${encodeURIComponent(comment.post.slug)}`}>{comment.post.title || t('blog.articleLabel')}</Link>
                              : t('blog.articleLabel')}
                          </h3>
                          {typeof draft === 'string' ? (
                            <textarea value={draft} maxLength={3000} onChange={(event) => setCommentDrafts({ ...commentDrafts, [comment.id]: event.target.value })} />
                          ) : (
                            <p>{comment.comment}</p>
                          )}
                        </div>
                        <div className="account-record__actions">
                          {typeof draft === 'string' ? (
                            <>
                              <button type="button" className="btn btn--primary" onClick={() => updateComment(comment.id)}>{t('account.updateComment')}</button>
                              <button type="button" className="btn btn--ghost" onClick={() => setCommentDrafts({ ...commentDrafts, [comment.id]: undefined })}>{t('account.cancel')}</button>
                            </>
                          ) : (
                            <button type="button" className="btn btn--outline" onClick={() => setCommentDrafts({ ...commentDrafts, [comment.id]: comment.comment })}>{t('account.editComment')}</button>
                          )}
                          <button type="button" className="btn btn--ghost" onClick={() => deleteComment(comment.id)}>{t('account.deleteComment')}</button>
                        </div>
                      </article>
                    )
                  })}
                  {!accountData.comments.length ? <p className="form-note">{t('account.emptyComments')}</p> : null}
                </section>
              ) : null}

              {!dataLoading && tab === 'chat' ? <MemberSupportChat user={user} /> : null}
            </div>
          ) : null}

          <section className="account-opportunities" aria-labelledby="account-opportunities-title">
            <header className="account-opportunities__head">
              <div>
                <p className="section-kicker">{t('account.portalEyebrow')}</p>
                <h2 id="account-opportunities-title">{t('account.latestJobs')}</h2>
                <p>{t('account.latestJobsLead')}</p>
              </div>
              <Link to="/offres/emploi" className="btn btn--outline">{t('account.allJobs')}</Link>
            </header>
            {jobOffersLoading ? <ContentSkeleton label={t('offers.jobsLoading')} count={2} /> : null}
            {jobOffersError ? <p className="account-opportunities__empty" role="status">{t('offers.jobsError')}</p> : null}
            {!jobOffersLoading && !jobOffersError && recentJobOffers.length === 0 ? (
              <div className="account-opportunities__empty">
                <p>{t('offers.jobsEmpty')}</p>
                <Link to="/offres/emploi" className="btn btn--outline">{t('account.allOffers')}</Link>
              </div>
            ) : null}
            {!jobOffersLoading && !jobOffersError && recentJobOffers.length > 0 ? (
              <div className="account-opportunities__grid">
                {recentJobOffers.map((offer) => {
                  const deadline = formatJobOfferDate(offer.closes_on, locale)
                  return (
                    <article className="account-opportunity" key={offer.id}>
                      <p className="account-opportunity__eyebrow">{t('offers.jobsTitle')}</p>
                      <h3><Link to={jobOfferPath(offer.slug)}>{offer.title}</Link></h3>
                      {offer.summary ? <p className="account-opportunity__summary">{offer.summary}</p> : null}
                      <div className="account-opportunity__meta">
                        {offer.location ? <span>{offer.location}</span> : null}
                        {offer.employment_type ? <span>{offer.employment_type}</span> : null}
                        {deadline ? <span>{t('offers.deadline')}: {deadline}</span> : null}
                      </div>
                      <Link className="account-opportunity__link" to={jobOfferPath(offer.slug)}>
                        {t('offers.readJob')} <span aria-hidden="true">→</span>
                      </Link>
                    </article>
                  )
                })}
              </div>
            ) : null}
          </section>
        </div>
      </section>
    </>
  )
}
