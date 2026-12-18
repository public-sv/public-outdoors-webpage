import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      service: 'public-outdoors',
      catalogConfigured: Boolean(
        process.env.CATALOG_API_URL && process.env.CATALOG_API_KEY,
      ),
      quoteConfigured: Boolean(
        process.env.QUOTE_API_URL && process.env.CATALOG_API_KEY,
      ),
      quoteEmailConfigured: Boolean(
        process.env.RESEND_API_KEY
          && process.env.QUOTE_EMAIL_IRIS
          && process.env.QUOTE_EMAIL_ZAYDA,
      ),
      timestamp: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
