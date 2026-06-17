import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { forwardLeadToGhl } from '@/lib/ghl-forward'
import type { Lead } from '@/lib/supabase'

// Safety net for the GoHighLevel hand-off. The webhook routes
// (app/api/webhooks/peakbuilders, app/api/denver_basements/lead) mark each lead
// `ghl_forwarded: true|false` in raw_data and stash the exact payload on
// failure. This cron re-sends every lead still marked false, so a transient GHL
// outage no longer means a permanently lost lead — mirrors the FB-webhook cron.
//
// Scheduled every 15 min via vercel.json. Only leads created after this feature
// shipped carry the marker, so historical rows are never re-blasted to GHL.

// Which inbound webhook each client's leads belong to.
const WEBHOOK_ENV_BY_CLIENT: Record<string, string> = {
  peakbuilders: 'GHL_PEAKBUILDERS_WEBHOOK_URL',
  'peakbuilders-denver': 'GHL_PEAKBUILDERS_DENVER_WEBHOOK_URL',
}

const RETRY_WINDOW_DAYS = 7
const MAX_ATTEMPTS = 20

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const since = new Date(Date.now() - RETRY_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()

  const { data: leads, error } = await supabaseAdmin
    .from('leads')
    .select('*')
    .filter('raw_data->>ghl_forwarded', 'eq', 'false')
    .gte('created_at', since)
    .order('created_at', { ascending: true })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  if (!leads || leads.length === 0) {
    return NextResponse.json({ ok: true, message: 'No pending GHL leads', resent: 0, failed: 0 })
  }

  let resent = 0
  let failed = 0
  let skipped = 0
  const errors: string[] = []

  for (const lead of leads as Lead[]) {
    const raw = (lead.raw_data ?? {}) as Record<string, unknown>
    const client = String(raw.client ?? '')
    const envKey = WEBHOOK_ENV_BY_CLIENT[client]
    const payload = raw.ghl_pending_payload as Record<string, unknown> | undefined
    const attempts = typeof raw.ghl_attempts === 'number' ? raw.ghl_attempts : 0

    // Skip rows we can't action: unknown client, no stashed payload, or a lead
    // that has already exhausted its retries (likely a permanent GHL rejection).
    if (!envKey || !payload || attempts >= MAX_ATTEMPTS) {
      skipped++
      continue
    }

    const ok = await forwardLeadToGhl({
      leadId: lead.id,
      ghlUrl: process.env[envKey],
      payload,
      label: `${client}/retry`,
    })
    if (ok) {
      resent++
    } else {
      failed++
      errors.push(`Lead ${lead.id} (${client}) retry failed`)
    }
  }

  return NextResponse.json({
    ok: true,
    total: leads.length,
    resent,
    failed,
    skipped,
    errors: errors.length > 0 ? errors : undefined,
  })
}
