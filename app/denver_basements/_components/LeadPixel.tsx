'use client'

import { useEffect } from 'react'

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void
  }
}

/**
 * Fires the Meta `Lead` conversion once the page mounts.
 *
 * Mounted on the Denver thank-you page. The pixel script (loaded in the layout) can lag behind
 * React hydration, so we retry on a short backoff until `fbq` is ready — same pattern as the
 * Peak Builders San Diego thank-you page. Peak Builders shares one pixel across all pages, so this
 * Lead lands on the same pixel as San Diego by design.
 */
export default function LeadPixel() {
  useEffect(() => {
    let tracked = false
    const timeouts: ReturnType<typeof setTimeout>[] = []

    const trackLead = () => {
      if (!tracked && typeof window.fbq === 'function') {
        window.fbq('track', 'Lead')
        tracked = true
        timeouts.forEach(clearTimeout)
        return true
      }
      return false
    }

    if (trackLead()) return

    const retryDelays = [100, 300, 500, 1000, 2000]
    retryDelays.forEach(delay => { timeouts.push(setTimeout(trackLead, delay)) })
    return () => timeouts.forEach(clearTimeout)
  }, [])

  return null
}
