import { supabaseAdmin } from '@/lib/supabase-admin'

// Forwards a lead to a GoHighLevel inbound webhook and records the outcome on
// the lead row (inside raw_data, since the leads table has no dedicated GHL
// column). On failure the exact payload is stashed in `ghl_pending_payload` so
// the /api/cron/ghl-retry cron can re-send it verbatim — turning the old
// fire-and-forget forward into a delivery with a safety net.
//
// Status keys written to raw_data:
//   ghl_forwarded:        boolean  — true once GHL accepted the lead
//   ghl_forwarded_at:     ISO      — when it succeeded
//   ghl_attempts:         number   — total delivery attempts so far
//   ghl_last_attempt_at:  ISO      — last attempt time
//   ghl_error:            string   — last failure reason (cleared on success)
//   ghl_pending_payload:  object   — payload to retry (cleared on success)

interface ForwardArgs {
  leadId: string | null
  ghlUrl: string | undefined
  payload: Record<string, unknown>
  label: string
}

export async function forwardLeadToGhl({ leadId, ghlUrl, payload, label }: ForwardArgs): Promise<boolean> {
  if (!ghlUrl) {
    console.warn(`${label}: GHL webhook URL not configured — lead saved to Supabase only`)
    await markGhlStatus(leadId, { ok: false, payload, error: 'webhook_not_configured' })
    return false
  }
  try {
    const res = await fetch(ghlUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      console.error(`${label} GHL webhook returned non-ok:`, res.status, text)
      await markGhlStatus(leadId, { ok: false, payload, error: `status ${res.status}` })
      return false
    }
    await markGhlStatus(leadId, { ok: true })
    return true
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error(`${label} GHL webhook fetch failed:`, msg)
    await markGhlStatus(leadId, { ok: false, payload, error: msg })
    return false
  }
}

async function markGhlStatus(
  leadId: string | null,
  result: { ok: boolean; payload?: Record<string, unknown>; error?: string },
): Promise<void> {
  if (!leadId) return
  try {
    // Read-merge-write so we only touch the GHL keys and never clobber the rest
    // of raw_data (or the row's other columns, which we don't update here).
    const { data } = await supabaseAdmin.from('leads').select('raw_data').eq('id', leadId).single()
    const raw = (data?.raw_data ?? {}) as Record<string, unknown>
    const attempts = typeof raw.ghl_attempts === 'number' ? raw.ghl_attempts : 0
    const now = new Date().toISOString()
    const merged: Record<string, unknown> = {
      ...raw,
      ghl_forwarded: result.ok,
      ghl_attempts: attempts + 1,
      ghl_last_attempt_at: now,
    }
    if (result.ok) {
      merged.ghl_forwarded_at = now
      delete merged.ghl_pending_payload
      delete merged.ghl_error
    } else {
      if (result.payload) merged.ghl_pending_payload = result.payload
      if (result.error) merged.ghl_error = result.error
    }
    await supabaseAdmin.from('leads').update({ raw_data: merged }).eq('id', leadId)
  } catch (err) {
    console.error('markGhlStatus failed:', err instanceof Error ? err.message : String(err))
  }
}
