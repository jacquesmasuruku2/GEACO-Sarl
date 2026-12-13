import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'

const SUBSCRIBERS_PAGE_SIZE = 50

function formatConfirmedDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(date)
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
        const { data, error: invokeError } = await supabase.functions.invoke(
          'newsletter-admin-subscribers',
          {
            body: {
              page: String(subscriberPage),
              search: subscriberSearch,
            },
          },
        )
        if (invokeError) throw invokeError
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
                </tr>
              </thead>
              <tbody>
                {subscribers.map((subscriber) => (
                  <tr key={subscriber.id}>
                    <td>{subscriber.email}</td>
                    <td>{subscriber.locale === 'en' ? 'EN' : 'FR'}</td>
                    <td>{formatConfirmedDate(subscriber.confirmed_at)}</td>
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
        Seules les personnes ayant confirmé leur inscription recevront l’e-mail. Le message inclut un lien de désinscription.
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
