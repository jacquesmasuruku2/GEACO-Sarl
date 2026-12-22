import { Link } from '../lib/routerCompat.jsx'
import { ContentSkeleton } from '../components/ContentSkeleton'
import { OffersCategoryNavigation } from '../components/OffersCategoryNavigation'
import { PageHero } from '../components/PageHero'
import { Seo } from '../components/Seo'
import { useSiteJobOffers } from '../hooks/useSiteJobOffers'
import { useI18n } from '../i18n/useI18n'
import { publicDataErrorMessage } from '../lib/publicDataMessage'
import { formatJobOfferDate, jobOfferPath } from '../lib/jobOfferDisplay'

export function JobOffers() {
  const { t, locale } = useI18n()
  const { rows: jobOffers, loading, error } = useSiteJobOffers(locale)

  return (
    <>
      <Seo
        title={`${t('offers.jobsTitle')} — GEACO SARL`}
        description={t('offers.jobsLead')}
        path="/offres/emploi"
      />

      <PageHero
        breadcrumbItems={[{ href: '/', label: t('nav.home') }, { label: t('offers.jobsTitle') }]}
        title={t('offers.jobsTitle')}
        lead={t('offers.jobsLead')}
        heroImage="https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&w=1800&q=80"
      />

      <section className="section offers-page">
        <div className="container offers-page__wrap">
          <OffersCategoryNavigation active="jobs" />

          <section className="offers-section" aria-labelledby="job-offers-title">
            <header className="offers-section__head">
              <h2 id="job-offers-title">{t('offers.jobsTitle')}</h2>
              <p>{t('offers.jobsLead')}</p>
            </header>

            {loading ? <ContentSkeleton label={t('offers.jobsLoading')} /> : null}
            {error ? (
              <p className="offers-state" role="alert">
                {publicDataErrorMessage(error, t, 'offers.jobsError')}
              </p>
            ) : null}
            {!loading && !error && jobOffers.length === 0 ? (
              <p className="offers-state">{t('offers.jobsEmpty')}</p>
            ) : null}
            {!loading && !error && jobOffers.length ? (
              <div className="offers-grid">
                {jobOffers.map((offer) => {
                  const href = jobOfferPath(offer.slug)
                  const deadline = formatJobOfferDate(offer.closes_on, locale)
                  return (
                    <article className="offer-card" key={offer.id}>
                      {offer.image_url ? (
                        <Link className="offer-card__media" to={href} aria-label={offer.title}>
                          <img src={offer.image_url} alt="" loading="lazy" decoding="async" />
                        </Link>
                      ) : null}
                      <div className="offer-card__body">
                        <span className="offer-card__category">{t('offers.jobsTitle')}</span>
                        <h3>
                          <Link to={href}>{offer.title}</Link>
                        </h3>
                        {offer.summary ? <p className="offer-card__summary">{offer.summary}</p> : null}
                        <ul className="offer-card__meta">
                          {offer.location ? (
                            <li>{t('offers.workLocation')}: {offer.location}</li>
                          ) : null}
                          {offer.competency_domain ? (
                            <li>{t('offers.competencyDomain')}: {offer.competency_domain}</li>
                          ) : null}
                          {offer.required_experience ? (
                            <li>{t('offers.requiredExperience')}: {offer.required_experience}</li>
                          ) : null}
                          {offer.employment_type ? <li>{offer.employment_type}</li> : null}
                          {deadline ? <li>{t('offers.deadline')}: {deadline}</li> : null}
                        </ul>
                        <Link className="offer-card__link" to={href}>
                          {t('offers.readJob')}
                        </Link>
                      </div>
                    </article>
                  )
                })}
              </div>
            ) : null}
          </section>
        </div>
      </section>
    </>
  )
}
