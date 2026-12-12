function isNetworkError(error) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true

  const details = [error?.name, error?.message, error?.cause?.name, error?.cause?.message]
    .filter(Boolean)
    .join(' ')

  return /failed to fetch|fetch failed|networkerror|network request failed|load failed|err_internet_disconnected|err_network|connection (?:timed out|reset|refused|lost)/i.test(
    details,
  )
}

export function publicDataErrorMessage(error, t, fallbackKey) {
  return isNetworkError(error)
    ? t('common.noInternet')
    : fallbackKey
      ? t(fallbackKey)
      : t('common.contentUnavailable')
}
