import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ContentSkeleton } from '../components/ContentSkeleton'
import { MemberSupportChat } from '../components/MemberSupportChat'
import { PageHero } from '../components/PageHero'
import { Seo } from '../components/Seo'
import { useAuthSession } from '../hooks/useAuthSession'
import { useI18n } from '../i18n/useI18n'
import { supabase } from '../lib/supabase'

const ACCOUNT_TABS = ['profile', 'applications', 'trainings', 'comments', 'chat']
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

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
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [mode, setMode] = useState('login')
  const [tab, setTab] = useState(ACCOUNT_TABS.includes(params.get('tab')) ? params.get('tab') : 'profile')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authName, setAuthName] = useState('')
  const [authError, setAuthError] = useState('')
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

  async function submitAuth(event) {
    event.preventDefault()
    setAuthError('')
    if (!supabase || !EMAIL_PATTERN.test(email.trim()) || password.length < 8) {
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
        navigate(safeNextPath(params.get('next')), { replace: true })
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (error) throw error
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
      <Seo title={`${t('account.title')} — GEACO SARL`} description={t('account.lead')} path="/compte" />
      <PageHero
        breadcrumbItems={[{ href: '/', label: t('nav.home') }, { label: t('account.title') }]}
        title={t('account.title')}
        lead={t('account.lead')}
        heroImage="/media/geaco/equipe.jpg"
      />
      <section className="section account-page">
        <div className="container">
          {sessionLoading ? <ContentSkeleton label={t('account.title')} count={1} variant="article" /> : null}

          {!sessionLoading && !user ? (
            <form className="account-card account-card--auth" onSubmit={submitAuth}>
              <div className="account-card__switch" role="group" aria-label={t('account.title')}>
                <button type="button" className={mode === 'login' ? 'is-active' : ''} onClick={() => { setMode('login'); setAuthError('') }}>
                  {t('account.signIn')}
                </button>
                <button type="button" className={mode === 'signup' ? 'is-active' : ''} onClick={() => { setMode('signup'); setAuthError('') }}>
                  {t('account.signUp')}
                </button>
              </div>
              {mode === 'signup' ? (
                <label>
                  {t('account.fullName')}
                  <input autoComplete="name" maxLength={200} value={authName} onChange={(event) => setAuthName(event.target.value)} required />
                </label>
              ) : null}
              <label>
                {t('account.email')}
                <input type="email" autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} required />
              </label>
              <label>
                {t('account.password')}
                <input type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required />
              </label>
              {authError ? <p className="admin-error" role="alert">{authError}</p> : null}
              <button type="submit" className="btn btn--primary" disabled={busy}>
                {busy ? t('forms.formSending') : t(mode === 'signup' ? 'account.signUp' : 'account.signIn')}
              </button>
            </form>
          ) : null}

          {!sessionLoading && user ? (
            <div className="account-dashboard">
              <header className="account-dashboard__head">
                <div>
                  <p className="section-kicker">{user.email}</p>
                  <h2>{t('account.title')}</h2>
                </div>
                <button type="button" className="btn btn--outline" onClick={signOut} disabled={busy}>
                  {t('account.signOut')}
                </button>
              </header>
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
        </div>
      </section>
    </>
  )
}
