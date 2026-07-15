import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { sendLeadEmail } from '@/lib/send-lead-email'
import { forwardLeadToGhl } from '@/lib/ghl-forward'
import type { Lead } from '@/lib/supabase'

// Peak Builders SAN DIEGO deck-building funnel.
//
// Leads forward to a DEDICATED GoHighLevel inbound webhook for the decks funnel
// (GHL_PEAKBUILDERS_SANDIEGO_DECKS_WEBHOOK_URL), kept separate from the San Diego
// roofing pipeline. Until that env var is set it falls back to the shared San
// Diego webhook (GHL_PEAKBUILDERS_WEBHOOK_URL) so no lead is ever dropped. The
// client tag stays 'peakbuilders' so email recipients + the full-details dump in
// send-lead-email are reused, and the landing_page / source_page fields keep
// deck leads distinguishable from roofing leads downstream.

interface IncomingLead {
  name?: string
  email?: string
  phone?: string
  zip_code?: string
  homeowner?: string
  ownership?: string
  deck_goals?: string[]
  interested_multiple?: string[]
  project_type?: string
  landing_page?: string
  page_url?: string
  submitted_at?: string
  utm_source?: string
  utm_medium?: string
  utm_campaign?: string
  utm_content?: string
  utm_term?: string
  fbclid?: string
  gclid?: string
  [key: string]: unknown
}

export async function POST(req: NextRequest) {
  let body: IncomingLead = {}
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const name = (body.name ?? '').toString().trim() || null
  // GHL maps a contact's name from first_name/last_name (no full_name field).
  // The deck quiz collects a single "Full Name", so split it here.
  const nameParts = (name ?? '').split(/\s+/).filter(Boolean)
  const firstName = nameParts[0] ?? null
  const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : null
  const email = (body.email ?? '').toString().trim().toLowerCase() || null
  const phone = (body.phone ?? '').toString().trim() || null
  const zip = (body.zip_code ?? '').toString().trim() || null

  // Deck goals selected in the quiz (already human-readable labels).
  const goals = (
    Array.isArray(body.deck_goals)
      ? body.deck_goals
      : Array.isArray(body.interested_multiple)
        ? body.interested_multiple
        : []
  )
    .map((g) => String(g).trim())
    .filter(Boolean)
  const projectType = (body.project_type ?? '').toString().trim() || (goals.join(', ') || null)
  const homeowner = (body.ownership ?? body.homeowner ?? '').toString().trim() || null

  if (!phone && !email) {
    return NextResponse.json({ error: 'phone_or_email_required' }, { status: 400 })
  }

  // Save to Supabase as backup (source='lovable' keeps it inside the existing
  // landing-page bucket; client='peakbuilders' reuses the San Diego routing for
  // the notification email + full-details dump).
  const rawData = {
    ...body,
    zip_code: zip,
    client: 'peakbuilders',
    received_at: new Date().toISOString(),
  }

  let insertedLead: Lead | null = null
  try {
    const { data, error } = await supabaseAdmin
      .from('leads')
      .insert({
        source: 'lovable',
        name,
        email,
        phone,
        message: null,
        raw_data: rawData,
        synced_to_sheets: false,
      })
      .select()
      .single()
    if (error) throw error
    insertedLead = data as Lead
  } catch (err) {
    console.error('peakbuilders-sandiego-decks supabase save failed:', err)
    // continue — the notification email is still attempted below
  }

  // Send notification email. The full "All details" dump for peakbuilders
  // clients guarantees every submitted field is included.
  if (insertedLead) {
    try {
      await sendLeadEmail(insertedLead)
    } catch (err) {
      console.error('peakbuilders-sandiego-decks sendLeadEmail failed:', err)
    }
  }

  // Compose the deck quiz answers into one human-readable blob for GHL
  // ({{contact.proj_details}}) — same single-field approach as the other routes.
  const projDetails =
    [
      homeowner && `Homeowner: ${homeowner}`,
      goals.length > 0 && `Deck goals: ${goals.join(', ')}`,
      zip && `ZIP code: ${zip}`,
    ]
      .filter(Boolean)
      .join('\n') || null

  // Forward to the dedicated decks GoHighLevel inbound webhook (falls back to the
  // shared San Diego webhook until the dedicated env var is configured).
  // Delivery status is tracked on the lead row so a transient failure is retried
  // by /api/cron/ghl-retry rather than silently lost.
  const decksGhlUrl =
    process.env.GHL_PEAKBUILDERS_SANDIEGO_DECKS_WEBHOOK_URL ||
    process.env.GHL_PEAKBUILDERS_WEBHOOK_URL
  const ghlPayload = {
    full_name: name,
    name,
    first_name: firstName,
    last_name: lastName,
    email,
    phone,
    zip,
    project_type: projectType,
    homeowner,
    deck_goals: goals.join(', ') || null,
    // All deck quiz answers dumped into one GHL field ({{contact.proj_details}}).
    proj_details: projDetails,
    page_url: body.page_url ?? null,
    landing_page: body.landing_page ?? 'sandiego_decks',
    utm_source: body.utm_source ?? null,
    utm_medium: body.utm_medium ?? null,
    utm_campaign: body.utm_campaign ?? null,
    utm_content: body.utm_content ?? null,
    utm_term: body.utm_term ?? null,
    fbclid: body.fbclid ?? null,
    gclid: body.gclid ?? null,
    submitted_at: body.submitted_at ?? new Date().toISOString(),
    // GHL contact lead.source — agency attribution.
    source: 'dror_gigi',
    // Mark the originating funnel so decks are distinguishable from roofing.
    source_page: 'peak-builders.net/sandiego_decks',
  }
  await forwardLeadToGhl({
    leadId: insertedLead?.id ?? null,
    ghlUrl: decksGhlUrl,
    payload: ghlPayload,
    label: 'peakbuilders-sandiego-decks',
  })

  return NextResponse.json({ ok: true })
}
