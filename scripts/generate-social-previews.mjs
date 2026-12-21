import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { loadEnv } from 'vite'

const env = loadEnv('production', process.cwd(), '')
const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL
const supabaseAnonKey = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY
const configuredSiteUrl = String(env.VITE_PUBLIC_SITE_URL || 'https://geacosarl.org').trim()
const siteUrl = new URL(
  /^https?:\/\//i.test(configuredSiteUrl) ? configuredSiteUrl : `https://${configuredSiteUrl}`,
).origin
const outputDirectory = path.resolve('dist')
const defaultImage = new URL('/geaco-logo-transparent.png', siteUrl).href
const pageSize = 1000
const locales = ['fr', 'en']
const staticRoutes = [
  '',
  'a-propos',
  'faq',
  'personnel',
  'galerie',
  'offres',
  'blog',
  'newsletter',
  'domaines',
  'domaines/agriculture',
  'domaines/construction',
  'domaines/wash',
  'projets',
  'projets/agriculture',
  'projets/construction',
  'projets/wash',
  'projets/solution-cafe',
  'formations',
  'partenariats',
  'devis',
  'contact',
  'compte',
  'mentions-legales',
]

const previewTypes = [
  {
    table: 'site_blog_posts',
    path: '/blog',
    imageField: 'hero_image_url',
    select: 'slug,locale,title,excerpt,hero_image_url',
    description: (row) => row.excerpt || row.title,
    title: (row) => row.title,
    type: 'article',
  },
  {
    table: 'site_personnel',
    path: '/personnel',
    imageField: 'photo_url',
    select: 'slug,locale,name,role,focus,bio,photo_url',
    description: (row) => row.role || row.focus || row.bio,
    title: (row) => `${row.name || 'GEACO SARL'} — GEACO SARL`,
    type: 'profile',
  },
  {
    table: 'site_job_offers',
    path: '/offres/emploi',
    imageField: 'image_url',
    select: 'slug,locale,title,summary,image_url',
    description: (row) => row.summary || row.title,
    title: (row) => row.title,
    type: 'article',
  },
  {
    table: 'site_formations',
    path: '/offres/formation',
    imageField: 'image_url',
    select: 'slug,locale,title,summary,image_url',
    description: (row) => row.summary || row.title,
    title: (row) => row.title,
    type: 'article',
  },
  {
    table: 'site_projects',
    path: '/projets',
    imageField: 'image_url',
    select: 'slug,title,tag,description,image_url',
    description: (row) => row.description || row.tag || row.title,
    title: (row) => row.title,
    type: 'article',
  },
]

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function plainText(value) {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300)
}

function getPublicImageUrl(value) {
  if (!value) return defaultImage
  try {
    const url = new URL(value, siteUrl)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : defaultImage
  } catch {
    return defaultImage
  }
}

function canWriteRouteSlug(slug) {
  if (
    typeof slug !== 'string' ||
    !slug.trim() ||
    slug === '.' ||
    slug === '..' ||
    /[/\\\u0000-\u001f\u007f]/.test(slug)
  ) {
    return false
  }
  if (process.platform !== 'win32') return true
  return !/[<>:"|?*]$/.test(slug) && !/[<>:"|?*]/.test(slug) && !/[. ]$/.test(slug)
}

async function fetchPublishedRows(table, select) {
  const rows = []

  for (let offset = 0; ; offset += pageSize) {
    const query = new URLSearchParams({
      select,
      published: 'eq.true',
      order: 'slug.asc',
      limit: String(pageSize),
      offset: String(offset),
    })
    const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/${table}?${query}`, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
      },
    })

    if (!response.ok) {
      throw new Error(`Supabase query for ${table} failed with status ${response.status}.`)
    }

    const batch = await response.json()
    if (!Array.isArray(batch)) {
      throw new Error(`Supabase returned invalid data for ${table}.`)
    }

    rows.push(...batch)
    if (batch.length < pageSize) return rows
  }
}

function previewHtml(template, { title, description, pageUrl, imageUrl, type }) {
  const safeTitle = escapeHtml(title)
  const safeDescription = escapeHtml(description)
  const safePageUrl = escapeHtml(pageUrl)
  const safeImageUrl = escapeHtml(imageUrl)
  const metadata = `
    <link rel="canonical" href="${safePageUrl}">
    <meta property="og:type" content="${type}">
    <meta property="og:title" content="${safeTitle}">
    <meta property="og:description" content="${safeDescription}">
    <meta property="og:url" content="${safePageUrl}">
    <meta property="og:image" content="${safeImageUrl}">
    <meta property="og:image:secure_url" content="${safeImageUrl}">
    <meta property="og:image:alt" content="${safeTitle}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${safeTitle}">
    <meta name="twitter:description" content="${safeDescription}">
    <meta name="twitter:image" content="${safeImageUrl}">`

  return template
    .replace(/<html lang="[^"]*">/i, `<html lang="${pageUrl.includes('/en/') || pageUrl.endsWith('/en') ? 'en' : 'fr'}">`)
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(/<meta\s+name="description"[\s\S]*?>/i, `<meta name="description" content="${safeDescription}">`)
    .replace('</head>', `${metadata}\n  </head>`)
}

function writeSitemap(urls) {
  const entries = [...new Set(urls)]
    .map((url) => `  <url><loc>${escapeHtml(url)}</loc></url>`)
    .join('\n')
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`
  return writeFile(path.join(outputDirectory, 'sitemap.xml'), sitemap)
}

async function writePreviewPages() {
  const template = await readFile(path.join(outputDirectory, 'index.html'), 'utf8')
  const sitemapUrls = locales.flatMap((locale) =>
    staticRoutes.map((route) => new URL(`/${locale}${route ? `/${route}` : ''}`, siteUrl).href),
  )
  let generated = 0

  for (const locale of locales) {
    const rootDirectory = path.resolve(outputDirectory, locale)
    await mkdir(rootDirectory, { recursive: true })
    const pageUrl = new URL(`/${locale}`, siteUrl).href
    await writeFile(
      path.join(rootDirectory, 'index.html'),
      previewHtml(template, {
        title: 'GEACO SARL | Agriculture, Construction & WASH',
        description:
          locale === 'en'
            ? 'GEACO SARL — integrated projects in agriculture, construction and WASH.'
            : 'GEACO SARL — projets intégrés en agriculture, construction et WASH.',
        pageUrl,
        imageUrl: defaultImage,
        type: 'website',
      }),
    )
  }

  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn('Social preview pages were not generated: Supabase public build variables are missing.')
    await writeSitemap(sitemapUrls)
    return
  }

  for (const config of previewTypes) {
    const rows = await fetchPublishedRows(config.table, config.select)
    const bySlug = new Map()
    for (const row of rows) {
      if (!bySlug.has(row.slug)) bySlug.set(row.slug, [])
      bySlug.get(row.slug).push(row)
    }

    for (const [slug, localizedRows] of bySlug) {
      if (!canWriteRouteSlug(slug)) {
        console.warn(`Skipped social preview for ${config.table}: route slug is not a valid filesystem path.`)
        continue
      }
      for (const locale of locales) {
        const row =
          localizedRows.find((candidate) => candidate.locale === locale) ||
          localizedRows.find((candidate) => candidate.locale === 'fr') ||
          localizedRows[0]
        const title = plainText(config.title(row)) || 'GEACO SARL'
        const description = plainText(config.description(row)) || title
        const pagePath = `/${locale}${config.path}/${encodeURIComponent(slug)}`
        const pageUrl = new URL(pagePath, siteUrl).href
        const imageUrl = getPublicImageUrl(row[config.imageField])
        const routeParts = [locale, ...config.path.slice(1).split('/'), slug]
        const pageDirectory = path.resolve(outputDirectory, ...routeParts)
        if (!pageDirectory.startsWith(`${outputDirectory}${path.sep}`)) {
          throw new Error(`Preview path for ${config.table} is outside the build directory.`)
        }
        await mkdir(pageDirectory, { recursive: true })
        await writeFile(
          path.join(pageDirectory, 'index.html'),
          previewHtml(template, { title, description, pageUrl, imageUrl, type: config.type }),
        )
        sitemapUrls.push(pageUrl)
        generated += 1
      }
    }
  }

  await writeSitemap(sitemapUrls)
  console.log(`Generated social preview HTML for ${generated} published content pages.`)
}

await writePreviewPages()
