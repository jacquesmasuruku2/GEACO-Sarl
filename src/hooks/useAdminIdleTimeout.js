import { useEffect, useRef } from 'react'
import { useNavigate } from '../lib/routerCompat.jsx'
import { supabase } from '../lib/supabase'

/** Inactivité admin au premier plan : 8 min, hors périodes en arrière-plan. */
export const ADMIN_IDLE_TIMEOUT_MS = 8 * 60 * 1000

const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click']

/**
 * Déconnecte l’admin après une période sans interaction et redirige vers /login.
 * @param {{ enabled?: boolean }} options
 */
export function useAdminIdleTimeout({ enabled = true } = {}) {
  const navigate = useNavigate()
  const lastActivityRef = useRef(0)
  const timerRef = useRef(null)
  const loggingOutRef = useRef(false)

  useEffect(() => {
    if (!enabled || !supabase) return undefined

    async function logoutForIdle() {
      if (loggingOutRef.current) return
      loggingOutRef.current = true
      try {
        await supabase.auth.signOut()
      } catch {
        // ignore
      }
      navigate('/my-account-login', { replace: true, state: { reason: 'idle' } })
    }

    function clearTimer() {
      if (timerRef.current != null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }

    function isPageActive() {
      return document.visibilityState === 'visible' && document.hasFocus()
    }

    function schedule() {
      clearTimer()
      if (!isPageActive()) return
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        if (!isPageActive()) return
        const idleFor = Date.now() - lastActivityRef.current
        if (idleFor >= ADMIN_IDLE_TIMEOUT_MS) {
          logoutForIdle()
          return
        }
        schedule()
      }, Math.max(1000, ADMIN_IDLE_TIMEOUT_MS - (Date.now() - lastActivityRef.current)))
    }

    function markActivity() {
      if (!isPageActive()) return
      lastActivityRef.current = Date.now()
      schedule()
    }

    function resumeTimer() {
      if (!isPageActive()) {
        clearTimer()
        return
      }
      lastActivityRef.current = Date.now()
      schedule()
    }

    function pauseTimer() {
      clearTimer()
    }

    function onVisibilityChange() {
      if (document.visibilityState === 'visible') resumeTimer()
      else pauseTimer()
    }

    markActivity()
    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, markActivity, { passive: true })
    }
    window.addEventListener('focus', resumeTimer)
    window.addEventListener('blur', pauseTimer)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      clearTimer()
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, markActivity)
      }
      window.removeEventListener('focus', resumeTimer)
      window.removeEventListener('blur', pauseTimer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [enabled, navigate])
}
