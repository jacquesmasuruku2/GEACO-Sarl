import { Seo } from '../components/Seo'
import { PageHero } from '../components/PageHero'
import { NewsletterSignupForm } from '../components/NewsletterSignupForm'
import { useI18n } from '../i18n/useI18n'

export function Newsletter() {
  const { t } = useI18n()

  return (
    <>
      <Seo
        title={t('newsletter.metaTitle')}
        description={t('newsletter.metaDesc')}
        path="/newsletter"
      />
      <PageHero
        immersive={false}
        breadcrumbItems={[
          { href: '/', label: t('nav.home') },
          { label: t('newsletter.pageTitle') },
        ]}
        title={t('newsletter.pageTitle')}
        lead={t('newsletter.pageIntro')}
        className="newsletter-page-hero"
      />
      <section className="section section--muted newsletter-page">
        <div className="container newsletter-page__container">
          <div className="newsletter-page__panel card">
            <p className="section-kicker">GEACO SARL</p>
            <h2>{t('newsletter.title')}</h2>
            <p className="newsletter-page__lead">{t('newsletter.lead')}</p>
            <NewsletterSignupForm idPrefix="newsletter-page" />
          </div>
        </div>
      </section>
    </>
  )
}
