import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'

function formatWhen(value) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function statusLabel(status) {
  if (status === 'approved') return 'Approuvée'
  if (status === 'rejected') return 'Rejetée'
  return 'En attente'
}

export function JobApplicationsAdmin() {
  const [rows, setRows] = useState([])
  const [selected, setSelected] = useState(null)
  const [documents, setDocuments] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError('')
    try {
      const { data, error: queryError } = await supabase
        .from('site_job_applications')
        .select('id,offer_title,offer_slug,user_id,email,phone,full_name,city,address,birth_date,cv_path,letter_path,status,created_at,reviewed_at')
        .order('created_at', { ascending: false })
      if (queryError) throw queryError
      setRows(data ?? [])
    } catch {
      setRows([])
      setError('Les candidatures ne peuvent pas être chargées pour le moment.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function openApplication(row) {
    if (!supabase) return
    setSelected(row)
    setDocuments([])
    setError('')
    try {
      const [cvResult, letterResult] = await Promise.all([
        supabase.storage.from('job-applications').createSignedUrl(row.cv_path, 3600),
        supabase.storage.from('job-applications').createSignedUrl(row.letter_path, 3600),
      ])
      if (cvResult.error || letterResult.error) throw new Error('Documents unavailable.')
      setDocuments([
        { label: 'CV', url: cvResult.data.signedUrl },
        { label: 'Lettre de motivation', url: letterResult.data.signedUrl },
      ])
    } catch {
      setError('Les documents ne peuvent pas être ouverts pour le moment.')
    }
  }

  async function changeStatus(status) {
    if (!supabase || !selected) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { error: updateError } = await supabase
        .from('site_job_applications')
        .update({ status, reviewed_at: new Date().toISOString() })
        .eq('id', selected.id)
      if (updateError) throw updateError
      setSelected((current) => current ? { ...current, status } : current)
      setMessage(`Candidature ${statusLabel(status).toLowerCase()}.`)
      await load()
    } catch {
      setError('Le statut de cette candidature n’a pas pu être mis à jour.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="admin-section admin-inbox">
      <div className="admin-section__head">
        <h2>Candidatures emploi ({rows.length})</h2>
        <button type="button" className="btn btn--ghost" onClick={load} disabled={loading}>
          {loading ? 'Chargement…' : 'Actualiser'}
        </button>
      </div>
      {error ? <p className="admin-error admin-feedback" role="alert">{error}</p> : null}
      {message ? <p className="admin-success admin-feedback" role="status">{message}</p> : null}
      <p className="admin-muted">Les CV et lettres de motivation sont conservés dans un espace privé.</p>

      <div className="admin-compact-list">
        {rows.map((row) => (
          <article className="admin-compact-item" key={row.id}>
            <div className="admin-compact-item__main">
              <div className="admin-compact-item__avatar" aria-hidden="true"><span>CV</span></div>
              <div className="admin-compact-item__text">
                <h3>{row.full_name}</h3>
                <p>{row.offer_title} · {row.email}</p>
                <p className={`admin-status-pill ${row.status === 'approved' ? 'is-live' : 'is-draft'}`}>
                  {statusLabel(row.status)} · {formatWhen(row.created_at)}
                </p>
              </div>
            </div>
            <div className="admin-compact-item__actions">
              <button type="button" className="btn btn--outline" onClick={() => openApplication(row)}>
                {selected?.id === row.id ? 'Dossier ouvert' : 'Voir le dossier'}
              </button>
            </div>
          </article>
        ))}
        {!loading && !rows.length ? <p className="admin-muted">Aucune candidature reçue.</p> : null}
      </div>

      {selected ? (
        <article className="admin-card admin-card--tight admin-inbox__detail">
          <h3>{selected.offer_title}</h3>
          <dl className="admin-inbox__meta">
            <div><dt>Candidat</dt><dd>{selected.full_name}</dd></div>
            <div><dt>E-mail</dt><dd><a href={`mailto:${selected.email}`}>{selected.email}</a></dd></div>
            <div><dt>Téléphone</dt><dd><a href={`tel:${selected.phone}`}>{selected.phone}</a></dd></div>
            <div><dt>Ville</dt><dd>{selected.city}</dd></div>
            <div><dt>Adresse</dt><dd>{selected.address}</dd></div>
            <div><dt>Date de naissance</dt><dd>{selected.birth_date || '—'}</dd></div>
            <div><dt>Statut</dt><dd>{statusLabel(selected.status)}</dd></div>
          </dl>
          <div className="admin-actions">
            {documents.map((document) => (
              <a className="btn btn--outline" href={document.url} target="_blank" rel="noreferrer" key={document.label}>
                Ouvrir {document.label} (PDF)
              </a>
            ))}
            {selected.status !== 'approved' ? (
              <button type="button" className="btn btn--primary" onClick={() => changeStatus('approved')} disabled={busy}>
                Approuver
              </button>
            ) : null}
            {selected.status !== 'rejected' ? (
              <button type="button" className="btn btn--ghost" onClick={() => changeStatus('rejected')} disabled={busy}>
                Rejeter
              </button>
            ) : null}
            <button type="button" className="btn btn--ghost" onClick={() => { setSelected(null); setDocuments([]) }}>
              Fermer
            </button>
          </div>
        </article>
      ) : null}
    </section>
  )
}
