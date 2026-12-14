import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

/**
 * Charge une fiche équipe publiée par slug (n’importe quelle locale, FR en priorité).
 * @param {string} slug
 */
export function useSitePersonnelBySlug(slug, locale = 'fr') {
  const [member, setMember] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    const clean = String(slug || '').trim()
    if (!supabase) {
      setMember(null)
      setLoading(false)
      setError(new Error('Public content is unavailable.'))
      return
    }
    if (!clean) {
      setMember(null)
      setLoading(false)
      setError(null)
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)

    supabase
      .from('site_personnel')
      .select('*')
      .eq('published', true)
      .eq('slug', clean)
      .order('locale', { ascending: true })
      .limit(5)
      .then(({ data, error: qErr }) => {
        if (cancelled) return
        if (qErr) {
          setError(qErr)
          setMember(null)
        } else {
          const rows = data ?? []
          const preferred =
            rows.find((r) => r.locale === (locale === 'en' ? 'en' : 'fr')) ??
            rows.find((r) => r.locale === 'fr') ??
            rows[0] ??
            null
          setError(null)
          setMember(preferred)
        }
        setLoading(false)
      })
      .catch((loadError) => {
        if (cancelled) return
        setError(loadError)
        setMember(null)
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [slug, locale])

  return { member, loading, error }
}
