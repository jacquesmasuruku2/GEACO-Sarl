export function localeFromPath(pathname) {
  const match = String(pathname ?? '').match(/^\/(fr|en)(?:\/|$)/)
  return match?.[1] ?? null
}

export function localeBasename(pathname) {
  const locale = localeFromPath(pathname)
  return locale ? `/${locale}` : ''
}

export function localizedPath(locale, pathname, search = '', hash = '') {
  const pathWithoutLocale = String(pathname ?? '/').replace(/^\/(?:fr|en)(?=\/|$)/, '') || '/'
  const path = pathWithoutLocale === '/' ? '' : pathWithoutLocale
  return `/${locale}${path}${search}${hash}`
}
