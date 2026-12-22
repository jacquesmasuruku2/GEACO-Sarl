import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  escapeHtml,
  hmac,
  htmlResponse,
  isAllowedOrigin,
  jsonResponse,
  preflightResponse,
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

function confirmationPrompt(locale: string, token: string) {
  const title = localized(locale, 'Confirmer votre inscription', 'Confirm your subscription')
  const message = localized(
    locale,
    'Cliquez sur le bouton ci-dessous pour confirmer votre adresse et recevoir les actualités de GEACO.',
    'Click the button below to confirm your email address and receive GEACO updates.',
  )
  const button = localized(locale, 'Confirmer mon inscription', 'Confirm my subscription')

  return htmlResponse(`<!doctype html>
<html lang="${locale}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)} — GEACO SARL</title>
  </head>
  <body style="margin:0;background:#f3f5f7;color:#182536;font:16px/1.6 Arial,sans-serif">
    <main style="max-width:38rem;margin:10vh auto;padding:2rem;background:#fff;border:1px solid #d5dce4;border-radius:12px">
      <strong style="color:#c28400">GEACO SARL</strong>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(message)}</p>
      <form method="post">
        <input type="hidden" name="action" value="confirm">
        <input type="hidden" name="token" value="${escapeHtml(token)}">
        <button type="submit" style="border:0;border-radius:6px;padding:.8rem 1.2rem;background:#c28400;color:#fff;font:inherit;font-weight:700;cursor:pointer">${escapeHtml(button)}</button>
      </form>
    </main>
  </body>
</html>`)
}

async function confirmSubscription(token: string, confirm = false) {
  if (!/^[a-f\d]{64}$/i.test(token)) {
    return htmlResponse(siteHtml('Lien de confirmation invalide', 'Ce lien est invalide ou a expiré.'), 400)
  }

  const tokenHash = await sha256(token)
  const supabase = getServiceClient()
  const { data: subscriber, error } = await supabase
    .from('site_newsletter_subscribers')
    .select('id,locale,confirmed_at')
    .eq('confirmation_token_hash', tokenHash)
    .maybeSingle()
  if (error) {
    console.error('Newsletter confirmation lookup failed:', error.code ?? 'unknown')
    return htmlResponse(siteHtml('GEACO SARL', 'La confirmation est temporairement indisponible. Réessayez plus tard.'), 503)
  }
  if (!subscriber) {
    return htmlResponse(siteHtml('Lien de confirmation invalide', 'Ce lien est invalide ou a expiré.'), 400)
  }

  if (subscriber.confirmed_at) {
    return htmlResponse(
      siteHtml(
        localized(subscriber.locale, 'Inscription déjà confirmée', 'Subscription already confirmed'),
        localized(
          subscriber.locale,
          'Votre adresse est déjà confirmée. Vous recevrez les actualités GEACO et pourrez vous désinscrire à tout moment.',
          'Your email address is already confirmed. You will receive GEACO updates and can unsubscribe at any time.',
        ),
      ),
    )
  }

  if (!confirm) {
    return confirmationPrompt(subscriber.locale, token)
  }

  const { error: updateError } = await supabase
    .from('site_newsletter_subscribers')
    .update({
      confirmed_at: new Date().toISOString(),
      unsubscribed_at: null,
    })
    .eq('id', subscriber.id)
    .is('confirmed_at', null)
  if (updateError) {
    console.error('Newsletter confirmation could not be saved:', updateError.code ?? 'unknown')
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
  const requestUrl = new URL(request.url)
  const contentType = request.headers.get('content-type') || ''
  const isSameOriginConfirmationPost =
    request.method === 'POST'
    && contentType.startsWith('application/x-www-form-urlencoded')
    && request.headers.get('origin') === requestUrl.origin
  if (!isAllowedOrigin(request) && !isSameOriginConfirmationPost) {
    return jsonResponse(request, { error: 'Request origin is not allowed.' }, 403)
  }
  if (request.method === 'OPTIONS') return preflightResponse(request)

  const action = requestUrl.searchParams.get('action')
  if (request.method === 'GET' && action === 'confirm') {
    return confirmSubscription(requestUrl.searchParams.get('token') || '')
  }
  if (request.method === 'GET' && action === 'unsubscribe') {
    return unsubscribe(
      request,
      requestUrl.searchParams.get('id') || '',
      requestUrl.searchParams.get('token') || '',
    )
  }
  if (request.method !== 'POST') return jsonResponse(request, { error: 'Method not allowed.' }, 405)

  if (contentType.startsWith('application/x-www-form-urlencoded')) {
    let form: FormData
    try {
      form = await request.formData()
    } catch {
      return jsonResponse(request, { error: 'Invalid request.' }, 400)
    }
    if (form.get('action') === 'confirm') {
      return confirmSubscription(String(form.get('token') || ''), true)
    }
    return jsonResponse(request, { error: 'Invalid request.' }, 400)
  }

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
    return jsonResponse(request, {
      message: 'Subscription already confirmed.',
      already_confirmed: true,
    })
  }

  const consentedAt = new Date().toISOString()
  const { error: upsertError } = await supabase
    .from('site_newsletter_subscribers')
    .upsert({
      email,
      locale,
      consented_at: consentedAt,
      confirmed_at: consentedAt,
      confirmation_token_hash: null,
      unsubscribed_at: null,
    }, { onConflict: 'email' })
  if (upsertError) {
    console.error('Newsletter subscription could not be saved:', upsertError.code ?? 'unknown')
    return jsonResponse(request, { error: 'Subscription is temporarily unavailable.' }, 503)
  }

  return jsonResponse(request, { message: 'Subscription confirmed.' })
})
