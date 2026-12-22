import { useCallback, useEffect, useState } from 'react'
import { Link } from '../../../lib/routerCompat.jsx'
import { ImagePickerField } from '../../../components/admin/ImagePickerField'
import { PdfFilePickerField } from '../../../components/admin/PdfFilePickerField'
import { RichTextTextarea } from '../../../components/admin/RichTextTextarea'
import { supabase } from '../../../lib/supabase'
import { jobOfferPath } from '../../../lib/jobOfferDisplay'

function slugify(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120)
}

function migrationMessage(message) {
  return message.includes('site_job_offers')
    ? `${message} — Appliquez les migrations 028 et 029 (offres d’emploi) dans Supabase.`
    : message
}

export function JobOffersAdmin() {
  const [rows, setRows] = useState([])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [savingId, setSavingId] = useState(null)

  const load = useCallback(async () => {
    if (!supabase) {
      setError('Supabase n’est pas configuré.')
      return
    }
    const { data, error: queryError } = await supabase
      .from('site_job_offers')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })
    if (queryError) {
      setError(migrationMessage(queryError.message))
      return
    }
    setRows(data ?? [])
    setError('')
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function addRow() {
    if (!supabase) {
      setError('Supabase n’est pas configuré.')
      return
    }
    const title = 'Nouvelle offre d’emploi'
    const { data: inserted, error: insertError } = await supabase
      .from('site_job_offers')
      .insert({
        title,
        slug: `${slugify(title)}-${Date.now().toString(36)}`,
        locale: 'fr',
        summary: '',
        description: '',
        location: '',
        competency_domain: '',
        required_experience: '',
        employment_type: '',
        closes_on: null,
        image_url: null,
        attachment_url: null,
        published: false,
        sort_order: (rows[rows.length - 1]?.sort_order ?? 0) + 1,
      })
      .select('id')
      .single()
    if (insertError) {
      setError(migrationMessage(insertError.message))
      return
    }
    setMessage('Offre créée en brouillon. Ajoutez son contenu puis publiez-la.')
    setEditingId(inserted.id)
    await load()
  }

  async function saveRow(row) {
    if (!supabase) {
      setError('Supabase n’est pas configuré.')
      return
    }
    const title = String(row.title ?? '').trim()
    const slug = String(row.slug ?? '').trim() || slugify(title)
    const location = String(row.location ?? '').trim()
    const competencyDomain = String(row.competency_domain ?? '').trim()
    const requiredExperience = String(row.required_experience ?? '').trim()
    const description = String(row.description ?? '').trim()
    if (title.length < 2 || slug.length < 2) {
      setError('Le titre et le slug doivent contenir au moins deux caractères.')
      return
    }
    if (row.published && (!location || !competencyDomain || !requiredExperience || !description)) {
      setError(
        'Pour publier, renseignez le lieu de travail, le domaine de compétence, l’expérience exigée et la description.',
      )
      return
    }

    setSavingId(row.id)
    setError('')
    const { error: updateError } = await supabase
      .from('site_job_offers')
      .update({
        title,
        slug,
        locale: row.locale === 'en' ? 'en' : 'fr',
        summary: String(row.summary ?? '').trim() || null,
        description,
        location: location || null,
        competency_domain: competencyDomain || null,
        required_experience: requiredExperience || null,
        employment_type: String(row.employment_type ?? '').trim() || null,
        closes_on: row.closes_on || null,
        image_url: String(row.image_url ?? '').trim() || null,
        attachment_url: String(row.attachment_url ?? '').trim() || null,
        published: Boolean(row.published),
        sort_order: Number(row.sort_order) || 0,
      })
      .eq('id', row.id)

    setSavingId(null)
    if (updateError) {
      setError(migrationMessage(updateError.message))
      return
    }

    setEditingId(null)
    setMessage(
      row.published
        ? 'Offre enregistrée et publiée sur /offres/emploi.'
        : 'Offre enregistrée en brouillon. Cochez « Publiée sur le site » pour l’afficher.',
    )
    await load()
  }

  async function removeRow(id) {
    if (!supabase) {
      setError('Supabase n’est pas configuré.')
      return
    }
    if (!window.confirm('Supprimer cette offre d’emploi ?')) return
    const { error: deleteError } = await supabase.from('site_job_offers').delete().eq('id', id)
    if (deleteError) {
      setError(migrationMessage(deleteError.message))
      return
    }
    setMessage('Offre supprimée.')
    await load()
  }

  function updateLocal(id, patch) {
    setRows((currentRows) => currentRows.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  return (
    <section className="admin-section">
      <div className="admin-section__head">
        <h2>Offres d’emploi ({rows.length})</h2>
        <button type="button" className="btn btn--primary" onClick={addRow}>
          + Nouvelle offre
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
      <p className="admin-muted">
        Publiez les offres d’emploi sur{' '}
        <Link to="/offres/emploi" target="_blank" rel="noreferrer">
          /offres/emploi
        </Link>
        . Chaque fiche possède une URL partageable. L’image et le PDF sont facultatifs.
      </p>

      <div className="admin-stack">
        <div className="admin-compact-list">
          {rows.map((row) => (
            <article className="admin-compact-item" key={row.id}>
              <div className="admin-compact-item__main">
                <div className="admin-compact-item__avatar" aria-hidden="true">
                  {row.image_url ? <img src={row.image_url} alt="" /> : '💼'}
                </div>
                <div className="admin-compact-item__text">
                  <h3>{row.title || 'Sans titre'}</h3>
                  <p>
                    {row.locale?.toUpperCase()} · {row.location || 'Lieu non précisé'}
                    {row.employment_type ? ` · ${row.employment_type}` : ''}
                  </p>
                  <p className={`admin-status-pill ${row.published ? 'is-live' : 'is-draft'}`}>
                    {row.published ? 'Publiée' : 'Brouillon'}
                  </p>
                </div>
              </div>
              <div className="admin-compact-item__actions">
                {row.published && row.slug ? (
                  <Link
                    className="btn btn--ghost"
                    to={jobOfferPath(row.slug)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Voir
                  </Link>
                ) : null}
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => setEditingId((currentId) => (currentId === row.id ? null : row.id))}
                >
                  {editingId === row.id ? 'Fermer' : 'Éditer'}
                </button>
                <button type="button" className="btn btn--outline" onClick={() => removeRow(row.id)}>
                  Supprimer
                </button>
              </div>
            </article>
          ))}
        </div>

        {rows
          .filter((row) => row.id === editingId)
          .map((row) => (
            <div className="admin-card admin-card--tight" key={`edit-${row.id}`}>
              <h3 style={{ marginTop: 0 }}>Éditer : {row.title || 'Sans titre'}</h3>
              <div className="admin-grid">
                <label className="admin-span-2">
                  Titre de l’offre
                  <input
                    value={row.title ?? ''}
                    onChange={(event) => updateLocal(row.id, { title: event.target.value })}
                  />
                </label>
                <ImagePickerField
                  label="Image de l’offre"
                  value={row.image_url ?? ''}
                  onChange={(event) => updateLocal(row.id, { image_url: event.target.value })}
                  storageFolder="job-offers"
                  previewAlt={`Illustration de ${row.title ?? 'offre d’emploi'}`}
                  icon="💼"
                  help="Téléversez une image ou collez son URL."
                />
                <PdfFilePickerField
                  value={row.attachment_url ?? ''}
                  onChange={(event) => updateLocal(row.id, { attachment_url: event.target.value })}
                />
                <label>
                  Slug (URL partageable)
                  <input
                    value={row.slug ?? ''}
                    onChange={(event) => updateLocal(row.id, { slug: event.target.value })}
                  />
                </label>
                <label>
                  Langue
                  <select
                    value={row.locale === 'en' ? 'en' : 'fr'}
                    onChange={(event) => updateLocal(row.id, { locale: event.target.value })}
                  >
                    <option value="fr">FR</option>
                    <option value="en">EN</option>
                  </select>
                </label>
                <label>
                  Ordre d’affichage
                  <input
                    type="number"
                    value={row.sort_order ?? 0}
                    onChange={(event) => updateLocal(row.id, { sort_order: event.target.value })}
                  />
                </label>
                <label>
                  Lieu de travail
                  <input
                    value={row.location ?? ''}
                    onChange={(event) => updateLocal(row.id, { location: event.target.value })}
                    placeholder="Ex. Goma, Nord-Kivu"
                    required={Boolean(row.published)}
                  />
                </label>
                <label>
                  Domaine de compétence
                  <input
                    value={row.competency_domain ?? ''}
                    onChange={(event) =>
                      updateLocal(row.id, { competency_domain: event.target.value })
                    }
                    placeholder="Ex. Agronomie, génie civil, WASH"
                    required={Boolean(row.published)}
                  />
                </label>
                <label>
                  Expérience exigée
                  <input
                    value={row.required_experience ?? ''}
                    onChange={(event) =>
                      updateLocal(row.id, { required_experience: event.target.value })
                    }
                    placeholder="Ex. 3 ans minimum dans un poste similaire"
                    required={Boolean(row.published)}
                  />
                </label>
                <label>
                  Type de contrat
                  <input
                    value={row.employment_type ?? ''}
                    onChange={(event) => updateLocal(row.id, { employment_type: event.target.value })}
                    placeholder="Ex. CDD, CDI, stage"
                  />
                </label>
                <label>
                  Date limite de candidature
                  <input
                    type="date"
                    value={row.closes_on ?? ''}
                    onChange={(event) => updateLocal(row.id, { closes_on: event.target.value })}
                  />
                </label>
                <label className="admin-span-2">
                  Résumé court
                  <input
                    value={row.summary ?? ''}
                    onChange={(event) => updateLocal(row.id, { summary: event.target.value })}
                    placeholder="Une phrase visible sous le titre"
                  />
                </label>
                <RichTextTextarea
                  label="Description de l’offre"
                  rows={12}
                  storageKey={`job-offer:${row.id}:description`}
                  value={row.description ?? ''}
                  onChange={(event) => updateLocal(row.id, { description: event.target.value })}
                  hint="Mise en forme : titres, gras, italique, listes et liens."
                />
                <label className="admin-check admin-span-2">
                  <input
                    type="checkbox"
                    checked={Boolean(row.published)}
                    onChange={(event) => updateLocal(row.id, { published: event.target.checked })}
                  />
                  Publiée sur le site — sans cette case, l’offre reste en brouillon
                </label>
              </div>
              <div className="admin-compact-item__actions" style={{ marginTop: '0.85rem' }}>
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={savingId === row.id}
                  onClick={() => saveRow(row)}
                >
                  {savingId === row.id ? 'Enregistrement…' : 'Enregistrer'}
                </button>
                <button type="button" className="btn btn--ghost" onClick={() => setEditingId(null)}>
                  Fermer
                </button>
              </div>
            </div>
          ))}
      </div>
    </section>
  )
}
