import { createClient } from 'npm:@supabase/supabase-js@2'
import { isAllowedOrigin, jsonResponse, preflightResponse } from '../_shared/http.ts'

const PAGE_SIZE = 50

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

Deno.serve(async (request) => {
  if (!isAllowedOrigin(request)) {
    return jsonResponse(request, { error: 'Request origin is not allowed.' }, 403)
  }
  if (request.method === 'OPTIONS') return preflightResponse(request)
  if (request.method !== 'POST') return jsonResponse(request, { error: 'Method not allowed.' }, 405)
  if (!await requireAdmin(request)) return jsonResponse(request, { error: 'Not authorized.' }, 403)

  let payload: {
    action?: unknown
    page?: unknown
    search?: unknown
    email?: unknown
    locale?: unknown
    consent?: unknown
    id?: unknown
  }
  try {
    payload = await request.json()
  } catch {
    return jsonResponse(request, { error: 'Invalid request.' }, 400)
  }

  const action = payload.action === undefined ? 'list' : payload.action
  if (action !== 'list' && action !== 'add' && action !== 'delete') {
    return jsonResponse(request, { error: 'Invalid action.' }, 400)
  }

  const url = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceRoleKey) {
    return jsonResponse(request, { error: 'Subscriber management is temporarily unavailable.' }, 503)
  }

  const serviceClient = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  if (action === 'add') {
    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : ''
    const locale = payload.locale
    if (
      payload.consent !== true
      || (locale !== 'fr' && locale !== 'en')
      || email.length > 254
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return jsonResponse(request, { error: 'Enter a valid email address, language, and consent.' }, 400)
    }

    const { data: existing, error: lookupError } = await serviceClient
      .from('site_newsletter_subscribers')
      .select('id,confirmed_at,unsubscribed_at')
      .eq('email', email)
      .maybeSingle()
    if (lookupError) {
      console.error('Newsletter admin subscriber lookup failed:', lookupError.code ?? 'unknown')
      return jsonResponse(request, { error: 'Subscriber could not be added.' }, 503)
    }
    if (existing?.confirmed_at && !existing.unsubscribed_at) {
      return jsonResponse(request, { error: 'Subscriber already exists.' }, 409)
    }

    const consentedAt = new Date().toISOString()
    const { data: subscriber, error: upsertError } = await serviceClient
      .from('site_newsletter_subscribers')
      .upsert({
        email,
        locale,
        consented_at: consentedAt,
        confirmed_at: consentedAt,
        confirmation_token_hash: null,
        unsubscribed_at: null,
      }, { onConflict: 'email' })
      .select('id,email,locale,confirmed_at')
      .single()
    if (upsertError || !subscriber) {
      console.error('Newsletter admin subscriber could not be added:', upsertError?.code ?? 'unknown')
      return jsonResponse(request, { error: 'Subscriber could not be added.' }, 503)
    }

    return jsonResponse(request, { subscriber })
  }

  if (action === 'delete') {
    const id = typeof payload.id === 'string' ? payload.id : ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return jsonResponse(request, { error: 'Select a valid subscriber.' }, 400)
    }

    const { data: deleted, error: deleteError } = await serviceClient
      .from('site_newsletter_subscribers')
      .delete()
      .eq('id', id)
      .select('id')
      .maybeSingle()
    if (deleteError) {
      console.error('Newsletter admin subscriber could not be deleted:', deleteError.code ?? 'unknown')
      return jsonResponse(request, { error: 'Subscriber could not be deleted.' }, 503)
    }
    if (!deleted) return jsonResponse(request, { error: 'Subscriber was not found.' }, 404)

    return jsonResponse(request, { deleted: true })
  }

  const page = typeof payload.page === 'string' || typeof payload.page === 'number'
    ? Number(payload.page)
    : 1
  const search = typeof payload.search === 'string' ? payload.search.trim() : ''
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000) {
    return jsonResponse(request, { error: 'Invalid page.' }, 400)
  }
  if (search.length > 100 || !/^[a-zA-Z0-9@._+-]*$/.test(search)) {
    return jsonResponse(request, { error: 'Invalid search.' }, 400)
  }

  let query = serviceClient
    .from('site_newsletter_subscribers')
    .select('id,email,locale,confirmed_at', { count: 'exact' })
    .not('confirmed_at', 'is', null)
    .is('unsubscribed_at', null)

  if (search) query = query.ilike('email', `%${search}%`)

  const { data: subscribers, error: queryError, count } = await query
    .order('confirmed_at', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
  if (queryError) {
    console.error('Newsletter admin subscriber query failed:', queryError.code ?? 'unknown')
    return jsonResponse(request, { error: 'Subscriber list could not be loaded.' }, 503)
  }

  return jsonResponse(request, {
    subscribers: subscribers ?? [],
    total: count ?? 0,
    page,
    pageSize: PAGE_SIZE,
  })
})
