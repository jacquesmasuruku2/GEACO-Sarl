import { useCallback, useEffect, useState } from 'react'
import { localeBasename } from '../../../i18n/localeRouting'
import { supabase } from '../../../lib/supabase'

function createInvitationToken() {
  if (!window.crypto?.getRandomValues) {
    throw new Error('Ce navigateur ne permet pas de générer un lien sécurisé.')
  }

  const bytes = new Uint8Array(32)
  window.crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function buildInvitationUrl(token) {
  const basePath = localeBasename(window.location.pathname)
  const url = new URL(`${basePath}/candidature-carte`, window.location.origin)
  url.searchParams.set('access', token)
  return url.href
}

export function CardApplicationSettingsAdmin() {
  const [invitation, setInvitation] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const loadInvitation = useCallback(async () => {
    if (!supabase) {
      setError('Supabase n’est pas configuré.')
      setLoading(false)
      return
    }

    setLoading(true)
    const { data, error: loadError } = await supabase
      .from('site_personnel_application_links')
      .select('token, is_active')
      .eq('id', true)
      .maybeSingle()

    if (loadError) {
      setError(loadError.message)
      setInvitation(null)
    } else {
      setError('')
      setInvitation(data)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    loadInvitation()
  }, [loadInvitation])

  async function generateInvitation() {
    if (!supabase) return
    setError('')
    setMessage('')
    if (invitation?.is_active && !window.confirm('Le nouveau lien invalidera celui déjà envoyé. Continuer ?')) {
      return
    }

    let token
    try {
      token = createInvitationToken()
    } catch (tokenError) {
      setError(tokenError.message)
      return
    }

    setSaving(true)
    const { error: saveError } = await supabase.from('site_personnel_application_links').upsert(
      { id: true, token, is_active: true, updated_at: new Date().toISOString() },
      { onConflict: 'id' },
    )
    setSaving(false)

    if (saveError) {
      setError(saveError.message)
      return
    }
    setInvitation({ token, is_active: true })
    setMessage('Le lien sécurisé est prêt à être partagé.')
  }

  async function revokeInvitation() {
    if (!supabase || !invitation?.is_active) return
    if (!window.confirm('Révoquer ce lien ? Les candidatures avec ce lien ne seront plus acceptées.')) return

    setSaving(true)
    setError('')
    setMessage('')
    const { error: revokeError } = await supabase
      .from('site_personnel_application_links')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('id', true)
    setSaving(false)

    if (revokeError) {
      setError(revokeError.message)
      return
    }
    setInvitation((current) => (current ? { ...current, is_active: false } : current))
    setMessage('Le lien a été révoqué.')
  }

  async function copyInvitation() {
    if (!invitation?.token) return
    if (!navigator.clipboard?.writeText) {
      setMessage('La copie automatique est indisponible : sélectionnez le lien affiché pour le copier.')
      return
    }

    try {
      await navigator.clipboard.writeText(buildInvitationUrl(invitation.token))
      setMessage('Lien copié.')
      setError('')
    } catch {
      setError('La copie automatique a échoué. Sélectionnez le lien affiché pour le copier.')
    }
  }

  const invitationUrl = invitation?.is_active ? buildInvitationUrl(invitation.token) : ''

  return (
    <section className="admin-section">
      <div className="admin-section__head">
        <div>
          <h2>Lien de candidature aux cartes</h2>
          <p className="admin-muted">
            Le formulaire n’accepte des dossiers qu’avec le lien actif généré ici. Partagez-le uniquement avec les
            personnes autorisées. Il reste réutilisable jusqu’à sa révocation ou son renouvellement.
          </p>
        </div>
        <button type="button" className="btn btn--ghost" onClick={loadInvitation} disabled={loading || saving}>
          {loading ? 'Chargement…' : 'Actualiser'}
        </button>
      </div>

      {message ? (
        <p className="admin-success admin-feedback" role="status" aria-live="polite">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="admin-error admin-feedback" role="alert" aria-live="assertive">
          {error}
        </p>
      ) : null}

      {loading ? <p className="admin-muted">Chargement du lien…</p> : null}
      {!loading && invitationUrl ? (
        <div>
          <label className="admin-muted" htmlFor="card-application-invitation">
            Lien actif
          </label>
          <textarea
            id="card-application-invitation"
            className="admin-invitation-link"
            value={invitationUrl}
            readOnly
            rows={2}
            onFocus={(event) => event.target.select()}
          />
          <div className="card-application-settings__actions">
            <button type="button" className="btn btn--primary" onClick={copyInvitation} disabled={saving}>
              Copier le lien
            </button>
            <button type="button" className="btn btn--outline" onClick={revokeInvitation} disabled={saving}>
              Révoquer
            </button>
          </div>
        </div>
      ) : null}
      {!loading && !invitationUrl ? (
        <p className="admin-muted">Aucun lien actif. Le formulaire est fermé au public.</p>
      ) : null}

      {!loading ? (
        <div className="card-application-settings__actions card-application-settings__actions--renew">
          <button type="button" className="btn btn--primary" onClick={generateInvitation} disabled={saving}>
            {saving ? 'Enregistrement…' : invitation ? 'Générer un nouveau lien' : 'Générer le lien sécurisé'}
          </button>
        </div>
      ) : null}
    </section>
  )
}
