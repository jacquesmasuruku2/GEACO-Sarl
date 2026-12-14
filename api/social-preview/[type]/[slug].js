import process from 'node:process'

const DEFAULT_OG_IMAGE = '/geaco-logo-transparent.png'
const DEFAULT_SITE_URL = 'https://geacosarl.org'

const PREVIEW_TYPES = {
  blog: {
    table: 'site_blog_posts',
    select: 'slug,locale,title,excerpt,hero_image_url',
    path: '/blog',
    imageField: 'hero_image_url',
    description: (row) => row.excerpt || row.title || 'Découvrez les actualités de GEACO SARL.',
    type: 'article',
  },
  personnel: {
    table: 'site_personnel',
    select: 'slug,locale,name,role,focus,bio,photo_url',
    path: '/personnel',
    imageField: 'photo_url',
    title: (row) => `${row.name || 'GEACO SARL'} — GEACO SARL`,
    description: (row) => row.role || row.focus || row.bio || 'Découvrez les membres de l’équipe GEACO SARL.',
    type: 'profile',
  },
  job: {
    table: 'site_job_offers',
    select: 'slug,locale,title,summary,image_url',
    path: '/offres/emploi',
    imageField: 'image_url',
    description: (row) => row.summary || row.title || 'Découvrez les offres d’emploi de GEACO SARL.',
    type: 'article',
  },
  project: {
    table: 'site_projects',
    select: 'slug,title,tag,description,image_url',
    path: '/projets',
    imageField: 'image_url',
    description: (row) => row.description || row.tag || row.title || 'Découvrez les projets de GEACO SARL.',
    type: 'article',
  },
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function getPublicUrl(value, baseUrl) {
  try {
    const url = new URL(value, baseUrl)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

function renderPreview({ title, description, pageUrl, imageUrl, type }) {
  const safeTitle = escapeHtml(title)
  const safeDescription = escapeHtml(description)
  const safePageUrl = escapeHtml(pageUrl)
  const safeImageUrl = escapeHtml(imageUrl)

  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDescription}">
    <link rel="canonical" href="${safePageUrl}">
    <meta property="og:type" content="${type}">
    <meta property="og:title" content="${safeTitle}">
    <meta property="og:description" content="${safeDescription}">
    <meta property="og:url" content="${safePageUrl}">
    <meta property="og:image" content="${safeImageUrl}">
    <meta property="og:image:alt" content="${safeTitle}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${safeTitle}">
    <meta name="twitter:description" content="${safeDescription}">
    <meta name="twitter:image" content="${safeImageUrl}">
  </head>
  <body>
    <main>
      <h1>${safeTitle}</h1>
      <p>${safeDescription}</p>
      <a href="${safePageUrl}">Découvrir GEACO SARL</a>
    </main>
  </body>
</html>`
}

export default async function handler(request, response) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD')
    return response.status(405).send('Method not allowed')
  }

  const type = Array.isArray(request.query.type) ? request.query.type[0] : request.query.type
  const config = PREVIEW_TYPES[type]
  if (!config) return response.status(404).send('Preview not found')

  const slug = Array.isArray(request.query.slug) ? request.query.slug[0] : request.query.slug
  if (!slug || typeof slug !== 'string' || slug.length > 200) {
    return response.status(400).send('Missing or invalid content slug')
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  if (!supabaseUrl || !supabaseAnonKey) {
    console.error('Social preview requires Supabase URL and anon key environment variables.')
    return response.status(500).send('Social preview is not configured')
  }

  let siteUrl
  try {
    const configuredSiteUrl = process.env.VITE_PUBLIC_SITE_URL || DEFAULT_SITE_URL
    siteUrl = new URL(
      /^https?:\/\//i.test(configuredSiteUrl) ? configuredSiteUrl : `https://${configuredSiteUrl}`,
    ).origin
  } catch (error) {
    console.error('Social preview has an invalid VITE_PUBLIC_SITE_URL.', error)
    return response.status(500).send('Social preview is not configured')
  }

  const query = new URLSearchParams({
    select: config.select,
    slug: `eq.${slug}`,
    published: 'eq.true',
    limit: '5',
  })

  let contentResponse
  try {
    contentResponse = await fetch(
      `${supabaseUrl.replace(/\/$/, '')}/rest/v1/${config.table}?${query.toString()}`,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
      },
    )
  } catch (error) {
    console.error(`Social preview could not reach ${config.table}.`, error)
    return response.status(502).send('Unable to load social preview')
  }

  if (!contentResponse.ok) {
    console.error(`Social preview query failed with status ${contentResponse.status}.`)
    return response.status(502).send('Unable to load social preview')
  }

  let rows
  try {
    rows = await contentResponse.json()
  } catch (error) {
    console.error('Social preview received invalid data from Supabase.', error)
    return response.status(502).send('Unable to load social preview')
  }

  const locale = request.query.locale === 'en' ? 'en' : 'fr'
  const row = Array.isArray(rows)
    ? rows.find((item) => item.locale === locale) || rows.find((item) => item.locale === 'fr') || rows[0]
    : null
  if (!row) return response.status(404).send('Published content not found')

  const pageUrl = new URL(`/${locale}${config.path}/${encodeURIComponent(row.slug)}`, siteUrl).href
  const imageUrl =
    getPublicUrl(row[config.imageField] || '', siteUrl) ||
    getPublicUrl(DEFAULT_OG_IMAGE, siteUrl)

  response.setHeader('Content-Type', 'text/html; charset=utf-8')
  response.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=60')
  if (request.method === 'HEAD') return response.status(200).end()

  const title = config.title ? config.title(row) : `${row.title || 'GEACO SARL'} — GEACO SARL`
  return response.status(200).send(
    renderPreview({
      title,
      description: config.description(row),
      pageUrl,
      imageUrl,
      type: config.type,
    }),
  )
}
