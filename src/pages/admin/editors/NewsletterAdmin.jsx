import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'

const SUBSCRIBERS_PAGE_SIZE = 50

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
  const [selectedId, setSelectedId] = useState('')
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
        const [jobsResult, trainingResult] = await Promise.all([
          supabase.from('site_job_offers').select('id,title,locale').eq('published', true).order('title'),
          supabase.from('site_formations').select('id,title,locale').eq('published', true).order('title'),
        ])
        if (jobsResult.error || trainingResult.error) throw new Error('Offers unavailable.')
        if (active) {
          setOffers([
            ...(jobsResult.data ?? []).map((offer) => ({ ...offer, type: 'job' })),
            ...(trainingResult.data ?? []).map((offer) => ({ ...offer, type: 'training' })),
          ])
        }
      } catch {
        if (active) setError('Les offres publiées ne peuvent pas être chargées pour le moment.')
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
    const offer = offers.find((item) => item.id === selectedId)
    if (!offer || !supabase) return
    const kind = offer.type === 'job' ? 'offre d’emploi' : 'offre de formation'
    if (!window.confirm(`Envoyer « ${offer.title} » comme ${kind} à tous les abonnés confirmés ?`)) return

    setSending(true)
    setError('')
    setResult('')
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('newsletter-campaign', {
        body: { type: offer.type, id: offer.id },
      })
      if (invokeError) throw invokeError
      if (!data || typeof data.sent !== 'number' || typeof data.failed !== 'number') {
        throw new Error('Unexpected newsletter response.')
      }
      setResult(`${data.sent} envoi(s) réussi(s)${data.failed ? `, ${data.failed} échec(s)` : ''}.`)
    } catch {
      setError('La campagne n’a pas pu être envoyée. Vérifiez la configuration du service et réessayez.')
    } finally {
      setSending(false)
    }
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
        <h2>Envoyer une offre aux abonnés</h2>
      </div>
      <p className="admin-muted">
        Seules les personnes ayant donné leur accord recevront l’e-mail. Le message inclut un lien de désinscription.
      </p>
      {error ? <p className="admin-error admin-feedback" role="alert">{error}</p> : null}
      {result ? <p className="admin-success admin-feedback" role="status">{result}</p> : null}
      <form className="admin-form newsletter-admin__form" onSubmit={sendCampaign}>
        <label htmlFor="newsletter-offer">Offre publiée</label>
        <select
          id="newsletter-offer"
          value={selectedId}
          onChange={(event) => { setSelectedId(event.target.value); setResult('') }}
          disabled={loading || sending || !offers.length}
          required
        >
          <option value="">{loading ? 'Chargement des offres…' : 'Choisir une offre'}</option>
          {offers.map((offer) => (
            <option value={offer.id} key={`${offer.type}-${offer.id}`}>
              {offer.type === 'job' ? 'Emploi' : 'Formation'} · {offer.title} ({offer.locale.toUpperCase()})
            </option>
          ))}
        </select>
        {!loading && !offers.length && !error ? <p className="admin-muted">Aucune offre publiée à envoyer.</p> : null}
        <button type="submit" className="btn btn--primary" disabled={loading || sending || !selectedId}>
          {sending ? 'Envoi en cours…' : 'Envoyer la campagne'}
        </button>
      </form>
    </section>
  )
}
