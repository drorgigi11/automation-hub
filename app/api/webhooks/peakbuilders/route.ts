import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { sendLeadEmail } from '@/lib/send-lead-email'
import { forwardLeadToGhl } from '@/lib/ghl-forward'
import type { Lead } from '@/lib/supabase'

interface IncomingLead {
  // Legacy field names (from internal landing page form)
  name?: string
  zip_code?: string
  help_type?: string
  // New field names (from external quiz/ad webhook)
  first_name?: string
  last_name?: string
  zip?: string
  project_type?: string
  timeline?: string
  // Qualifying quiz answer: 'yes' | 'no' homeowner in the San Diego area
  homeowner?: string
  // Instant-quote quiz answers
  financing?: string
  roof_pitch?: string
  roof_type?: string
  // Claimed the $1,000 in-home consultation offer (instant-quote step 7)
  wants_in_person?: boolean
  discount_offer?: number | null
  // Instant-quote roof report (satellite measurement + computed estimate)
  address?: string
  lat?: number | null
  lng?: number | null
  roof_area_m2?: number | null
  roof_sqft?: number | null
  roof_squares?: number | null
  roof_source?: string
  roof_complexity?: string
  material?: string
  estimate_low?: number | null
  estimate_high?: number | null
  // Shared
  email?: string
  phone?: string
  submitted_at?: string
  page_url?: string
  landing_page?: string
  referrer?: string
  source?: string
  utm_source?: string
  utm_medium?: string
  utm_campaign?: string
  utm_content?: string
  utm_term?: string
  utm_id?: string
  fbclid?: string
  gclid?: string
  ttclid?: string
  msclkid?: string
  // Ad-platform fields (FB/Google), accepted under multiple aliases
  campaign?: string
  campaign_name?: string
  ad_set?: string
  adset?: string
  adset_name?: string
  ad?: string
  ad_name?: string
  // Which Peak Builders landing variant the lead came from (e.g. 'financing')
  landing_variant?: string
  partial_id?: string
}

export async function POST(req: NextRequest) {
  let body: IncomingLead = {}
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const composedName = [body.first_name, body.last_name]
    .map((s) => (s ?? '').toString().trim())
    .filter(Boolean)
    .join(' ')
  const name = (body.name ?? '').toString().trim() || composedName || null
  // GHL maps a contact's name from first_name/last_name (no standard full_name
  // field). The instant-quote form only collects a single "Full Name", so split
  // it here when explicit first/last weren't provided — otherwise the contact
  // lands in GHL with no name.
  const nameParts = (name ?? '').split(/\s+/).filter(Boolean)
  const firstName = (body.first_name ?? '').toString().trim() || nameParts[0] || null
  const lastName =
    (body.last_name ?? '').toString().trim() || (nameParts.length > 1 ? nameParts.slice(1).join(' ') : null)
  const email = (body.email ?? '').toString().trim().toLowerCase() || null
  const phone = (body.phone ?? '').toString().trim() || null
  const zip = (body.zip ?? body.zip_code ?? '').toString().trim() || null
  const projectType = (body.project_type ?? body.help_type ?? '').toString().trim() || null
  const timeline = (body.timeline ?? '').toString().trim() || null
  const campaignName = (body.campaign_name ?? body.campaign ?? '').toString().trim() || null
  const adsetName = (body.adset_name ?? body.ad_set ?? body.adset ?? '').toString().trim() || null
  const adName = (body.ad_name ?? body.ad ?? '').toString().trim() || null

  if (!phone && !email) {
    return NextResponse.json({ error: 'phone_or_email_required' }, { status: 400 })
  }

  // Save to Supabase as backup (source='lovable' keeps it inside the existing
  // landing-page bucket; client tag distinguishes Peak Builders from Renovision).
  const rawData = {
    ...body,
    // Normalized aliases so downstream (email, sheets) can rely on stable keys
    zip_code: zip,
    project_type: projectType,
    timeline,
    campaign_name: campaignName,
    adset_name: adsetName,
    ad_name: adName,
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
    console.error('peakbuilders supabase save failed:', err)
    // continue — GHL forward + email still attempted
  }

  // Send notification email (recipients routed by client = 'peakbuilders')
  if (insertedLead) {
    try {
      await sendLeadEmail(insertedLead)
    } catch (err) {
      console.error('peakbuilders sendLeadEmail failed:', err)
    }
  }

  // Compose the full roof report into one human-readable blob for GHL
  // ({{contact.proj_details}}). Keeps every instant-quote detail in a single
  // field for now, so nothing from the satellite estimate is lost downstream.
  const num = (n: unknown): string | null => {
    const v = typeof n === 'number' ? n : parseFloat(String(n ?? ''))
    return Number.isFinite(v) ? v.toLocaleString('en-US') : null
  }
  const money = (n: unknown): string | null => {
    const f = num(n)
    return f ? `$${f}` : null
  }
  const roofSqft = num(body.roof_sqft)
  const roofSquares = num(body.roof_squares)
  const estLow = money(body.estimate_low)
  const estHigh = money(body.estimate_high)
  const projDetails =
    [
      body.address && `Address: ${body.address}`,
      roofSqft && `Roof size: ${roofSqft} sq ft${roofSquares ? ` (~${roofSquares} squares)` : ''}`,
      (estLow || estHigh) && `Instant estimate: ${estLow ?? '?'}–${estHigh ?? '?'}`,
      body.roof_pitch && `Roof pitch: ${body.roof_pitch}`,
      (body.roof_type ?? projectType) && `Roof type: ${body.roof_type ?? projectType}`,
      body.financing && `Financing: ${body.financing}`,
      // Always stated, both ways: sales needs to know a lead declined the visit,
      // not just infer it from a missing line.
      body.wants_in_person != null &&
        (body.wants_in_person
          ? 'Requested in-home estimate: YES ($1,000 discount offer)'
          : 'Requested in-home estimate: NO (online estimate only)'),
      body.homeowner && `Homeowner: ${body.homeowner}`,
      timeline && `Timeline: ${timeline}`,
      body.roof_complexity && `Roof complexity: ${body.roof_complexity}`,
      body.material && `Material: ${body.material}`,
      body.roof_source && `Measured by: ${body.roof_source}`,
      (body.lat != null && body.lng != null) && `Coordinates: ${body.lat}, ${body.lng}`,
    ]
      .filter(Boolean)
      .join('\n') || null

  // Forward to GoHighLevel inbound webhook. Delivery status is tracked on the
  // lead row so a transient GHL failure is retried by /api/cron/ghl-retry
  // rather than silently lost.
  const ghlPayload = {
    full_name: name,
    name,
    first_name: firstName,
    last_name: lastName,
    email,
    phone,
    zip,
    project_type: projectType,
    timeline,
    homeowner: (body.homeowner ?? '').toString().trim() || null,
    financing: (body.financing ?? '').toString().trim() || null,
    roof_pitch: (body.roof_pitch ?? '').toString().trim() || null,
    roof_type: (body.roof_type ?? '').toString().trim() || null,
    wants_in_person: body.wants_in_person === true,
    discount_offer: body.discount_offer ?? null,
    // Full roof report dumped into one GHL field ({{contact.proj_details}}).
    proj_details: projDetails,
    page_url: body.page_url ?? null,
    landing_page: body.landing_page ?? null,
    referrer: body.referrer ?? null,
    utm_source: body.utm_source ?? null,
    utm_medium: body.utm_medium ?? null,
    utm_campaign: body.utm_campaign ?? null,
    utm_content: body.utm_content ?? null,
    utm_term: body.utm_term ?? null,
    utm_id: body.utm_id ?? null,
    campaign: campaignName,
    campaign_name: campaignName,
    ad_set: adsetName,
    adset_name: adsetName,
    ad: adName,
    ad_name: adName,
    fbclid: body.fbclid ?? null,
    gclid: body.gclid ?? null,
    ttclid: body.ttclid ?? null,
    msclkid: body.msclkid ?? null,
    submitted_at: body.submitted_at ?? new Date().toISOString(),
    // GHL contact lead.source — tag everything from this funnel as dror_gigi.
    source: 'dror_gigi',
    // Preserve the original page/source that the lead came in on.
    source_page: body.source ?? 'peak-builders.net',
    landing_variant: body.landing_variant ?? null,
  }
  await forwardLeadToGhl({
    leadId: insertedLead?.id ?? null,
    ghlUrl: process.env.GHL_PEAKBUILDERS_WEBHOOK_URL,
    payload: ghlPayload,
    label: 'peakbuilders',
  })

  return NextResponse.json({ ok: true })
}
