import { useId, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useI18n } from '../i18n/useI18n'

function IconWhatsApp() {
  return (
    <svg className="social-share__icon" viewBox="0 0 24 24" aria-hidden="true" width="20" height="20">
      <path
        fill="currentColor"
        d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"
      />
    </svg>
  )
}

function IconFacebook() {
  return (
    <svg className="social-share__icon" viewBox="0 0 24 24" aria-hidden="true" width="20" height="20">
      <path
        fill="currentColor"
        d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 1.043.028 1.68.062V8.254h-1.147c-2.862 0-3.639 1.45-3.639 4.69V12.04h4.647l-.619 3.667h-4.028v7.98H9.101z"
      />
    </svg>
  )
}

function IconLinkedIn() {
  return (
    <svg className="social-share__icon" viewBox="0 0 24 24" aria-hidden="true" width="20" height="20">
      <path
        fill="currentColor"
        d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"
      />
    </svg>
  )
}

/**
 * Liens de partage natifs (WhatsApp, Facebook, LinkedIn) pour la page courante.
 */
export function SocialShareBar({ itemTitle, shareTitle, className = '' }) {
  const { t } = useI18n()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const actionsId = useId()

  const pageUrl = useMemo(() => {
    if (typeof window === 'undefined') return ''
    return `${window.location.origin}${pathname}`
  }, [pathname])

  const links = useMemo(() => {
    if (!pageUrl) return { wa: '', fb: '', li: '' }
    const text = `${itemTitle}\n${pageUrl}`
    return {
      wa: `https://wa.me/?text=${encodeURIComponent(text)}`,
      fb: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(pageUrl)}`,
      li: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(pageUrl)}`,
    }
  }, [itemTitle, pageUrl])

  if (!pageUrl) return null

  return (
    <section className={`social-share ${className}`.trim()} aria-label={t(shareTitle)}>
      <div className="social-share__inner">
        <button
          type="button"
          className="social-share__toggle"
          aria-expanded={open}
          aria-controls={actionsId}
          onClick={() => setOpen((current) => !current)}
        >
          {t('sharing.show')}
        </button>
        {open ? (
          <div className="social-share__actions" id={actionsId}>
            <a
              className="social-share__btn social-share__btn--whatsapp"
              href={links.wa}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('sharing.whatsapp')}
              title={t('sharing.whatsapp')}
            >
              <IconWhatsApp />
            </a>
            <a
              className="social-share__btn social-share__btn--facebook"
              href={links.fb}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('sharing.facebook')}
              title={t('sharing.facebook')}
            >
              <IconFacebook />
            </a>
            <a
              className="social-share__btn social-share__btn--linkedin"
              href={links.li}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('sharing.linkedin')}
              title={t('sharing.linkedin')}
            >
              <IconLinkedIn />
            </a>
          </div>
        ) : null}
      </div>
    </section>
  )
}
