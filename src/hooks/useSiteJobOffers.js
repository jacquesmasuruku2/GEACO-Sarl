import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const JOB_OFFER_SELECT =
  'id,slug,locale,title,summary,description,location,competency_domain,required_experience,employment_type,closes_on,image_url,attachment_url,sort_order,created_at'

/**
 * Offres d'emploi publiées pour la page publique /offres/emploi.
 * @param {string} locale
 */
export function useSiteJobOffers(locale = 'fr') {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!supabase) {
      setRows([])
      setLoading(false)
      setError(new Error('Public content is unavailable.'))
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)
    supabase
      .from('site_job_offers')
      .select(JOB_OFFER_SELECT)
      .eq('published', true)
      .eq('locale', locale === 'en' ? 'en' : 'fr')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })
      .then(({ data, error: queryError }) => {
        if (cancelled) return
        if (queryError) {
          setRows([])
          setError(queryError)
        } else {
          setRows(data ?? [])
        }
        setLoading(false)
      })
      .catch((loadError) => {
        if (cancelled) return
        setRows([])
        setError(loadError)
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [locale])

  return { rows, loading, error }
}

/**
 * Une offre d'emploi publiée par slug (page partageable /offres/emploi/:slug).
 * @param {string} slug
 * @param {string} locale
 */
export function useSiteJobOffer(slug, locale = 'fr') {
  const [row, setRow] = useState(null)
  const [loading, setLoading] = useState(Boolean(slug))
  const [error, setError] = useState(null)

  useEffect(() => {
    const cleanSlug = String(slug ?? '').trim()
    if (!supabase) {
      setRow(null)
      setLoading(false)
      setError(new Error('Public content is unavailable.'))
      return
    }
    if (!cleanSlug) {
      setRow(null)
      setLoading(false)
      setError(null)
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)
    supabase
      .from('site_job_offers')
      .select(JOB_OFFER_SELECT)
      .eq('published', true)
      .eq('locale', locale === 'en' ? 'en' : 'fr')
      .eq('slug', cleanSlug)
      .maybeSingle()
      .then(({ data, error: queryError }) => {
        if (cancelled) return
        if (queryError) {
          setRow(null)
          setError(queryError)
        } else {
          setRow(data ?? null)
        }
        setLoading(false)
      })
      .catch((loadError) => {
        if (cancelled) return
        setRow(null)
        setError(loadError)
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [slug, locale])

  return { row, loading, error }
}
