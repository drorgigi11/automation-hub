import crypto from 'crypto'

// Minimal Meta Conversions API helpers, shared by the server-side event routes.
// Pattern mirrors app/api/peakbuilders/pageview/route.ts and app/api/capi-event/route.ts.

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value.trim().toLowerCase()).digest('hex')
}

export function hashPhone(phone: string): string {
  // Meta wants digits only (no spaces, dashes, or punctuation) before hashing.
  const digits = phone.replace(/\D/g, '')
  if (!digits) return ''
  return crypto.createHash('sha256').update(digits).digest('hex')
}

export interface MetaUserData {
  email?: string | null
  phone?: string | null
  firstName?: string | null
  lastName?: string | null
  zip?: string | null
  fbp?: string | null
  fbc?: string | null
  clientIp?: string | null
  userAgent?: string | null
}

/** Builds a Meta `user_data` object with the PII fields hashed (SHA-256). */
export function buildUserData(u: MetaUserData): Record<string, unknown> {
  const user_data: Record<string, unknown> = {}
  if (u.email) user_data.em = [sha256(u.email)]
  if (u.phone) {
    const ph = hashPhone(u.phone)
    if (ph) user_data.ph = [ph]
  }
  if (u.firstName) user_data.fn = [sha256(u.firstName)]
  if (u.lastName) user_data.ln = [sha256(u.lastName)]
  if (u.zip) user_data.zp = [sha256(u.zip)]
  // fbp/fbc and IP/UA are matching signals, not PII — sent unhashed.
  if (u.fbp) user_data.fbp = u.fbp
  if (u.fbc) user_data.fbc = u.fbc
  if (u.clientIp) user_data.client_ip_address = u.clientIp
  if (u.userAgent) user_data.client_user_agent = u.userAgent
  return user_data
}

export interface MetaEvent {
  event_name: string
  event_time: number // unix seconds
  event_id?: string
  action_source?: string
  event_source_url?: string
  user_data: Record<string, unknown>
  custom_data?: Record<string, unknown>
}

/**
 * Sends a batch of events to the Meta Conversions API for the given pixel.
 * Returns the parsed Graph API response (or throws on a non-ok HTTP status).
 */
export async function sendMetaEvents(
  pixelId: string,
  token: string,
  events: MetaEvent[],
  testEventCode?: string,
): Promise<{ ok: boolean; status: number; result: unknown }> {
  const payload: Record<string, unknown> = {
    ...(testEventCode ? { test_event_code: testEventCode } : {}),
    data: events,
  }

  const res = await fetch(
    `https://graph.facebook.com/v19.0/${pixelId}/events?access_token=${token}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  )

  const result = await res.json().catch(() => null)
  return { ok: res.ok, status: res.status, result }
}
