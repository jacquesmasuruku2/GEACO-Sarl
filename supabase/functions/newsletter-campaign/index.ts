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

function localized(locale: string, fr: string, en: string) {
  return locale === 'en' ? en : fr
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

async function sendToSubscriber(subscriber: { id: string; email: string; locale: string }, subject: string, title: string, summary: string, offerUrl: string) {
  const tokenSecret = Deno.env.get('NEWSLETTER_TOKEN_SECRET')
  if (!tokenSecret) throw new Error('Newsletter token settings are missing.')
  const unsubscribeToken = await hmac(`${subscriber.id}:${subscriber.email}`, tokenSecret)
  const unsubscribeUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/newsletter-subscription?action=unsubscribe&id=${encodeURIComponent(subscriber.id)}&token=${unsubscribeToken}`
  const readLabel = localized(subscriber.locale, 'Voir les détails', 'View details')
  const unsubscribeLabel = localized(subscriber.locale, 'Se désinscrire', 'Unsubscribe')
  const htmlContent = `
    <main style="max-width:640px;margin:auto;padding:28px;font:16px/1.6 Arial,sans-serif;color:#182536">
      <p style="color:#b17b00;font-weight:700">GEACO SARL</p>
      <h1>${escapeHtml(title)}</h1>
      ${summary ? `<p>${escapeHtml(summary)}</p>` : ''}
      <p><a href="${escapeHtml(offerUrl)}" style="display:inline-block;padding:12px 18px;background:#ffc516;color:#182536;text-decoration:none;border-radius:8px;font-weight:700">${escapeHtml(readLabel)}</a></p>
      <hr style="border:0;border-top:1px solid #d5dce4;margin:28px 0">
      <p style="font-size:13px;color:#586779">${escapeHtml(localized(subscriber.locale, 'Vous recevez ce message après vous être inscrit avec votre accord aux actualités GEACO.', 'You are receiving this message because you signed up and agreed to receive GEACO updates.'))}</p>
      <p style="font-size:13px"><a href="${escapeHtml(unsubscribeUrl)}">${escapeHtml(unsubscribeLabel)}</a></p>
    </main>`
  await sendBrevoEmail({
    to: [{ email: subscriber.email }],
    subject,
    htmlContent,
    textContent: `${title}\n${summary}\n${offerUrl}\n${unsubscribeLabel}: ${unsubscribeUrl}`,
  })
}

Deno.serve(async (request) => {
  if (!isAllowedOrigin(request)) return jsonResponse(request, { error: 'Request origin is not allowed.' }, 403)
  if (request.method === 'OPTIONS') return preflightResponse(request)
  if (request.method !== 'POST') return jsonResponse(request, { error: 'Method not allowed.' }, 405)
  if (!await requireAdmin(request)) return jsonResponse(request, { error: 'Not authorized.' }, 403)

  let payload: { type?: unknown; id?: unknown }
  try {
    payload = await request.json()
  } catch {
    return jsonResponse(request, { error: 'Invalid request.' }, 400)
  }
  const type = payload.type === 'job' ? 'job' : payload.type === 'training' ? 'training' : ''
  const id = typeof payload.id === 'string' ? payload.id : ''
  if (!type || !/^[0-9a-f-]{36}$/i.test(id)) {
    return jsonResponse(request, { error: 'Select a valid published offer.' }, 400)
  }

  const url = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceRoleKey || !siteUrl()) {
    return jsonResponse(request, { error: 'Newsletter sending is temporarily unavailable.' }, 503)
  }
  const supabase = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const table = type === 'job' ? 'site_job_offers' : 'site_formations'
  const columns = type === 'job'
    ? 'id,slug,locale,title,summary,description,location,competency_domain,required_experience,closes_on,published'
    : 'id,slug,locale,title,summary,description,location,starts_on,ends_on,published'
  const { data: offer, error: offerError } = await supabase
    .from(table)
    .select(columns)
    .eq('id', id)
    .eq('published', true)
    .maybeSingle()
  if (offerError || !offer) {
    return jsonResponse(request, { error: 'The selected offer is no longer available.' }, 404)
  }

  const { data: subscribers, error: subscribersError } = await supabase
    .from('site_newsletter_subscribers')
    .select('id,email,locale')
    .not('confirmed_at', 'is', null)
    .is('unsubscribed_at', null)
  if (subscribersError) {
    console.error('Newsletter recipient list could not be loaded.')
    return jsonResponse(request, { error: 'Newsletter recipients could not be loaded.' }, 503)
  }
  if (!subscribers?.length) return jsonResponse(request, { error: 'There are no confirmed subscribers.' }, 409)

  const offerUrl = `${siteUrl()}${type === 'job' ? '/offres/emploi/' : '/offres/formation/'}${encodeURIComponent(offer.slug)}`
  let sent = 0
  let failed = 0
  const titleByType = (locale: string) => type === 'job'
    ? localized(locale, 'Nouvelle offre d’emploi GEACO', 'New GEACO job opportunity')
    : localized(locale, 'Nouvelle formation GEACO', 'New GEACO training')

  for (let offset = 0; offset < subscribers.length; offset += 10) {
    const batch = subscribers.slice(offset, offset + 10)
    const results = await Promise.allSettled(batch.map((subscriber) =>
      sendToSubscriber(
        subscriber,
        `${titleByType(subscriber.locale)} : ${offer.title}`,
        offer.title,
        offer.summary || '',
        offerUrl,
      ),
    ))
    for (const result of results) {
      if (result.status === 'fulfilled') sent += 1
      else failed += 1
    }
  }

  return jsonResponse(request, { sent, failed }, failed ? 207 : 200)
})
