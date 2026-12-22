import { useEffect } from 'react'
import { useLocation } from '../lib/routerCompat.jsx'

/** Remonte en haut de page à chaque changement de route (meilleure UX). */
export function ScrollToTop() {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return null
}
