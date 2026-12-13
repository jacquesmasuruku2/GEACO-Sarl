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

  let payload: { page?: unknown; search?: unknown }
  try {
    payload = await request.json()
  } catch {
    return jsonResponse(request, { error: 'Invalid request.' }, 400)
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

  const url = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceRoleKey) {
    return jsonResponse(request, { error: 'Subscriber list is temporarily unavailable.' }, 503)
  }

  const serviceClient = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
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
