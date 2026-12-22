import { Link } from '../lib/routerCompat.jsx'
import { useI18n } from '../i18n/useI18n'

export function OffersCategoryNavigation({ active }) {
  const { t } = useI18n()

  return (
    <nav className="offers-switcher" aria-label={t('offers.categoryNavigation')}>
      <Link to="/offres/emploi" aria-current={active === 'jobs' ? 'page' : undefined}>
        <span>{t('offers.jobsTitle')}</span>
        <span aria-hidden="true">→</span>
      </Link>
      <Link to="/offres/formation" aria-current={active === 'training' ? 'page' : undefined}>
        <span>{t('offers.trainingsTitle')}</span>
        <span aria-hidden="true">→</span>
      </Link>
    </nav>
  )
}
