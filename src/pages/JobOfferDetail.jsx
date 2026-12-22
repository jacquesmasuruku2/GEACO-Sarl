import { Link, Navigate, useParams } from '../lib/routerCompat.jsx'
import { PageHero } from '../components/PageHero'
import { ContentSkeleton } from '../components/ContentSkeleton'
import { JobApplicationForm } from '../components/JobApplicationForm'
import { RichTextContent } from '../components/RichTextContent'
import { Seo } from '../components/Seo'
import { SocialShareBar } from '../components/SocialShareBar'
import { useSiteJobOffer } from '../hooks/useSiteJobOffers'
import { useI18n } from '../i18n/useI18n'
import { normalizeExternalUrl } from '../lib/externalUrl'
import { formatJobOfferDate, jobOfferPath } from '../lib/jobOfferDisplay'
import { publicDataErrorMessage } from '../lib/publicDataMessage'

export function JobOfferDetail() {
  const { slug } = useParams()
  const { t, locale } = useI18n()
  const { row, loading, error } = useSiteJobOffer(slug || '', locale)

  if (loading) {
    return (
      <section className="section">
        <div className="container">
          <ContentSkeleton label={t('offers.jobsLoading')} count={1} variant="article" />
        </div>
      </section>
    )
  }

  if (error) {
    return (
      <section className="section">
        <div className="container">
          <p className="admin-error" role="alert">
            {publicDataErrorMessage(error, t, 'offers.jobsError')}
          </p>
          <p>
            <Link to="/offres/emploi">{t('offers.jobsTitle')}</Link>
          </p>
        </div>
      </section>
    )
  }

  if (!row) return <Navigate to="/offres/emploi" replace />

  const cover = String(row.image_url ?? '').trim()
  const pdfUrl = normalizeExternalUrl(row.attachment_url)
  const path = jobOfferPath(row.slug)
  const deadline = formatJobOfferDate(row.closes_on, locale)

  return (
    <>
      <Seo
        title={`${row.title} — GEACO SARL`}
        description={row.summary || t('offers.metaDesc')}
        path={path}
        image={cover}
        type="article"
      />

      <article className="job-offer-article">
        {cover ? (
          <div className="job-offer-article__hero">
            <img src={cover} alt="" />
          </div>
        ) : null}
        <div className="container job-offer-article__inner">
          <nav className="breadcrumb job-offer-article__breadcrumb" aria-label="Fil d’Ariane">
            <Link to="/">{t('nav.home')}</Link>
            <span className="breadcrumb__sep">›</span>
            <Link to="/offres/emploi">{t('offers.jobsTitle')}</Link>
            <span className="breadcrumb__sep">›</span>
            <span aria-current="page">{row.title}</span>
          </nav>

          <header className="job-offer-article__header">
            <p className="job-offer-article__eyebrow">{t('offers.jobsTitle')}</p>
            <h1>{row.title}</h1>
            {row.summary ? <p className="job-offer-article__summary">{row.summary}</p> : null}
            <ul className="job-offer-article__meta">
                {row.location ? (
                  <li>{t('offers.workLocation')}: {row.location}</li>
                ) : null}
                {row.competency_domain ? (
                  <li>{t('offers.competencyDomain')}: {row.competency_domain}</li>
                ) : null}
                {row.required_experience ? (
                  <li>{t('offers.requiredExperience')}: {row.required_experience}</li>
                ) : null}
              {row.employment_type ? <li>{row.employment_type}</li> : null}
              {deadline ? <li>{t('offers.deadline')}: {deadline}</li> : null}
            </ul>
          </header>

          <SocialShareBar
            itemTitle={row.title}
            shareTitle="sharing.shareJob"
            className="social-share--detail"
          />

          {row.description ? (
            <div className="job-offer-article__body">
              <RichTextContent value={row.description} />
            </div>
          ) : (
            <p className="form-note">{t('offers.jobNoDescription')}</p>
          )}

          <section className="job-application__section" id="candidature">
            <JobApplicationForm offer={row} />
          </section>

          <footer className="job-offer-article__footer">
            {pdfUrl ? (
              <a className="btn btn--primary" href={pdfUrl} target="_blank" rel="noreferrer noopener">
                {t('offers.downloadPdf')}
              </a>
            ) : null}
            <Link className="btn btn--outline" to="/offres/emploi">
              {t('offers.backToOffers')}
            </Link>
          </footer>
        </div>
      </article>
    </>
  )
}
