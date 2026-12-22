import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  escapeHtml,
  hmac,
  htmlResponse,
  isAllowedOrigin,
  jsonResponse,
  preflightResponse,
  sendBrevoEmail,
  sha256,
  siteHtml,
} from '../_shared/http.ts'

function localized(locale: string, fr: string, en: string) {
  return locale === 'en' ? en : fr
}

function getServiceClient() {
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) throw new Error('Newsletter storage is unavailable.')
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

async function confirmSubscription(token: string) {
  const tokenHash = await sha256(token)
  const supabase = getServiceClient()
  const { data: subscriber, error } = await supabase
    .from('site_newsletter_subscribers')
    .select('id,locale')
    .eq('confirmation_token_hash', tokenHash)
    .is('confirmed_at', null)
    .maybeSingle()
  if (error || !subscriber) {
    return htmlResponse(siteHtml('GEACO SARL', 'Ce lien est invalide ou a déjà été utilisé.'), 400)
  }

  const { error: updateError } = await supabase
    .from('site_newsletter_subscribers')
    .update({
      confirmed_at: new Date().toISOString(),
      confirmation_token_hash: null,
      unsubscribed_at: null,
    })
    .eq('id', subscriber.id)
  if (updateError) {
    console.error('Newsletter confirmation could not be saved.')
    return htmlResponse(siteHtml('GEACO SARL', 'La confirmation a échoué. Réessayez plus tard.'), 503)
  }

  return htmlResponse(
    siteHtml(
      localized(subscriber.locale, 'Inscription confirmée', 'Subscription confirmed'),
      localized(
        subscriber.locale,
        'Merci. Vous recevrez désormais les actualités GEACO. Chaque message contiendra un lien de désinscription.',
        'Thank you. You will now receive GEACO updates. Every email will include an unsubscribe link.',
      ),
    ),
  )
}

async function unsubscribe(request: Request, id: string, token: string) {
  const secret = Deno.env.get('NEWSLETTER_TOKEN_SECRET')
  if (!secret || !id || !token) {
    return htmlResponse(siteHtml('GEACO SARL', 'Ce lien de désinscription est invalide.'), 400)
  }
  const supabase = getServiceClient()
  const { data: subscriber, error } = await supabase
    .from('site_newsletter_subscribers')
    .select('id,email,locale')
    .eq('id', id)
    .maybeSingle()
  if (error || !subscriber) {
    return htmlResponse(siteHtml('GEACO SARL', 'Ce lien de désinscription est invalide.'), 400)
  }

  const expectedToken = await hmac(`${subscriber.id}:${subscriber.email}`, secret)
  if (token.length !== expectedToken.length || token !== expectedToken) {
    return htmlResponse(siteHtml('GEACO SARL', 'Ce lien de désinscription est invalide.'), 400)
  }

  const { error: updateError } = await supabase
    .from('site_newsletter_subscribers')
    .update({ unsubscribed_at: new Date().toISOString() })
    .eq('id', subscriber.id)
  if (updateError) {
    console.error('Newsletter unsubscribe could not be saved.')
    return htmlResponse(siteHtml('GEACO SARL', 'La désinscription a échoué. Réessayez plus tard.'), 503)
  }
  return htmlResponse(
    siteHtml(
      localized(subscriber.locale, 'Désinscription effectuée', 'You are unsubscribed'),
      localized(
        subscriber.locale,
        'Votre adresse ne recevra plus nos newsletters.',
        'Your email address will no longer receive our newsletters.',
      ),
    ),
  )
}

Deno.serve(async (request) => {
  if (!isAllowedOrigin(request)) return jsonResponse(request, { error: 'Request origin is not allowed.' }, 403)
  if (request.method === 'OPTIONS') return preflightResponse(request)

  const url = new URL(request.url)
  const action = url.searchParams.get('action')
  if (request.method === 'GET' && action === 'confirm') {
    return confirmSubscription(url.searchParams.get('token') || '')
  }
  if (request.method === 'GET' && action === 'unsubscribe') {
    return unsubscribe(
      request,
      url.searchParams.get('id') || '',
      url.searchParams.get('token') || '',
    )
  }
  if (request.method !== 'POST') return jsonResponse(request, { error: 'Method not allowed.' }, 405)

  let payload: { email?: unknown; locale?: unknown; consent?: unknown }
  try {
    payload = await request.json()
  } catch {
    return jsonResponse(request, { error: 'Invalid request.' }, 400)
  }

  const email = String(payload.email ?? '').trim().toLowerCase()
  const locale = payload.locale === 'en' ? 'en' : 'fr'
  if (
    payload.consent !== true
    || email.length > 254
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return jsonResponse(request, { error: 'Enter a valid email address and consent to subscribe.' }, 400)
  }

  const siteUrl = (Deno.env.get('SITE_URL') ?? '').replace(/\/+$/, '')
  const missingEmailSettings: string[] = []
  if (!siteUrl) missingEmailSettings.push('SITE_URL')
  if (!Deno.env.get('BREVO_API_KEY')) missingEmailSettings.push('BREVO_API_KEY')
  if (!Deno.env.get('BREVO_SENDER_EMAIL')) missingEmailSettings.push('BREVO_SENDER_EMAIL')
  if (missingEmailSettings.length > 0) {
    console.error(`Newsletter email settings are missing: ${missingEmailSettings.join(', ')}`)
    return jsonResponse(request, { error: 'Newsletter email settings are missing.' }, 503)
  }

  const supabase = getServiceClient()
  const { data: existing, error: lookupError } = await supabase
    .from('site_newsletter_subscribers')
    .select('id,confirmed_at,unsubscribed_at')
    .eq('email', email)
    .maybeSingle()
  if (lookupError) {
    console.error('Newsletter subscription lookup failed:', lookupError.code ?? 'unknown')
    return jsonResponse(request, { error: 'Subscription is temporarily unavailable.' }, 503)
  }
  if (existing?.confirmed_at && !existing.unsubscribed_at) {
    return jsonResponse(request, { message: 'If confirmation is needed, an email will be sent.' })
  }

  const tokenBytes = crypto.getRandomValues(new Uint8Array(32))
  const token = [...tokenBytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  const { error: upsertError } = await supabase
    .from('site_newsletter_subscribers')
    .upsert({
      email,
      locale,
      consented_at: new Date().toISOString(),
      confirmed_at: null,
      confirmation_token_hash: await sha256(token),
      unsubscribed_at: null,
    }, { onConflict: 'email' })
  if (upsertError) {
    console.error('Newsletter subscription could not be saved:', upsertError.code ?? 'unknown')
    return jsonResponse(request, { error: 'Subscription is temporarily unavailable.' }, 503)
  }

  const confirmationUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/newsletter-subscription?action=confirm&token=${encodeURIComponent(token)}`
  const confirmationLink = `<a href="${escapeHtml(confirmationUrl)}">${localized(locale, 'Confirmer mon inscription', 'Confirm my subscription')}</a>`
  const lead = localized(
    locale,
    'Confirmez votre adresse pour recevoir les actualités de GEACO SARL.',
    'Confirm your email address to receive GEACO SARL updates.',
  )
  try {
    await sendBrevoEmail({
      to: [{ email }],
      subject: localized(locale, 'Confirmez votre inscription à la newsletter GEACO', 'Confirm your GEACO newsletter subscription'),
      htmlContent: `<p>${escapeHtml(lead)}</p><p>${confirmationLink}</p>`,
      textContent: `${lead}\n${confirmationUrl}`,
    })
  } catch (emailError) {
    const reason = emailError instanceof Error ? emailError.message : 'Unknown email delivery error.'
    console.error(`Newsletter confirmation email could not be sent: ${reason}`)
    return jsonResponse(request, { error: 'Confirmation email could not be sent. Please try again later.' }, 503)
  }

  return jsonResponse(request, { message: 'If confirmation is needed, an email will be sent.' })
})
