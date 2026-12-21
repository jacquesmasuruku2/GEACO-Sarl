export function jobOfferPath(slug) {
  const cleanSlug = String(slug ?? '').trim()
  return cleanSlug ? `/offres/emploi/${encodeURIComponent(cleanSlug)}` : '/offres/emploi'
}

export function formatJobOfferDate(value, locale = 'fr') {
  if (!value) return ''
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return ''

  return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'fr-FR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date)
}
