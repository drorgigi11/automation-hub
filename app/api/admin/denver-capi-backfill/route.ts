import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { buildUserData, sendMetaEvents, type MetaEvent } from '@/lib/meta-capi'
import type { Lead } from '@/lib/supabase'

/**
 * One-time (idempotent) backfill of the Meta `Lead` conversion for the Peak Builders DENVER
 * funnel.
 *
 * The Denver thank-you page only started firing `Lead` (browser pixel) after the funnel had been
 * live, so every lead captured before that fix exists in Supabase but was never reported to Meta.
 * This route replays each Denver lead to the Conversions API on the SAME pixel the browser pixel
 * uses (FACEBOOK_PIXEL_ID), with the contact PII hashed for matching.
 *
 * Idempotency:
 *   - each event uses a deterministic event_id (`denver_lead_<id>`), so re-runs are deduped by Meta
 *   - once accepted, the lead row is stamped with raw_data.meta_lead_backfilled_at and skipped next time
 *
 * Trigger (protected by CRON_SECRET):
 *   GET /api/admin/denver-capi-backfill            → send to the live pixel, mark rows
 *   GET /api/admin/denver-capi-backfill?dry=1      → preview only: nothing sent, nothing marked
 *   GET /api/admin/denver-capi-backfill?test_event_code=TESTxxxx  → route to Meta Test Events
 *
 * Note: Meta only uses events within ~7 days of their event_time for ad attribution/optimization.
 * Older Denver leads are still accepted and recorded, but won't retroactively optimize past ads —
 * the response reports how many fall outside that window.
 */

const DENVER_CLIENT = 'peakbuilders-denver'
const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60

function str(v: unknown): string | null {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  return s || null
}

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const pixelId = process.env.FACEBOOK_PIXEL_ID
  const token = process.env.FACEBOOK_SYSTEM_USER_TOKEN
  if (!pixelId || !token) {
    return NextResponse.json(
      { error: 'missing FACEBOOK_PIXEL_ID / FACEBOOK_SYSTEM_USER_TOKEN' },
      { status: 500 },
    )
  }

  const dry = req.nextUrl.searchParams.get('dry') === '1'
  const testEventCode = req.nextUrl.searchParams.get('test_event_code') || undefined

  // Denver leads are saved with source='lovable' and raw_data.client='peakbuilders-denver'.
  const { data: leads, error } = await supabaseAdmin
    .from('leads')
    .select('*')
    .eq('source', 'lovable')
    .filter('raw_data->>client', 'eq', DENVER_CLIENT)
    .order('created_at', { ascending: true })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const all = (leads ?? []) as Lead[]
  const nowSec = Math.floor(Date.now() / 1000)

  let alreadySent = 0
  let noContact = 0
  let stale = 0
  const events: MetaEvent[] = []
  const eventLeadIds: string[] = []
  const rawById = new Map<string, Record<string, unknown>>()

  for (const lead of all) {
    const raw = (lead.raw_data ?? {}) as Record<string, unknown>
    rawById.set(lead.id, raw)

    // Skip leads already reported to Meta — either by a prior backfill run, or by the
    // thank-you browser pixel (intake stamps new leads with meta_lead_reported='browser').
    if (raw.meta_lead_backfilled_at || raw.meta_lead_reported) {
      alreadySent++
      continue
    }

    // Need at least one strong matching signal.
    const email = lead.email ?? str(raw.email)
    const phone = lead.phone ?? str(raw.phone)
    if (!email && !phone) {
      noContact++
      continue
    }

    const name = lead.name ?? str(raw.name)
    const parts = (name ?? '').split(/\s+/).filter(Boolean)
    const firstName = parts[0] ?? null
    const lastName = parts.length > 1 ? parts.slice(1).join(' ') : null
    const zip = str(raw.zip_code)

    // submitted_at is the true conversion time; fall back to the row's created_at.
    const submittedAt = str(raw.submitted_at) ?? lead.created_at
    const ts = Date.parse(submittedAt)
    const eventTime = Number.isFinite(ts) ? Math.floor(ts / 1000) : nowSec
    if (nowSec - eventTime > SEVEN_DAYS_SECONDS) stale++

    // Reconstruct fbc from the stored fbclid when we never captured the cookie.
    const fbclid = str(raw.fbclid)
    const fbc = str(raw.fbc) ?? (fbclid ? `fb.1.${eventTime * 1000}.${fbclid}` : null)

    const user_data = buildUserData({
      email,
      phone,
      firstName,
      lastName,
      zip,
      fbp: str(raw.fbp),
      fbc,
    })

    events.push({
      event_name: 'Lead',
      event_time: eventTime,
      event_id: `denver_lead_${lead.id}`,
      action_source: 'website',
      ...(str(raw.page_url) ? { event_source_url: str(raw.page_url)! } : {}),
      user_data,
      custom_data: {
        lead_source: 'peakbuilders-denver',
        content_name: 'Denver Basement Consultation',
      },
    })
    eventLeadIds.push(lead.id)
  }

  if (dry) {
    return NextResponse.json({
      ok: true,
      dry_run: true,
      total: all.length,
      to_send: events.length,
      already_sent: alreadySent,
      skipped_no_contact: noContact,
      older_than_7_days: stale,
      sample_event: events[0] ?? null,
    })
  }

  if (events.length === 0) {
    return NextResponse.json({
      ok: true,
      total: all.length,
      sent: 0,
      already_sent: alreadySent,
      skipped_no_contact: noContact,
      message: 'Nothing to backfill',
    })
  }

  // Meta accepts up to 1000 events per request; chunk to stay well under the limit.
  let sent = 0
  let failed = 0
  const errors: unknown[] = []
  const sentLeadIds: string[] = []
  const CHUNK = 500

  for (let i = 0; i < events.length; i += CHUNK) {
    const batch = events.slice(i, i + CHUNK)
    const batchIds = eventLeadIds.slice(i, i + CHUNK)
    try {
      const { ok, result } = await sendMetaEvents(pixelId, token, batch, testEventCode)
      if (ok) {
        sent += batch.length
        sentLeadIds.push(...batchIds)
      } else {
        failed += batch.length
        errors.push(result)
      }
    } catch (err) {
      failed += batch.length
      errors.push(err instanceof Error ? err.message : String(err))
    }
  }

  // Stamp the rows we successfully reported so future runs skip them. Read-merge-write
  // per row so we never clobber the GHL/other keys already in raw_data.
  const stampedAt = new Date().toISOString()
  for (const id of sentLeadIds) {
    try {
      const raw = rawById.get(id) ?? {}
      await supabaseAdmin
        .from('leads')
        .update({
          raw_data: {
            ...raw,
            meta_lead_backfilled_at: stampedAt,
            meta_lead_event_id: `denver_lead_${id}`,
          },
        })
        .eq('id', id)
    } catch (err) {
      console.error('denver-capi-backfill: failed to stamp lead', id, err)
    }
  }

  return NextResponse.json({
    ok: failed === 0,
    total: all.length,
    sent,
    failed,
    already_sent: alreadySent,
    skipped_no_contact: noContact,
    older_than_7_days: stale,
    ...(testEventCode ? { test_event_code: testEventCode } : {}),
    errors: errors.length > 0 ? errors.slice(0, 5) : undefined,
  })
}
