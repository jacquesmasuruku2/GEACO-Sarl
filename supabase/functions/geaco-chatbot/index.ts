import { createClient } from 'npm:@supabase/supabase-js@2'
import { isAllowedOrigin, jsonResponse, preflightResponse, sha256 } from '../_shared/http.ts'

const systemInstruction = `You are GEACO SARL's official website assistant. Answer questions only about GEACO SARL, its public services, projects, locations, offers, and how to contact or apply to GEACO. If a question is unrelated, politely say you can only help with GEACO-related questions.

Use only the verified facts below. Never invent prices, legal commitments, project results, deadlines, job requirements, or contact details. If a fact is not available, say so and direct the visitor to the relevant page on geacosarl.org or the contact form.

Verified facts:
- GEACO SARL is a multidisciplinary Congolese company working in agriculture, construction and infrastructure, and WASH (water, sanitation and hygiene).
- Its public site describes services from diagnosis and studies through design, implementation, supervision, and capacity building.
- Public office locations listed on the site include Goma, Butembo, and Bweremana (Masisi), North Kivu, Democratic Republic of the Congo.
- Job openings and training sessions are listed at /offres. Applicants can create an account at /compte to submit job applications and track application status.
- The site includes projects, a gallery, team profiles, and contact and quote request forms.
- Do not claim to be a human. Do not request passwords, payment details, government identity numbers, or sensitive personal data.
- Reply in the language used by the visitor. Keep answers concise, courteous, and factual.`

function isChatMessage(value: unknown): value is { role: string; text: string } {
  if (!value || typeof value !== 'object') return false
  const message = value as { role?: unknown; text?: unknown }
  return (
    (message.role === 'user' || message.role === 'model')
    && typeof message.text === 'string'
    && message.text.trim().length > 0
    && message.text.length <= 1600
  )
}

Deno.serve(async (request) => {
  if (!isAllowedOrigin(request)) return jsonResponse(request, { error: 'Request origin is not allowed.' }, 403)
  if (request.method === 'OPTIONS') return preflightResponse(request)
  if (request.method !== 'POST') return jsonResponse(request, { error: 'Method not allowed.' }, 405)

  const apiKey = Deno.env.get('GEMINI_API_KEY')
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!apiKey || !supabaseUrl || !serviceRoleKey) {
    return jsonResponse(request, { error: 'The assistant is temporarily unavailable.' }, 503)
  }

  let payload: { messages?: unknown }
  try {
    payload = await request.json()
  } catch {
    return jsonResponse(request, { error: 'Invalid request.' }, 400)
  }

  if (!Array.isArray(payload.messages) || payload.messages.length === 0) {
    return jsonResponse(request, { error: 'Please enter a question.' }, 400)
  }
  const messages = payload.messages.slice(-8)
  if (!messages.every(isChatMessage) || messages[messages.length - 1].role !== 'user') {
    return jsonResponse(request, { error: 'Invalid conversation.' }, 400)
  }

  const forwardedIp =
    request.headers.get('cf-connecting-ip')
    || request.headers.get('x-real-ip')
    || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || 'unknown'
  const clientHash = await sha256(`${forwardedIp}|${request.headers.get('user-agent') || ''}`)
  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: allowed, error: limitError } = await serviceClient.rpc('consume_geaco_chatbot_limit', {
    p_client_hash: clientHash,
  })
  if (limitError) {
    console.error('GEACO chatbot rate limit check failed.')
    return jsonResponse(request, { error: 'The assistant is temporarily unavailable.' }, 503)
  }
  if (!allowed) {
    return jsonResponse(request, { error: 'Please wait a few minutes before asking another question.' }, 429)
  }

  const contents = messages.map((message: { role: string; text: string }) => ({
    role: message.role,
    parts: [{ text: message.text.trim() }],
  }))

  try {
    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents,
          generationConfig: { temperature: 0.25, maxOutputTokens: 500 },
        }),
        signal: AbortSignal.timeout(20000),
      },
    )
    if (!response.ok) {
      console.error(`Gemini request failed with status ${response.status}.`)
      return jsonResponse(request, { error: 'The assistant could not answer right now.' }, 502)
    }

    const result = await response.json()
    const answer = result?.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part.text || '')
      .join('')
      .trim()
      .slice(0, 3000)
    if (!answer) return jsonResponse(request, { error: 'The assistant could not answer right now.' }, 502)
    return jsonResponse(request, { answer })
  } catch {
    return jsonResponse(request, { error: 'The assistant could not answer right now.' }, 502)
  }
})
