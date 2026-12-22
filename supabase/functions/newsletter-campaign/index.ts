import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  escapeHtml,
  hmac,
  isAllowedOrigin,
  jsonResponse,
  preflightResponse,
  sendBrevoEmail,
} from '../_shared/http.ts'

function siteUrl() {
  return (Deno.env.get('SITE_URL') ?? '').replace(/\/+$/, '')
}

function plainText(value: unknown) {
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
}

function publicImageUrl(value: unknown) {
  const imagePath = typeof value === 'string' ? value.trim() : ''
  if (!imagePath) return ''
  try {
    const imageUrl = new URL(imagePath, `${siteUrl()}/`)
    return imageUrl.protocol === 'https:' ? imageUrl.href : ''
  } catch {
    return ''
  }
}

function localized(locale: string, fr: string, en: string) {
  return locale === 'en' ? en : fr
}

const newsletterSocialLinks = [
  {
    label: 'Facebook',
    url: 'https://www.facebook.com/profile.php?id=61569226162513',
    background: '#1877f2',
    iconPath: 'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 1.043.028 1.68.062V8.254h-1.147c-2.862 0-3.639 1.45-3.639 4.69V12.04h4.647l-.619 3.667h-4.028v7.98H9.101z',
  },
  {
    label: 'LinkedIn',
    url: 'https://www.linkedin.com/company/groupe-d%E2%80%99%C3%A9tudes-agronomiques-et-de-construction',
    background: '#0a66c2',
    iconPath: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
  },
]

const campaignContentConfig = {
  blog: { table: 'site_blog_posts', columns: 'id,slug,locale,title,excerpt,body,hero_image_url,published', path: '/blog/' },
  project: { table: 'site_projects', columns: 'id,slug,title,tag,description,image_url,published', path: '/projets/' },
  job: {
    table: 'site_job_offers',
    columns: 'id,slug,locale,title,summary,description,location,competency_domain,required_experience,closes_on,image_url,published',
    path: '/offres/emploi/',
  },
  training: {
    table: 'site_formations',
    columns: 'id,slug,locale,title,summary,description,location,starts_on,ends_on,image_url,published',
    path: '/offres/formation/',
  },
} as const

type CampaignContentType = keyof typeof campaignContentConfig
type RequestedContent = { type: CampaignContentType; id: string; displayTitle?: string }
type NewsletterContent = {
  type: CampaignContentType
  title: string
  displayTitle?: string
  summary: string
  url: string
  imageUrl: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isCampaignContentType(value: unknown): value is CampaignContentType {
  return value === 'blog' || value === 'project' || value === 'job' || value === 'training'
}

function contentTypeLabel(type: CampaignContentType, locale: string) {
  const labels = {
    blog: localized(locale, 'ARTICLE', 'BLOG ARTICLE'),
    project: localized(locale, 'PROJET', 'PROJECT'),
    job: localized(locale, 'OFFRE D’EMPLOI', 'JOB OPPORTUNITY'),
    training: localized(locale, 'FORMATION', 'TRAINING'),
  }
  return labels[type]
}

function renderContentBlock(content: NewsletterContent, locale: string) {
  const readLabel = localized(locale, 'Lire la suite', 'Read more')
  const displayTitle = content.displayTitle || content.title
  const categoryColors = content.type === 'job'
    ? { background: '#fff0ef', color: '#a94e4a' }
    : { background: '#eaf3f8', color: '#155f84' }
  const image = content.imageUrl
    ? `<tr><td style="padding:0"><a href="${escapeHtml(content.url)}"><img src="${escapeHtml(content.imageUrl)}" alt="${escapeHtml(displayTitle)}" width="560" style="display:block;width:100%;max-width:560px;height:auto;border:0"></a></td></tr>`
    : ''
  const summary = content.summary
    ? `<tr><td style="padding:10px 20px 2px;font:15px/1.6 Arial,sans-serif;color:#465363">${escapeHtml(content.summary)}</td></tr>`
    : ''
  return `
    <tr><td style="padding:0 0 18px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #dfe4ea;border-radius:8px;background:#fff">
        ${image}
        <tr><td style="padding:17px 20px 0"><span style="display:inline-block;padding:4px 8px;border-radius:4px;background:${categoryColors.background};font:700 11px/1.4 Arial,sans-serif;letter-spacing:1px;color:${categoryColors.color}">${escapeHtml(contentTypeLabel(content.type, locale))}</span></td></tr>
        <tr><td style="padding:7px 20px 0;font:700 21px/1.3 Arial,sans-serif;color:#183b56">${escapeHtml(displayTitle)}</td></tr>
        ${summary}
        <tr><td style="padding:16px 20px 20px">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#ffc516" style="border-radius:4px">
            <a href="${escapeHtml(content.url)}" style="display:inline-block;padding:11px 16px;font:700 14px/1.2 Arial,sans-serif;color:#183b56;text-decoration:none">${escapeHtml(readLabel)}</a>
          </td></tr></table>
        </td></tr>
      </table>
    </td></tr>`
}

async function requireAdmin(request: Request) {
  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const authorization = request.headers.get('authorization')
  if (!url || !anonKey || !authorization) return false

  const client = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userData, error: userError } = await client.auth.getUser()
  if (userError || !userData.user) return false
  const { data: isAdmin, error: roleError } = await client.rpc('is_app_admin')
  return !roleError && isAdmin === true
}

async function sendToSubscriber(
  subscriber: { id: string; email: string; locale: string },
  contents: NewsletterContent[],
  customSubject?: string,
) {
  const tokenSecret = Deno.env.get('NEWSLETTER_TOKEN_SECRET')
  if (!tokenSecret) throw new Error('Newsletter token settings are missing.')
  const unsubscribeToken = await hmac(`${subscriber.id}:${subscriber.email}`, tokenSecret)
  const unsubscribeUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/newsletter-subscription?action=unsubscribe&id=${encodeURIComponent(subscriber.id)}&token=${unsubscribeToken}`
  const unsubscribeLabel = localized(subscriber.locale, 'Se désinscrire', 'Unsubscribe')
  const systemNotice = localized(
    subscriber.locale,
    'Ce message a été envoyé automatiquement par le système GEACO. Merci de ne pas y répondre.',
    'This message was sent automatically by the GEACO system. Please do not reply to this email.',
  )
  const socialFollowLabel = localized(subscriber.locale, 'Suivez-nous sur', 'Follow us on')
  const emailTitle = localized(subscriber.locale, 'Les actualités GEACO', 'GEACO updates')
  const emailIntro = contents.length === 1
    ? localized(subscriber.locale, 'Découvrez cette actualité GEACO :', 'Discover this GEACO update:')
    : localized(
      subscriber.locale,
      `Découvrez notre sélection de ${contents.length} actualités :`,
      `Explore our selection of ${contents.length} updates:`,
    )
  const defaultSubject = contents.length === 1
    ? `${localized(subscriber.locale, 'Actualité GEACO', 'GEACO update')} : ${contents[0].title}`
    : localized(
      subscriber.locale,
      `Actualités GEACO : ${contents.length} nouveautés`,
      `GEACO updates: ${contents.length} new items`,
    )
  const subject = customSubject || defaultSubject.slice(0, 200)
  const contentBlocks = contents.map((content) => renderContentBlock(content, subscriber.locale)).join('')
  const textBlocks = contents.map((content) => (
    `${contentTypeLabel(content.type, subscriber.locale)}\n${content.displayTitle || content.title}\n${content.summary}\n${content.url}`
  )).join('\n\n')
  const socialLinksHtml = newsletterSocialLinks
    .map((link) => `<a href="${escapeHtml(link.url)}" aria-label="${escapeHtml(link.label)}" title="${escapeHtml(link.label)}" style="display:inline-block;width:34px;height:34px;margin-right:8px;border-radius:50%;background:${link.background};text-align:center;line-height:34px;text-decoration:none"><svg xmlns="http://www.w3.org/2000/svg" width="21" height="21" viewBox="0 0 24 24" aria-hidden="true" style="display:inline-block;vertical-align:middle"><path fill="#fff" d="${link.iconPath}"/></svg></a>`)
  const socialLinksText = newsletterSocialLinks
    .map((link) => `${link.label}: ${link.url}`)
    .join('\n')
  const htmlContent = `
    <!doctype html>
    <html lang="${subscriber.locale === 'en' ? 'en' : 'fr'}">
      <body style="margin:0;padding:0;background:#eff5f9;color:#183b56;font-family:Arial,sans-serif">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#eff5f9">
          <tr><td align="center" style="padding:24px 12px">
            <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px">
              <tr><td style="padding:8px 8px 20px">
                <p style="margin:0 0 6px;font:700 13px/1.4 Arial,sans-serif;letter-spacing:1px;color:#a97700">GEACO SARL</p>
                <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 12px"><tr><td width="38" height="3" bgcolor="#d97872" style="font-size:0;line-height:0">&nbsp;</td></tr></table>
                <h1 style="margin:0 0 8px;font:700 27px/1.25 Arial,sans-serif;color:#183b56">${escapeHtml(emailTitle)}</h1>
                <p style="margin:0;font:15px/1.6 Arial,sans-serif;color:#586779">${escapeHtml(emailIntro)}</p>
              </td></tr>
              ${contentBlocks}
              <tr><td bgcolor="#111820" style="padding:16px 14px;background:#111820;color:#fff">
                <p style="margin:0 0 10px;font:13px/1.6 Arial,sans-serif;color:#b8c0c8">${escapeHtml(systemNotice)}</p>
                <p style="margin:0 0 10px;font:13px/1.6 Arial,sans-serif;color:#fff">${escapeHtml(socialFollowLabel)} : ${socialLinksHtml}</p>
                <p style="margin:0;font:13px/1.6 Arial,sans-serif"><a href="${escapeHtml(unsubscribeUrl)}" style="color:#fff">${escapeHtml(unsubscribeLabel)}</a></p>
              </td></tr>
            </table>
          </td></tr>
        </table>
      </body>
    </html>`
  await sendBrevoEmail({
    to: [{ email: subscriber.email }],
    subject,
    htmlContent,
    textContent: `${emailTitle}\n\n${emailIntro}\n\n${textBlocks}\n\n${systemNotice}\n\n${socialFollowLabel}:\n${socialLinksText}\n\n${unsubscribeLabel}: ${unsubscribeUrl}`,
  })
}

Deno.serve(async (request) => {
  if (!isAllowedOrigin(request)) return jsonResponse(request, { error: 'Request origin is not allowed.' }, 403)
  if (request.method === 'OPTIONS') return preflightResponse(request)
  if (request.method !== 'POST') return jsonResponse(request, { error: 'Method not allowed.' }, 405)
  if (!await requireAdmin(request)) return jsonResponse(request, { error: 'Not authorized.' }, 403)

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return jsonResponse(request, { error: 'Invalid request.' }, 400)
  }
  if (!isRecord(payload)) return jsonResponse(request, { error: 'Invalid request.' }, 400)
  let customSubject: string | undefined
  if (payload.subject !== undefined) {
    if (
      typeof payload.subject !== 'string' ||
      !payload.subject.trim() ||
      payload.subject.trim().length > 200 ||
      /[\r\n]/.test(payload.subject)
    ) {
      return jsonResponse(request, { error: 'The subject must contain between 1 and 200 characters.' }, 400)
    }
    customSubject = payload.subject.trim()
  }
  const rawItems = payload.items === undefined ? [payload] : payload.items
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return jsonResponse(request, { error: 'Select at least one published item.' }, 400)
  }
  const requestedItems: RequestedContent[] = []
  const seenItems = new Set<string>()
  for (const rawItem of rawItems) {
    if (
      !isRecord(rawItem) ||
      !isCampaignContentType(rawItem.type) ||
      typeof rawItem.id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(rawItem.id) ||
      (
        rawItem.displayTitle !== undefined &&
        (
          typeof rawItem.displayTitle !== 'string' ||
          !rawItem.displayTitle.trim() ||
          rawItem.displayTitle.trim().length > 200 ||
          /[\r\n]/.test(rawItem.displayTitle)
        )
      )
    ) {
      return jsonResponse(request, { error: 'Select valid published items.' }, 400)
    }
    const key = `${rawItem.type}:${rawItem.id}`
    if (!seenItems.has(key)) {
      seenItems.add(key)
      requestedItems.push({
        type: rawItem.type,
        id: rawItem.id,
        ...(typeof rawItem.displayTitle === 'string' ? { displayTitle: rawItem.displayTitle.trim() } : {}),
      })
    }
  }

  const url = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const missingSettings: string[] = []
  if (!url) missingSettings.push('SUPABASE_URL')
  if (!serviceRoleKey) missingSettings.push('SUPABASE_SERVICE_ROLE_KEY')
  if (!siteUrl()) missingSettings.push('SITE_URL')
  if (!Deno.env.get('BREVO_API_KEY')) missingSettings.push('BREVO_API_KEY')
  if (!Deno.env.get('BREVO_SENDER_EMAIL')) missingSettings.push('BREVO_SENDER_EMAIL')
  if (!Deno.env.get('NEWSLETTER_TOKEN_SECRET')) missingSettings.push('NEWSLETTER_TOKEN_SECRET')
  if (missingSettings.length > 0) {
    console.error(`Newsletter campaign settings are missing: ${missingSettings.join(', ')}`)
    return jsonResponse(request, { error: 'Newsletter sending is not configured.', missing: missingSettings }, 503)
  }
  if (!url || !serviceRoleKey) {
    return jsonResponse(request, { error: 'Newsletter sending is temporarily unavailable.' }, 503)
  }

  const supabase = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const contents: NewsletterContent[] = []
  for (const requestedItem of requestedItems) {
    const config = campaignContentConfig[requestedItem.type]
    const { data: item, error: itemError } = await supabase
      .from(config.table)
      .select(config.columns)
      .eq('id', requestedItem.id)
      .eq('published', true)
      .maybeSingle()
    if (itemError) {
      console.error(`Newsletter ${requestedItem.type} content could not be loaded:`, itemError.code ?? 'unknown')
      return jsonResponse(request, { error: 'Selected published content could not be loaded.' }, 503)
    }
    if (!item) return jsonResponse(request, { error: 'A selected item is no longer available.' }, 404)

    const locale = item.locale === 'en' ? 'en' : 'fr'
    const summary = requestedItem.type === 'blog'
      ? plainText(item.excerpt) || plainText(item.body).slice(0, 500)
      : requestedItem.type === 'project'
        ? plainText(item.tag) || plainText(item.description).slice(0, 500)
        : plainText(item.summary) || plainText(item.description).slice(0, 500)
    const imageField = requestedItem.type === 'blog' ? item.hero_image_url : item.image_url
    contents.push({
      type: requestedItem.type,
      title: String(item.title ?? ''),
      ...(requestedItem.displayTitle ? { displayTitle: requestedItem.displayTitle } : {}),
      summary,
      url: `${siteUrl()}/${locale}${config.path}${encodeURIComponent(String(item.slug ?? ''))}`,
      imageUrl: publicImageUrl(imageField),
    })
  }

  let sent = 0
  let failed = 0
  let failureReason = ''
  const pageSize = 100
  const batchSize = 10
  let offset = 0

  while (true) {
    const { data: subscribers, error: subscribersError } = await supabase
      .from('site_newsletter_subscribers')
      .select('id,email,locale')
      .not('confirmed_at', 'is', null)
      .is('unsubscribed_at', null)
      .order('confirmed_at', { ascending: true })
      .range(offset, offset + pageSize - 1)
    if (subscribersError) {
      console.error('Newsletter recipient list could not be loaded:', subscribersError.code ?? 'unknown')
      return jsonResponse(
        request,
        { error: 'Newsletter recipients could not be loaded.', sent, failed },
        sent > 0 ? 207 : 503,
      )
    }
    if (!subscribers?.length) break

    for (let batchOffset = 0; batchOffset < subscribers.length; batchOffset += batchSize) {
      const batch = subscribers.slice(batchOffset, batchOffset + batchSize)
      const results = await Promise.allSettled(
        batch.map((subscriber) => sendToSubscriber(subscriber, contents, customSubject)),
      )
      for (const result of results) {
        if (result.status === 'fulfilled') {
          sent += 1
        } else {
          failed += 1
          const reason = result.reason instanceof Error ? result.reason.message : 'Unknown email error.'
          failureReason = reason
          console.error(`Newsletter email delivery failed: ${reason}`)
        }
      }
    }

    offset += subscribers.length
    if (subscribers.length < pageSize) break
  }

  if (sent === 0 && failed === 0) {
    return jsonResponse(request, { error: 'There are no confirmed subscribers.' }, 409)
  }

  return jsonResponse(request, {
    sent,
    failed,
    ...(failed > 0 ? { failureReason } : {}),
  }, failed ? 207 : 200)
})
