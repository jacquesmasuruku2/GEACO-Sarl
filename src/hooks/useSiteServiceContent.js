import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

/**
 * @param {string} serviceKey agronomie | civil | hydro | solution_cafe
 */
export function useSiteServiceContent(serviceKey) {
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
    if (!serviceKey) {
      setRow(null)
      setLoading(false)
      setError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    supabase
      .from('site_service_content')
      .select('*')
      .eq('service_key', serviceKey)
      .maybeSingle()
      .then(({ data, error: qErr }) => {
        if (cancelled) return
        if (qErr) {
          setError(qErr)
          setRow(null)
        } else {
          setError(null)
          setRow(data)
        }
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
  }, [serviceKey])

  return { row, loading, error }
}
