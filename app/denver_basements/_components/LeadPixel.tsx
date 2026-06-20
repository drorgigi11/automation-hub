'use client'

import { useEffect } from 'react'

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void
  }
}

/**
 * Fires the Meta `Lead` conversion once on the Denver thank-you page.
 *
 * The pixel init lives in the Denver layout with strategy="afterInteractive", so fbq may not be
 * ready on first paint — retry on a short backoff until it is (same approach as the San Diego
 * thank-you page). Without this the funnel only ever reports PageView and Meta records no
 * conversions. Rendered from the thank-you page (a server component) so its metadata stays intact.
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
