import { Link, Navigate, useParams } from '../lib/routerCompat.jsx'
import { useI18n } from '../i18n/useI18n'
import { Seo } from '../components/Seo'
import { PageHero } from '../components/PageHero'
import { ContentSkeleton } from '../components/ContentSkeleton'
import { useBlogPost } from '../hooks/useBlogPost'
import { formatNavLabel } from '../lib/formatNavLabel'
import { SocialShareBar } from '../components/SocialShareBar'
import { RichTextContent } from '../components/RichTextContent'
import { publicDataErrorMessage } from '../lib/publicDataMessage'

export function BlogPost() {
  const { slug } = useParams()
  const { t, locale } = useI18n()
  const { row, loading, error: postError } = useBlogPost(slug || '', locale)

  if (!slug) {
    return <Navigate to="/blog" replace />
  }

  if (loading) {
    return (
      <div className="section">
        <div className="container">
          <ContentSkeleton label={t('blog.loading')} count={1} variant="article" />
        </div>
      </div>
    )
  }

  if (postError) {
    return (
      <section className="section">
        <div className="container">
          <p className="admin-error" role="alert">
            {publicDataErrorMessage(postError, t, 'blog.loadError')}
          </p>
          <Link className="btn btn--outline" to="/blog">
            {t('blog.backToList')}
          </Link>
        </div>
      </section>
    )
  }

  if (!row) {
    return <Navigate to="/blog" replace />
  }

  const coverUrl = (() => {
    const url = String(row.hero_image_url ?? '').trim()
    if (!url) return ''
    if (url.startsWith('http') || url.startsWith('/')) return url
    return ''
  })()

  return (
    <>
      <Seo
        title={row.title}
        description={row.excerpt || row.title}
        path={`/blog/${slug}`}
        image={coverUrl}
        type="article"
      />

      <PageHero
        immersive={false}
        className="page-hero--blog-post"
        breadcrumbItems={[
          { href: '/', label: formatNavLabel(t('nav.home'), locale) },
          { href: '/blog', label: t('blog.title') },
          { label: t('blog.articleLabel') },
        ]}
        title={row.title}
        lead={row.excerpt || ''}
      />

      <section className="section blog-post">
        <div className="container blog-post__wrap">
          {row.published_at ? (
            <p className="blog-post__date">
              {new Date(row.published_at).toLocaleDateString(locale === 'en' ? 'en-GB' : 'fr-FR')}
            </p>
          ) : null}

          {coverUrl ? (
            <figure className="blog-post__cover">
              <img
                src={coverUrl}
                alt=""
                loading="eager"
                decoding="async"
              />
            </figure>
          ) : null}

          <RichTextContent value={row.body || ''} />

          <SocialShareBar itemTitle={row.title} shareTitle="sharing.shareArticle" />
          <p style={{ marginTop: '2rem' }}>
            <Link className="btn btn--outline" to="/blog">
              {t('blog.backToList')}
            </Link>
          </p>
        </div>
      </section>
    </>
  )
}
