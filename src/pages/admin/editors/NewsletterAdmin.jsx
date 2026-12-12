import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'

export function NewsletterAdmin() {
  const [offers, setOffers] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState('')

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
