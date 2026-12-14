import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

/**
 * @param {string} slug
 * @param {string} locale 'fr' | 'en'
 */
export function useBlogPost(slug, locale) {
  const [row, setRow] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!supabase) {
      setRow(null)
      setLoading(false)
      setError(new Error('Public content is unavailable.'))
      return
    }
    if (!slug) {
      setRow(null)
      setLoading(false)
      setError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    async function loadPost() {
      const requestedLocale = locale === 'en' ? 'en' : 'fr'
      const { data, error: queryError } = await supabase
        .from('site_blog_posts')
        .select('*')
        .eq('slug', slug)
        .eq('locale', requestedLocale)
        .eq('published', true)
        .maybeSingle()
      if (queryError) throw queryError
      if (data || requestedLocale === 'fr') return data

      const { data: fallback, error: fallbackError } = await supabase
        .from('site_blog_posts')
        .select('*')
        .eq('slug', slug)
        .eq('locale', 'fr')
        .eq('published', true)
        .maybeSingle()
      if (fallbackError) throw fallbackError
      return fallback
    }

    loadPost()
      .then((data) => {
        if (cancelled) return
        setError(null)
        setRow(data)
        setLoading(false)
      })
      .catch((loadError) => {
        if (cancelled) return
        setError(loadError)
        setRow(null)
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [slug, locale])

  return { row, loading, error }
}
