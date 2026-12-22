import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from '../../lib/routerCompat.jsx'
import { supabase, isSupabaseConfigured } from '../../lib/supabase'
import { useI18n } from '../../i18n/useI18n'

export function AuthAdmin() {
  const { locale } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const idleExpired = location.state?.reason === 'idle'
  const recoveryMode = new URLSearchParams(location.search).get('mode') === 'recovery'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [forgotMode, setForgotMode] = useState(false)
  const [busy, setBusy] = useState(false)
  const [session, setSession] = useState(null)
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s)
      setChecked(true)
    })
  }, [])

  if (!isSupabaseConfigured || !supabase) {
    return (
      <div className="admin-login">
        <div className="admin-login__panel">
          <div className="admin-login__card">
            <img className="admin-login__logo" src="/geaco-logo-transparent.png" alt="GEACO SARL" />
            <h1 className="admin-login__title">Configuration requise</h1>
            <p className="admin-login__lead">
              Supabase n’est pas disponible : les variables <code>VITE_SUPABASE_URL</code> et{' '}
              <code>VITE_SUPABASE_ANON_KEY</code> doivent être présentes au moment du build.
            </p>
            <p className="admin-login__hint">
              En local : fichier <code>.env</code> à la racine, puis <code>npm run dev</code>. Sur Vercel :
              Environment Variables → Production → Redeploy.
            </p>
            <Link className="admin-login__back" to="/">
              ← Retour au site
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (!checked) {
    return (
      <div className="admin-login">
        <div className="admin-login__panel">
          <p className="admin-login__loading">Chargement…</p>
        </div>
      </div>
    )
  }

  if (session && !recoveryMode) {
    return <Navigate to="/auth-admin/panel" replace />
  }

  async function onSubmit(e) {
    e.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    try {
      if (recoveryMode) {
        if (newPassword.length < 8) {
          setError('Le nouveau mot de passe doit contenir au moins 8 caractères.')
          return
        }
        if (newPassword !== confirmPassword) {
          setError('Les deux mots de passe ne correspondent pas.')
          return
        }
        if (!session) {
          setError('Ce lien de réinitialisation est invalide ou a expiré. Demandez un nouveau lien.')
          return
        }
        const { error: updateError } = await supabase.auth.updateUser({ password: newPassword })
        if (updateError) throw updateError
        navigate('/auth-admin/panel', { replace: true })
        return
      }

      const normalizedEmail = email.trim().toLowerCase()
      if (forgotMode) {
        const redirectTo = new URL(`/${locale}/my-account-login?mode=recovery`, window.location.origin).toString()
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo,
        })
        if (resetError) throw resetError
        setNotice('Si un compte admin correspond à cette adresse, un lien de réinitialisation va être envoyé.')
        return
      }

      const { error: signErr } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      })
      if (signErr) throw signErr
      const {
        data: { session: currentSession },
        error: sessionError,
      } = await supabase.auth.getSession()
      if (sessionError || !currentSession) {
        setError(
          sessionError?.message ??
            'Session non enregistrée. Vérifiez que le stockage du navigateur n’est pas bloqué, puis réessayez.',
        )
        return
      }
      navigate('/auth-admin/panel', { replace: true })
    } catch (submitError) {
      if (submitError?.status === 429) {
        setError('Trop de tentatives. Veuillez patienter avant de réessayer.')
      } else if (submitError?.code === 'weak_password') {
        setError('Le mot de passe choisi ne respecte pas les exigences de sécurité.')
      } else if (recoveryMode) {
        setError('La mise à jour du mot de passe a échoué. Vérifiez le lien et réessayez.')
      } else if (forgotMode) {
        setError('Impossible d’envoyer le lien pour le moment. Vérifiez l’adresse et réessayez.')
      } else {
        setError(submitError?.message || 'La connexion a échoué. Vérifiez vos identifiants.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="admin-login">
      <div className="admin-login__aside" aria-hidden="true">
        <div className="admin-login__aside-glow" />
        <div className="admin-login__aside-content">
          <img src="/geaco-logo-transparent.png" alt="" className="admin-login__aside-logo" />
          <p className="admin-login__aside-kicker">GEACO SARL</p>
          <p className="admin-login__aside-title">Espace de publication</p>
          <p className="admin-login__aside-text">
            Gérez projets, articles, équipe et contenus des pages services depuis un seul tableau de bord.
          </p>
        </div>
      </div>

      <div className="admin-login__panel">
        <div className="admin-login__card">
          <img className="admin-login__logo" src="/geaco-logo-transparent.png" alt="GEACO SARL" />
          <h1 className="admin-login__title">
            {recoveryMode ? 'Nouveau mot de passe' : forgotMode ? 'Mot de passe oublié' : 'Connexion'}
          </h1>
          <p className="admin-login__lead">
            {recoveryMode
              ? 'Choisissez un nouveau mot de passe pour votre compte admin.'
              : forgotMode
                ? 'Saisissez votre adresse e-mail admin pour recevoir un lien sécurisé.'
                : 'Accédez au studio de contenu GEACO.'}
          </p>
          {idleExpired ? (
            <p className="admin-login__hint" role="status">
              Session expirée après inactivité. Reconnectez-vous pour continuer.
            </p>
          ) : null}
          <form onSubmit={onSubmit} className="admin-login__form">
            {recoveryMode && !session ? (
              <p className="admin-login__hint" role="status">
                Ce lien est invalide ou a expiré. Demandez un nouveau lien de réinitialisation.
              </p>
            ) : null}
            {!recoveryMode ? (
              <label className="admin-login__field" htmlFor="adm-email">
                <span>Email</span>
                <input
                  id="adm-email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@exemple.com"
                  required
                />
              </label>
            ) : null}
            {!recoveryMode && !forgotMode ? (
              <>
                <label className="admin-login__field" htmlFor="adm-pass">
                  <span>Mot de passe</span>
                  <input
                    id="adm-pass"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                  />
                </label>
                <button
                  type="button"
                  className="admin-login__forgot"
                  onClick={() => {
                    setForgotMode(true)
                    setError('')
                    setNotice('')
                  }}
                >
                  Mot de passe oublié ?
                </button>
              </>
            ) : null}
            {recoveryMode ? (
              <>
                <label className="admin-login__field" htmlFor="adm-new-pass">
                  <span>Nouveau mot de passe</span>
                  <input
                    id="adm-new-pass"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={8}
                    required
                    disabled={!session}
                  />
                </label>
                <label className="admin-login__field" htmlFor="adm-confirm-pass">
                  <span>Confirmer le nouveau mot de passe</span>
                  <input
                    id="adm-confirm-pass"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    minLength={8}
                    required
                    disabled={!session}
                  />
                </label>
              </>
            ) : null}
            {error ? (
              <p className="admin-login__error" role="alert">
                {error}
              </p>
            ) : null}
            {notice ? (
              <p className="admin-login__notice" role="status">
                {notice}
              </p>
            ) : null}
            <button
              className="admin-login__submit"
              type="submit"
              disabled={busy || (recoveryMode && !session)}
            >
              {busy
                ? 'Veuillez patienter…'
                : recoveryMode
                  ? 'Enregistrer le nouveau mot de passe'
                  : forgotMode
                    ? 'Envoyer le lien'
                    : 'Se connecter'}
            </button>
          </form>

          {forgotMode || recoveryMode ? (
            <button
              type="button"
              className="admin-login__forgot admin-login__forgot--back"
              onClick={() => {
                setForgotMode(false)
                setError('')
                setNotice('')
                if (recoveryMode) navigate('/my-account-login', { replace: true })
              }}
            >
              ← Retour à la connexion
            </button>
          ) : null}

          <Link className="admin-login__back" to="/">
            ← Retour au site public
          </Link>
        </div>
      </div>
    </div>
  )
}
