import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import { SocialFollowBlock } from '../../../components/SocialFollowBlock'

const SUBSCRIBERS_PAGE_SIZE = 50
const NEWSLETTER_CONTENT_TYPES = [
  { type: 'blog', label: 'Articles de blog' },
  { type: 'project', label: 'Projets' },
  { type: 'job', label: 'Offres d’emploi' },
  { type: 'training', label: 'Formations' },
]
const NEWSLETTER_PREVIEW_SOURCES = {
  blog: { table: 'site_blog_posts', columns: 'excerpt,body' },
  project: { table: 'site_projects', columns: 'tag,description' },
  job: { table: 'site_job_offers', columns: 'summary,description' },
  training: { table: 'site_formations', columns: 'summary,description' },
}

function newsletterOfferKey(offer) {
  return `${offer.type}:${offer.id}`
}

function newsletterDisplayTitle(offer, titleOverrides) {
  const key = newsletterOfferKey(offer)
  return Object.prototype.hasOwnProperty.call(titleOverrides, key)
    ? titleOverrides[key]
    : offer.title
}

function newsletterDefaultSubject(offers) {
  if (offers.length === 1) return `Actualité GEACO : ${offers[0].title}`.slice(0, 200)
  if (offers.length > 1) return `Actualités GEACO : ${offers.length} nouveautés`
  return 'Actualités GEACO'
}

function newsletterOfferImage(offer) {
  const image = String(offer.type === 'blog' ? offer.hero_image_url ?? '' : offer.image_url ?? '').trim()
  return image.startsWith('https://') || image.startsWith('/') ? image : ''
}

function newsletterPlainText(value) {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function newsletterOfferSummary(offer, details) {
  if (offer.type === 'blog') {
    return newsletterPlainText(details?.excerpt) || newsletterPlainText(details?.body).slice(0, 500)
  }
  if (offer.type === 'project') {
    return newsletterPlainText(details?.tag) || newsletterPlainText(details?.description).slice(0, 500)
  }
  return newsletterPlainText(details?.summary) || newsletterPlainText(details?.description).slice(0, 500)
}

function newsletterEmailTypeLabel(type) {
  const labels = {
    blog: 'ARTICLE',
    project: 'PROJET',
    job: 'OFFRE D’EMPLOI',
    training: 'FORMATION',
  }
  return labels[type]
}

function formatConfirmedDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(date)
}

async function invokeSubscriberAction(body) {
  const { data, error } = await supabase.functions.invoke('newsletter-admin-subscribers', { body })
  if (!error) return data

  let serverMessage = ''
  if (error.context && typeof error.context.clone === 'function') {
    try {
      const payload = await error.context.clone().json()
      serverMessage = typeof payload?.error === 'string' ? payload.error : ''
    } catch {
      serverMessage = ''
    }
  }

  const messages = {
    'Subscriber already exists.': 'Cette adresse e-mail est déjà inscrite.',
    'Subscriber could not be added.': 'Impossible d’ajouter cette adresse pour le moment.',
    'Subscriber could not be deleted.': 'Impossible de supprimer cet abonné pour le moment.',
    'Subscriber was not found.': 'Cet abonné n’existe plus dans la liste.',
    'Not authorized.': 'Votre session administrateur a expiré. Reconnectez-vous.',
  }
  throw new Error(messages[serverMessage] || 'La demande n’a pas pu être effectuée. Réessayez.')
}

export function NewsletterAdmin() {
  const [offers, setOffers] = useState([])
  const [selectedOfferKeys, setSelectedOfferKeys] = useState([])
  const [titleOverrides, setTitleOverrides] = useState({})
  const [offerSearch, setOfferSearch] = useState('')
  const [customSubject, setCustomSubject] = useState('')
  const [subjectCustomized, setSubjectCustomized] = useState(false)
  const [previewDevice, setPreviewDevice] = useState('desktop')
  const [previewDetails, setPreviewDetails] = useState({})
  const [previewDetailsLoading, setPreviewDetailsLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState('')
  const [subscribers, setSubscribers] = useState([])
  const [subscriberTotal, setSubscriberTotal] = useState(0)
  const [subscriberPage, setSubscriberPage] = useState(1)
  const [subscriberSearchInput, setSubscriberSearchInput] = useState('')
  const [subscriberSearch, setSubscriberSearch] = useState('')
  const [subscriberRefresh, setSubscriberRefresh] = useState(0)
  const [subscriberLoading, setSubscriberLoading] = useState(true)
  const [subscriberError, setSubscriberError] = useState('')
  const [subscriberActionError, setSubscriberActionError] = useState('')
  const [subscriberActionSuccess, setSubscriberActionSuccess] = useState('')
  const [subscriberActionSaving, setSubscriberActionSaving] = useState(false)
  const [deletingSubscriberId, setDeletingSubscriberId] = useState('')
  const [newSubscriberEmail, setNewSubscriberEmail] = useState('')
  const [newSubscriberLocale, setNewSubscriberLocale] = useState('fr')
  const [newSubscriberConsent, setNewSubscriberConsent] = useState(false)

  const subscriberPageCount = Math.max(1, Math.ceil(subscriberTotal / SUBSCRIBERS_PAGE_SIZE))
  const selectedOffers = selectedOfferKeys
    .map((key) => offers.find((offer) => newsletterOfferKey(offer) === key))
    .filter(Boolean)
  const defaultSubject = newsletterDefaultSubject(selectedOffers)
  const previewSubject = subjectCustomized ? customSubject.trim() : defaultSubject
  const previewSelectionKey = selectedOfferKeys.slice().sort().join('|')
  const visibleOffers = offers.filter((offer) => (
    String(offer.title ?? '').toLocaleLowerCase().includes(offerSearch.trim().toLocaleLowerCase())
  ))

  useEffect(() => {
    let active = true
    async function loadOffers() {
      if (!supabase) {
        setLoading(false)
        setError('Le service de données n’est pas configuré.')
        return
      }
      setLoading(true)
      setError('')
      try {
        const [jobsResult, trainingResult, blogResult, projectsResult] = await Promise.all([
          supabase.from('site_job_offers').select('id,slug,title,locale,image_url,summary').eq('published', true).order('title'),
          supabase.from('site_formations').select('id,slug,title,locale,image_url,summary').eq('published', true).order('title'),
          supabase
            .from('site_blog_posts')
            .select('id,slug,title,locale,hero_image_url,excerpt')
            .eq('published', true)
            .order('published_at', { ascending: false, nullsFirst: false }),
          supabase.from('site_projects').select('id,slug,title,image_url,tag').eq('published', true).order('created_at', { ascending: false }),
        ])
        if (jobsResult.error || trainingResult.error || blogResult.error || projectsResult.error) {
          throw new Error('Published content unavailable.')
        }
        if (active) {
          setOffers([
            ...(jobsResult.data ?? []).map((offer) => ({ ...offer, type: 'job' })),
            ...(trainingResult.data ?? []).map((offer) => ({ ...offer, type: 'training' })),
            ...(blogResult.data ?? []).map((post) => ({ ...post, type: 'blog' })),
            ...(projectsResult.data ?? []).map((project) => ({ ...project, type: 'project', locale: 'fr' })),
          ])
        }
      } catch {
        if (active) setError('Les contenus publiés ne peuvent pas être chargés pour le moment.')
      } finally {
        if (active) setLoading(false)
      }
    }
    loadOffers()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true

    async function loadPreviewDetails() {
      const selectedKeys = previewSelectionKey ? previewSelectionKey.split('|') : []
      const selected = selectedKeys
        .map((key) => offers.find((offer) => newsletterOfferKey(offer) === key))
        .filter(Boolean)
      if (!supabase || !selected.length) {
        setPreviewDetails({})
        setPreviewDetailsLoading(false)
        setPreviewError('')
        return
      }

      setPreviewDetailsLoading(true)
      setPreviewError('')
      try {
        const detailRows = await Promise.all(selected.map(async (offer) => {
          const source = NEWSLETTER_PREVIEW_SOURCES[offer.type]
          const { data, error: detailError } = await supabase
            .from(source.table)
            .select(source.columns)
            .eq('id', offer.id)
            .maybeSingle()
          if (detailError) throw detailError
          if (!data) throw new Error('A selected content item is no longer available.')
          return [newsletterOfferKey(offer), data]
        }))
        if (active) {
          const nextDetails = {}
          detailRows.forEach(([key, details]) => { nextDetails[key] = details })
          setPreviewDetails(nextDetails)
        }
      } catch {
        if (active) {
          setPreviewDetails({})
          setPreviewError('L’aperçu détaillé ne peut pas être chargé. Actualisez la page et vérifiez les contenus sélectionnés.')
        }
      } finally {
        if (active) setPreviewDetailsLoading(false)
      }
    }

    loadPreviewDetails()
    return () => { active = false }
  }, [previewSelectionKey, offers])

  useEffect(() => {
    let active = true

    async function loadSubscribers() {
      if (!supabase) {
        setSubscriberLoading(false)
        setSubscriberError('Le service de données n’est pas configuré.')
        return
      }

      setSubscriberLoading(true)
      setSubscriberError('')
      try {
        const data = await invokeSubscriberAction({
          action: 'list',
          page: String(subscriberPage),
          search: subscriberSearch,
        })
        if (
          !data ||
          !Array.isArray(data.subscribers) ||
          !Number.isInteger(data.total) ||
          data.total < 0
        ) {
          throw new Error('Unexpected newsletter subscriber response.')
        }
        if (active) {
          setSubscribers(data.subscribers)
          setSubscriberTotal(data.total)
        }
      } catch {
        if (active) setSubscriberError('La liste des abonnés ne peut pas être chargée pour le moment.')
      } finally {
        if (active) setSubscriberLoading(false)
      }
    }

    loadSubscribers()
    return () => {
      active = false
    }
  }, [subscriberPage, subscriberSearch, subscriberRefresh])

  function searchSubscribers(event) {
    event.preventDefault()
    setSubscriberPage(1)
    setSubscriberSearch(subscriberSearchInput.trim())
    setSubscriberRefresh((current) => current + 1)
  }

  async function addSubscriber(event) {
    event.preventDefault()
    if (!supabase || !newSubscriberConsent) return

    setSubscriberActionSaving(true)
    setSubscriberActionError('')
    setSubscriberActionSuccess('')
    try {
      const data = await invokeSubscriberAction({
        action: 'add',
        email: newSubscriberEmail.trim(),
        locale: newSubscriberLocale,
        consent: newSubscriberConsent,
      })
      if (!data?.subscriber?.id) throw new Error('La réponse du service est invalide.')

      setSubscriberActionSuccess(`${data.subscriber.email} a été ajouté à la liste.`)
      setNewSubscriberEmail('')
      setNewSubscriberLocale('fr')
      setNewSubscriberConsent(false)
      setSubscriberSearchInput('')
      setSubscriberSearch('')
      setSubscriberPage(1)
      setSubscriberRefresh((current) => current + 1)
    } catch (actionError) {
      setSubscriberActionError(
        actionError instanceof Error ? actionError.message : 'Impossible d’ajouter cet abonné.',
      )
    } finally {
      setSubscriberActionSaving(false)
    }
  }

  async function deleteSubscriber(subscriber) {
    if (!supabase || !window.confirm(`Supprimer définitivement ${subscriber.email} de la liste ?`)) return

    setSubscriberActionSaving(true)
    setDeletingSubscriberId(subscriber.id)
    setSubscriberActionError('')
    setSubscriberActionSuccess('')
    try {
      const data = await invokeSubscriberAction({ action: 'delete', id: subscriber.id })
      if (data?.deleted !== true) {
        throw new Error(
          'La fonction Supabase ne confirme pas la suppression. Redéployez newsletter-admin-subscribers, puis actualisez la page.',
        )
      }

      setSubscriberActionSuccess(`${subscriber.email} a été supprimé de la liste.`)
      if (subscribers.length === 1 && subscriberPage > 1) {
        setSubscriberPage((page) => page - 1)
      } else {
        setSubscriberRefresh((current) => current + 1)
      }
    } catch (actionError) {
      setSubscriberActionError(
        actionError instanceof Error ? actionError.message : 'Impossible de supprimer cet abonné.',
      )
    } finally {
      setSubscriberActionSaving(false)
      setDeletingSubscriberId('')
    }
  }

  async function sendCampaign(event) {
    event.preventDefault()
    if (!selectedOffers.length || !supabase) return
    const subject = subjectCustomized ? customSubject.trim() : ''
    if (
      !window.confirm(
        `Envoyer une newsletter contenant ${selectedOffers.length} contenu(s) à tous les abonnés actifs ?\nObjet : ${subject || defaultSubject}`,
      )
    ) return

    setSending(true)
    setError('')
    setResult('')
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('newsletter-campaign', {
        body: {
          items: selectedOffers.map((offer) => {
            const displayTitle = newsletterDisplayTitle(offer, titleOverrides).trim()
            return {
              type: offer.type,
              id: offer.id,
              ...(displayTitle !== offer.title ? { displayTitle } : {}),
            }
          }),
          ...(subjectCustomized ? { subject } : {}),
        },
      })
      if (invokeError) throw invokeError
      if (!data || typeof data.sent !== 'number' || typeof data.failed !== 'number') {
        throw new Error('Unexpected newsletter response.')
      }
      if (typeof data.error === 'string') {
        if (data.sent > 0) setResult(`${data.sent} e-mail(s) envoyé(s) avant l’interruption.`)
        setError(`La campagne a été interrompue : ${data.error}`)
        return
      }
      setResult(
        `Newsletter (${selectedOffers.length} contenus) envoyée dans un seul message à ${data.sent} abonné(s)${
          data.failed ? `, ${data.failed} échec(s)` : ''
        }.`,
      )
      if (data.failed > 0) {
        const reason = typeof data.failureReason === 'string' ? ` Cause : ${data.failureReason}` : ''
        const brevoAuthError = /Brevo request failed with status 401\b/.test(data.failureReason || '')
        const message = brevoAuthError
          ? 'Brevo rejette la clé API (401). Remplacez BREVO_API_KEY par une clé API v3 active dans les secrets Supabase, puis réessayez.'
          : `Vérifiez la configuration Brevo.${reason}`
        setError(
          data.sent === 0
            ? `Aucun e-mail n’a été envoyé. ${message}`
            : `Certains e-mails n’ont pas été envoyés. ${message}`,
        )
      }
    } catch (campaignError) {
      let serverMessage = ''
      let missingSettings = []
      const response = campaignError?.context
      if (response && typeof response.clone === 'function') {
        try {
          const payload = await response.clone().json()
          serverMessage = typeof payload?.error === 'string' ? payload.error : ''
          missingSettings = Array.isArray(payload?.missing) ? payload.missing : []
        } catch {
          serverMessage = ''
        }
      }
      if (serverMessage === 'Newsletter sending is not configured.' && missingSettings.length) {
        setError(`Configuration manquante dans Supabase : ${missingSettings.join(', ')}.`)
      } else if (serverMessage === 'There are no confirmed subscribers.') {
        setError('Aucun abonné actif n’est disponible pour recevoir la newsletter.')
      } else if (
        serverMessage === 'A selected item is no longer available.' ||
        serverMessage === 'Selected published content could not be loaded.'
      ) {
        setError('Un des contenus sélectionnés n’est plus publié. Actualisez la page et vérifiez votre sélection.')
      } else {
        setError(
          serverMessage
            ? `La campagne a échoué : ${serverMessage}`
            : 'La campagne n’a pas pu être envoyée. Vérifiez les journaux de la fonction newsletter-campaign.',
        )
      }
    } finally {
      setSending(false)
    }
  }

  function toggleNewsletterOffer(offer) {
    const key = newsletterOfferKey(offer)
    setSelectedOfferKeys((selected) => (
      selected.includes(key) ? selected.filter((item) => item !== key) : [...selected, key]
    ))
    setError('')
    setResult('')
  }

  function removeNewsletterOffer(key) {
    setSelectedOfferKeys((selected) => selected.filter((item) => item !== key))
    setError('')
    setResult('')
  }

  function moveNewsletterOffer(key, direction) {
    setSelectedOfferKeys((selected) => {
      const currentIndex = selected.indexOf(key)
      const nextIndex = currentIndex + direction
      if (currentIndex < 0 || nextIndex < 0 || nextIndex >= selected.length) return selected
      const reordered = [...selected]
      const current = reordered[currentIndex]
      reordered[currentIndex] = reordered[nextIndex]
      reordered[nextIndex] = current
      return reordered
    })
    setError('')
    setResult('')
  }

  return (
    <section className="admin-section">
      <div className="admin-section__head newsletter-admin__subscribers-head">
        <div>
          <h2>Abonnés actifs confirmés</h2>
          <p className="admin-muted">
            {subscriberLoading
              ? 'Chargement de la liste…'
              : `${subscriberTotal} abonné${subscriberTotal === 1 ? '' : 's'}${
                  subscriberSearch ? ` correspondant à « ${subscriberSearch} »` : ''
                }`}
          </p>
        </div>
        <button
          type="button"
          className="btn btn--outline"
          onClick={() => setSubscriberRefresh((current) => current + 1)}
          disabled={subscriberLoading}
        >
          {subscriberLoading ? 'Actualisation…' : 'Actualiser'}
        </button>
      </div>
      <form className="newsletter-admin__search" onSubmit={searchSubscribers}>
        <label htmlFor="newsletter-subscriber-search">Rechercher par adresse e-mail</label>
        <div>
          <input
            id="newsletter-subscriber-search"
            type="search"
            value={subscriberSearchInput}
            onChange={(event) => setSubscriberSearchInput(event.target.value)}
            placeholder="nom@exemple.com"
            maxLength={100}
          />
          <button type="submit" className="btn btn--primary" disabled={subscriberLoading}>
            Rechercher
          </button>
        </div>
      </form>
      <form className="newsletter-admin__add" onSubmit={addSubscriber}>
        <h3>Inscrire une adresse e-mail</h3>
        <div className="newsletter-admin__add-fields">
          <label htmlFor="newsletter-new-subscriber-email">
            <span>Adresse e-mail</span>
            <input
              id="newsletter-new-subscriber-email"
              type="email"
              autoComplete="email"
              value={newSubscriberEmail}
              onChange={(event) => setNewSubscriberEmail(event.target.value)}
              maxLength={254}
              required
            />
          </label>
          <label htmlFor="newsletter-new-subscriber-locale">
            <span>Langue des newsletters</span>
            <select
              id="newsletter-new-subscriber-locale"
              value={newSubscriberLocale}
              onChange={(event) => setNewSubscriberLocale(event.target.value)}
            >
              <option value="fr">Français</option>
              <option value="en">English</option>
            </select>
          </label>
        </div>
        <label className="newsletter-admin__consent">
          <input
            type="checkbox"
            checked={newSubscriberConsent}
            onChange={(event) => setNewSubscriberConsent(event.target.checked)}
            required
          />
          <span>Je confirme que cette personne a donné son accord pour recevoir les actualités de GEACO.</span>
        </label>
        <button type="submit" className="btn btn--primary" disabled={subscriberActionSaving}>
          {subscriberActionSaving ? 'Enregistrement…' : 'Inscrire l’adresse'}
        </button>
      </form>
      {subscriberActionError ? (
        <p className="admin-error admin-feedback" role="alert">{subscriberActionError}</p>
      ) : null}
      {subscriberActionSuccess ? (
        <p className="admin-success admin-feedback" role="status">{subscriberActionSuccess}</p>
      ) : null}
      {subscriberError ? (
        <p className="admin-error admin-feedback" role="alert">
          {subscriberError}
        </p>
      ) : null}
      {subscriberLoading ? <p className="admin-muted" role="status">Chargement des abonnés…</p> : null}
      {!subscriberLoading && !subscriberError && subscribers.length === 0 ? (
        <p className="admin-muted">
          {subscriberSearch ? 'Aucun abonné ne correspond à cette recherche.' : 'Aucun abonné actif confirmé.'}
        </p>
      ) : null}
      {!subscriberLoading && !subscriberError && subscribers.length > 0 ? (
        <>
          <div className="newsletter-admin__table-wrap">
            <table className="newsletter-admin__table">
              <thead>
                <tr>
                  <th scope="col">Adresse e-mail</th>
                  <th scope="col">Langue</th>
                  <th scope="col">Confirmation</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {subscribers.map((subscriber) => (
                  <tr key={subscriber.id}>
                    <td>{subscriber.email}</td>
                    <td>{subscriber.locale === 'en' ? 'EN' : 'FR'}</td>
                    <td>{formatConfirmedDate(subscriber.confirmed_at)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn--outline"
                        onClick={() => deleteSubscriber(subscriber)}
                        disabled={subscriberActionSaving}
                      >
                        {deletingSubscriberId === subscriber.id ? 'Suppression…' : 'Supprimer'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="newsletter-admin__pagination">
            <span className="admin-muted">
              Page {subscriberPage} sur {subscriberPageCount}
            </span>
            <div>
              <button
                type="button"
                className="btn btn--outline"
                onClick={() => setSubscriberPage((page) => Math.max(1, page - 1))}
                disabled={subscriberLoading || subscriberPage <= 1}
              >
                Précédent
              </button>
              <button
                type="button"
                className="btn btn--outline"
                onClick={() => setSubscriberPage((page) => Math.min(subscriberPageCount, page + 1))}
                disabled={subscriberLoading || subscriberPage >= subscriberPageCount}
              >
                Suivant
              </button>
            </div>
          </div>
        </>
      ) : null}

      <div className="admin-section__head">
        <h2>Envoyer une newsletter</h2>
      </div>
      <p className="admin-muted">
        Composez un seul e-mail avec des articles, projets, offres et formations. Vous pouvez mélanger les catégories et choisir leur ordre.
        Seuls les abonnés actifs le recevront ; le message inclut un lien de désinscription.
      </p>
      {error ? <p className="admin-error admin-feedback" role="alert">{error}</p> : null}
      {result ? <p className="admin-success admin-feedback" role="status">{result}</p> : null}
      <form className="admin-form newsletter-admin__form" onSubmit={sendCampaign}>
        <div className="newsletter-admin__composer">
          <div className="newsletter-admin__content-picker" aria-busy={loading}>
            <h3>Choisir les contenus</h3>
            <p className="admin-muted">Cochez plusieurs éléments pour les réunir dans le même e-mail.</p>
            <label className="newsletter-admin__content-search">
              <span>Rechercher un contenu</span>
              <input
                type="search"
                value={offerSearch}
                onChange={(event) => setOfferSearch(event.target.value)}
                placeholder="Titre d’un article, projet, emploi…"
                disabled={loading || sending}
              />
            </label>
            {loading ? <p className="admin-muted" role="status">Chargement des contenus publiés…</p> : null}
            {!loading && !offers.length && !error ? (
              <p className="admin-muted">Aucun projet, article ou offre publié à envoyer.</p>
            ) : null}
            {NEWSLETTER_CONTENT_TYPES.map(({ type, label }) => {
              const typeOffers = visibleOffers.filter((offer) => offer.type === type)
              if (!typeOffers.length) return null
              return (
                <fieldset className="newsletter-admin__content-group" key={type} disabled={sending}>
                  <legend>{label} <span>({typeOffers.length})</span></legend>
                  <div className="newsletter-admin__content-options">
                    {typeOffers.map((offer) => {
                      const key = newsletterOfferKey(offer)
                      const image = newsletterOfferImage(offer)
                      return (
                        <label className="newsletter-admin__content-option" key={key}>
                          <input
                            type="checkbox"
                            checked={selectedOfferKeys.includes(key)}
                            onChange={() => toggleNewsletterOffer(offer)}
                          />
                          {image ? <img src={image} alt="" loading="lazy" /> : null}
                          <span>{offer.title}</span>
                          {offer.locale ? <small>{offer.locale.toUpperCase()}</small> : null}
                        </label>
                      )
                    })}
                  </div>
                </fieldset>
              )
            })}
            {!loading && offers.length > 0 && !visibleOffers.length ? (
              <p className="admin-muted">Aucun contenu ne correspond à cette recherche.</p>
            ) : null}
          </div>

          <div className="newsletter-admin__selected">
            <div className="newsletter-admin__selected-head">
              <h3>Ordre du message</h3>
              <div>
                <span>{selectedOffers.length} sélectionné(s)</span>
                {selectedOffers.length ? (
                  <button
                    type="button"
                    className="btn btn--outline"
                    onClick={() => setSelectedOfferKeys([])}
                    disabled={sending}
                  >
                    Tout retirer
                  </button>
                ) : null}
              </div>
            </div>
            {!selectedOffers.length ? (
              <p className="admin-muted">
                Vos contenus apparaîtront ici. Vous pourrez adapter le titre affiché pour chacun ; l’e-mail gardera son lien vers le contenu d’origine.
              </p>
            ) : (
              <ol className="newsletter-admin__selected-list">
                {selectedOffers.map((offer, index) => {
                  const key = newsletterOfferKey(offer)
                  const typeLabel = NEWSLETTER_CONTENT_TYPES.find((item) => item.type === offer.type)?.label
                  const image = newsletterOfferImage(offer)
                  const hasTitleOverride = Object.prototype.hasOwnProperty.call(titleOverrides, key)
                  return (
                    <li key={key}>
                      {image ? <img src={image} alt="" loading="lazy" /> : null}
                      <div className="newsletter-admin__selected-copy">
                        <span>{typeLabel}</span>
                        <label className="newsletter-admin__title-editor">
                          <span>Titre affiché dans le message</span>
                          <input
                            type="text"
                            value={newsletterDisplayTitle(offer, titleOverrides)}
                            onChange={(event) => {
                              setTitleOverrides((current) => ({ ...current, [key]: event.target.value }))
                              setError('')
                              setResult('')
                            }}
                            maxLength={200}
                            required
                            disabled={sending}
                          />
                        </label>
                        {hasTitleOverride ? (
                          <button
                            type="button"
                            className="newsletter-admin__title-reset"
                            onClick={() => {
                              setTitleOverrides((current) => {
                                const next = { ...current }
                                delete next[key]
                                return next
                              })
                            }}
                            disabled={sending}
                          >
                            Reprendre le titre d’origine
                          </button>
                        ) : null}
                      </div>
                      <div className="newsletter-admin__selected-actions">
                        <button
                          type="button"
                          className="btn btn--outline"
                          aria-label={`Monter ${offer.title}`}
                          onClick={() => moveNewsletterOffer(key, -1)}
                          disabled={sending || index === 0}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="btn btn--outline"
                          aria-label={`Descendre ${offer.title}`}
                          onClick={() => moveNewsletterOffer(key, 1)}
                          disabled={sending || index === selectedOffers.length - 1}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="btn btn--outline"
                          onClick={() => removeNewsletterOffer(key)}
                          disabled={sending}
                        >
                          Retirer
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ol>
            )}
          </div>
        </div>
        <div className="newsletter-admin__subject-field">
          <label htmlFor="newsletter-campaign-subject">Objet du message</label>
          <div>
            <input
              id="newsletter-campaign-subject"
              type="text"
              value={subjectCustomized ? customSubject : defaultSubject}
              onChange={(event) => {
                setCustomSubject(event.target.value.replace(/[\r\n]+/g, ' '))
                setSubjectCustomized(true)
                setError('')
                setResult('')
              }}
              maxLength={200}
              required
              disabled={sending}
            />
            <button
              type="button"
              className="btn btn--outline"
              onClick={() => {
                setCustomSubject('')
                setSubjectCustomized(false)
              }}
              disabled={sending || !subjectCustomized}
            >
              Utiliser la suggestion
            </button>
          </div>
          <small>
            La suggestion suit vos contenus. Sans modification, elle est adaptée à la langue du destinataire ; un objet personnalisé sera identique pour tous.
          </small>
        </div>
        <section className="newsletter-admin__preview" aria-label="Aperçu de la newsletter">
          <div className="newsletter-admin__preview-head">
            <div>
              <h3>Aperçu du message reçu</h3>
              <p className="admin-muted">Visualisez la mise en page avant l’envoi.</p>
            </div>
            <div className="newsletter-admin__preview-controls" role="group" aria-label="Format d’aperçu">
              <button
                type="button"
                className="btn btn--outline"
                aria-pressed={previewDevice === 'desktop'}
                onClick={() => setPreviewDevice('desktop')}
              >
                Ordinateur
              </button>
              <button
                type="button"
                className="btn btn--outline"
                aria-pressed={previewDevice === 'mobile'}
                onClick={() => setPreviewDevice('mobile')}
              >
                Téléphone
              </button>
            </div>
          </div>
          {previewError ? <p className="admin-error admin-feedback" role="alert">{previewError}</p> : null}
          {previewDetailsLoading ? <p className="admin-muted" role="status">Mise à jour de l’aperçu…</p> : null}
          <p className="newsletter-admin__preview-subject">
            <strong>Objet du courriel :</strong>{' '}
            {previewSubject}
          </p>
          <div className={`newsletter-admin__preview-stage newsletter-admin__preview-stage--${previewDevice}`}>
            <article className={`newsletter-admin__email newsletter-admin__email--${previewDevice}`}>
              <header className="newsletter-admin__email-header">
                <span className="newsletter-admin__email-brand">GEACO SARL</span>
                <span className="newsletter-admin__email-brand-accent" aria-hidden="true" />
                <h4>Les actualités GEACO</h4>
                <p>
                  {!selectedOffers.length
                    ? 'Sélectionnez les contenus de votre newsletter.'
                    : selectedOffers.length === 1
                    ? 'Découvrez cette actualité GEACO :'
                    : `Découvrez notre sélection de ${selectedOffers.length} actualités :`}
                </p>
              </header>
              {!selectedOffers.length ? (
                <p className="newsletter-admin__email-empty">
                  Sélectionnez un ou plusieurs contenus pour afficher leur aperçu ici.
                </p>
              ) : (
                <div className="newsletter-admin__email-items">
                  {selectedOffers.map((offer) => {
                    const key = newsletterOfferKey(offer)
                    const image = newsletterOfferImage(offer)
                    const summary = newsletterOfferSummary(offer, previewDetails[key])
                    const displayTitle = newsletterDisplayTitle(offer, titleOverrides)
                    return (
                      <article className="newsletter-admin__email-item" key={key}>
                        {image ? <img src={image} alt="" loading="lazy" /> : null}
                        <div className="newsletter-admin__email-item-copy">
                          <span className={`newsletter-admin__email-type newsletter-admin__email-type--${offer.type}`}>
                            {newsletterEmailTypeLabel(offer.type)}
                          </span>
                          <h5>{displayTitle}</h5>
                          {summary ? <p>{summary}</p> : null}
                          <span className="newsletter-admin__email-cta">Lire la suite</span>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
              <footer className="newsletter-admin__email-footer">
                <p className="newsletter-admin__email-system-note">
                  Ce message a été envoyé automatiquement par le système GEACO. Merci de ne pas y répondre.
                </p>
                <div className="newsletter-admin__email-social">
                  <p>Suivez-nous sur :</p>
                  <SocialFollowBlock
                    variant="iconsOnly"
                    navLabel="Réseaux sociaux GEACO"
                    facebookLabel="Suivre GEACO sur Facebook"
                    linkedinLabel="Suivre GEACO sur LinkedIn"
                  />
                </div>
                <span className="newsletter-admin__email-unsubscribe">Se désinscrire</span>
              </footer>
            </article>
          </div>
        </section>
        <button type="submit" className="btn btn--primary" disabled={loading || sending || !selectedOffers.length}>
          {sending ? 'Envoi en cours…' : `Envoyer la newsletter (${selectedOffers.length})`}
        </button>
      </form>
    </section>
  )
}
