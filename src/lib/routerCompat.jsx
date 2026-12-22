import { useCallback, useEffect, useMemo } from 'react'
import {
  Link as WouterLink,
  useLocation as useWouterLocation,
  useParams as useWouterParams,
  useRouter as useWouterRouter,
  useSearch as useWouterSearch,
} from 'wouter'

/* eslint-disable react-refresh/only-export-components */

export function Link({ to, ...props }) {
  const router = useWouterRouter()
  const href = String(to ?? '/')
  if ((props.target && props.target !== '_self') || props.download || props.reloadDocument) {
    const external = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)
    const routedHref = external ? href : `${router.base}${href.startsWith('/') ? href : `/${href}`}`
    return <a href={routedHref} {...props} />
  }
  return <WouterLink href={to} {...props} />
}

export function NavLink({ to, end = false, className, ...props }) {
  const [path] = useWouterLocation()
  const currentPath = String(path ?? '/').split(/[?#]/, 1)[0] || '/'
  const targetPath = String(to ?? '/').split(/[?#]/, 1)[0] || '/'
  const exact = end || targetPath === '/'
  const active = exact
    ? currentPath === targetPath
    : currentPath === targetPath || currentPath.startsWith(`${targetPath.replace(/\/$/, '')}/`)
  const resolvedClassName =
    typeof className === 'function' ? className({ isActive: active, isPending: false }) : className

  return <Link to={to} className={resolvedClassName} aria-current={active ? 'page' : undefined} {...props} />
}

export function useLocation() {
  const [path] = useWouterLocation()
  const search = useWouterSearch()
  const pathname = String(path ?? '/').split(/[?#]/, 1)[0] || '/'

  return useMemo(
    () => ({
      pathname,
      search: typeof window === 'undefined' ? search : window.location.search,
      hash: typeof window === 'undefined' ? '' : window.location.hash,
      state: typeof window === 'undefined' ? null : window.history.state,
    }),
    [pathname, search],
  )
}

export function useNavigate() {
  const [, navigate] = useWouterLocation()

  return useCallback(
    (to, options = {}) => {
      if (typeof to === 'number') {
        window.history.go(to)
        return
      }

      navigate(to, { replace: Boolean(options.replace), state: options.state ?? null })
    },
    [navigate],
  )
}

export function useParams() {
  return useWouterParams()
}

export function useSearchParams() {
  const location = useLocation()
  const navigate = useNavigate()
  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search])

  const setSearchParams = useCallback(
    (nextInit, options = {}) => {
      const current = new URLSearchParams(location.search)
      const resolved = typeof nextInit === 'function' ? nextInit(current) : nextInit
      const nextParams =
        resolved instanceof URLSearchParams ? resolved : new URLSearchParams(resolved)
      const query = nextParams.toString()
      navigate(`${location.pathname}${query ? `?${query}` : ''}${location.hash}`, options)
    },
    [location.hash, location.pathname, location.search, navigate],
  )

  return [searchParams, setSearchParams]
}

export function Navigate({ to, replace = false, state }) {
  const navigate = useNavigate()

  useEffect(() => {
    navigate(to, { replace, state })
  }, [navigate, replace, state, to])

  return null
}
