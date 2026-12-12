import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export function useSiteGalleryPhotos() {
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
      .from('site_gallery_photos')
      .select('id,title,caption,image_url,album,sort_order,created_at')
      .eq('published', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })
      .then(({ data, error: qErr }) => {
        if (cancelled) return
        if (qErr) {
          setError(qErr)
          setRows([])
        } else {
          setError(null)
          setRows(data ?? [])
        }
        setLoading(false)
      })
      .catch((loadError) => {
        if (cancelled) return
        setError(loadError)
        setRows([])
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  return { rows, loading, error }
}
