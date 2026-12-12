import { Link } from 'react-router-dom'
import { PageHero } from '../components/PageHero'
import { ContentSkeleton } from '../components/ContentSkeleton'
import { Seo } from '../components/Seo'
import { useI18n } from '../i18n/useI18n'
import { formatFormationDate, formationPath, formationStatusLabel, resolveFormationRegistrationStatus } from '../lib/formationDisplay'
import { formatJobOfferDate, jobOfferPath } from '../lib/jobOfferDisplay'
import { useSiteFormations } from '../hooks/useSiteFormations'
import { useSiteJobOffers } from '../hooks/useSiteJobOffers'
import { publicDataErrorMessage } from '../lib/publicDataMessage'

export function Offers() {
  const { t, locale } = useI18n()
  const {
    rows: jobOffers,
    loading: jobsLoading,
    error: jobsError,
  } = useSiteJobOffers(locale)
  const {
    rows: formations,
    loading: formationsLoading,
    error: formationsError,
  } = useSiteFormations(locale)

  return (
    <>
      <Seo title={t('offers.metaTitle')} description={t('offers.metaDesc')} path="/offres" />

      <PageHero
        breadcrumbItems={[
          { href: '/', label: t('nav.home') },
          { label: t('nav.offers') },
        ]}
        title={t('offers.title')}
        lead={t('offers.lead')}
        heroImage="https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&w=1800&q=80"
      />

      <section className="section offers-page">
        <div className="container offers-page__wrap">
          <nav className="offers-switcher" aria-label={t('offers.categoryNavigation')}>
            <a href="#job-offers">
              <span>{t('offers.jobsTitle')}</span>
              <span aria-hidden="true">↓</span>
            </a>
            <a href="#training-offers">
              <span>{t('offers.trainingsTitle')}</span>
              <span aria-hidden="true">↓</span>
            </a>
          </nav>

          <section className="offers-section" id="job-offers" aria-labelledby="job-offers-title">
            <header className="offers-section__head">
              <h2 id="job-offers-title">{t('offers.jobsTitle')}</h2>
              <p>{t('offers.jobsLead')}</p>
            </header>

            {jobsLoading ? <ContentSkeleton label={t('offers.jobsLoading')} /> : null}
            {jobsError ? (
              <p className="offers-state" role="alert">
                {publicDataErrorMessage(jobsError, t, 'offers.jobsError')}
              </p>
            ) : null}
            {!jobsLoading && !jobsError && jobOffers.length === 0 ? (
              <p className="offers-state">{t('offers.jobsEmpty')}</p>
            ) : null}
            {!jobsLoading && !jobsError && jobOffers.length ? (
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

          <section
            className="offers-section offers-section--trainings"
            id="training-offers"
            aria-labelledby="training-offers-title"
          >
            <header className="offers-section__head">
              <h2 id="training-offers-title">{t('offers.trainingsTitle')}</h2>
              <p>{t('offers.trainingsLead')}</p>
            </header>

            {formationsLoading ? <ContentSkeleton label={t('formations.loading')} /> : null}
            {formationsError ? (
              <p className="offers-state" role="alert">
                {publicDataErrorMessage(formationsError, t, 'formations.loadError')}
              </p>
            ) : null}
            {!formationsLoading && !formationsError && formations.length === 0 ? (
              <p className="offers-state">{t('formations.empty')}</p>
            ) : null}
            {!formationsLoading && !formationsError && formations.length ? (
              <div className="offers-grid">
                {formations.map((formation) => {
                  const href = formationPath(formation.slug)
                  const status = resolveFormationRegistrationStatus(formation)
                  const start = formatFormationDate(formation.starts_on, locale)
                  const end = formatFormationDate(formation.ends_on, locale)
                  return (
                    <article className="offer-card" key={formation.id}>
                      {formation.image_url ? (
                        <Link className="offer-card__media" to={href} aria-label={formation.title}>
                          <img src={formation.image_url} alt="" loading="lazy" decoding="async" />
                        </Link>
                      ) : null}
                      <div className="offer-card__body">
                        <span className={`offer-card__category offer-card__category--${status}`}>
                          {formationStatusLabel(status, t)}
                        </span>
                        <h3>
                          <Link to={href}>{formation.title}</Link>
                        </h3>
                        {formation.summary ? <p className="offer-card__summary">{formation.summary}</p> : null}
                        <ul className="offer-card__meta">
                          {formation.location ? <li>{formation.location}</li> : null}
                          {start ? <li>{end && end !== start ? `${start} — ${end}` : start}</li> : null}
                          {formation.duration_label ? <li>{formation.duration_label}</li> : null}
                        </ul>
                        <Link className="offer-card__link" to={href}>
                          {t('formations.readOffer')}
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
