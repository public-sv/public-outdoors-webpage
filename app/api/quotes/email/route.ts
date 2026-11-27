import { NextResponse } from 'next/server'
import {
  createQuote,
  parseQuoteCreationRequest,
  QuoteConfigurationError,
  QuoteRequestError,
} from '../../../../src/server/quote-api'
import {
  assertQuoteEmailConfigured,
  type QuoteEmailOverviewItem,
  QuoteEmailConfigurationError,
  QuoteEmailDeliveryError,
  type QuoteSalesContactId,
  sendQuoteEmails,
} from '../../../../src/server/quote-email'

const MAX_REQUEST_BYTES = 32 * 1024

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type JsonRecord = Record<string, unknown>

function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function overviewText(value: unknown, field: string, maximum: number) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maximum) {
    throw new QuoteRequestError(`${field} is invalid`)
  }
  return value.trim()
}

function parseEmailRequest(value: unknown) {
  if (!isRecord(value) || !('quoteRequest' in value)) {
    throw new QuoteRequestError('Invalid quote email request')
  }
  if (value.salesContact !== 'iris' && value.salesContact !== 'zayda') {
    throw new QuoteRequestError('salesContact must be iris or zayda')
  }
  if (!Array.isArray(value.overview) || !value.overview.length || value.overview.length > 50) {
    throw new QuoteRequestError('Between 1 and 50 overview items are required')
  }

  const quoteRequest = parseQuoteCreationRequest(value.quoteRequest)
  const overview: QuoteEmailOverviewItem[] = value.overview.map((item, index) => {
    if (!isRecord(item)) throw new QuoteRequestError(`overview[${index}] is invalid`)
    if (!Number.isInteger(item.quantity) || Number(item.quantity) < 1) {
      throw new QuoteRequestError(`overview[${index}].quantity is invalid`)
    }
    return {
      medium: overviewText(item.medium, `overview[${index}].medium`, 200),
      locationName: overviewText(item.locationName, `overview[${index}].locationName`, 200),
      quantity: Number(item.quantity),
    }
  })
  if (overview.length !== quoteRequest.selections.length) {
    throw new QuoteRequestError('Overview must match quote selections')
  }

  return {
    overview,
    quoteRequest,
    salesContact: value.salesContact as QuoteSalesContactId,
  }
}

function isAllowedBrowserOrigin(request: Request) {
  if (process.env.NODE_ENV !== 'production') return true

  const origin = request.headers.get('origin')
  if (!origin) return false

  let originUrl: URL
  try {
    originUrl = new URL(origin)
  } catch {
    return false
  }

  const allowedOrigins = new Set([new URL(request.url).origin])
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL
  if (configuredSiteUrl) {
    try {
      allowedOrigins.add(new URL(configuredSiteUrl).origin)
    } catch {
      // Invalid public site configuration cannot grant access.
    }
  }

  if (allowedOrigins.has(originUrl.origin)) return true

  const netlifySiteName = process.env.SITE_NAME?.trim().toLowerCase()
  if (!netlifySiteName || originUrl.protocol !== 'https:' || originUrl.port) return false

  const netlifySiteHost = `${netlifySiteName}.netlify.app`
  const originHost = originUrl.hostname.toLowerCase()
  return originHost === netlifySiteHost || originHost.endsWith(`--${netlifySiteHost}`)
}

export async function POST(request: Request) {
  try {
    if (!isAllowedBrowserOrigin(request)) {
      return NextResponse.json({ error: 'Forbidden origin' }, { status: 403 })
    }

    const contentType = request.headers.get('content-type') ?? ''
    if (!contentType.includes('application/json')) {
      return NextResponse.json(
        { error: 'Content-Type must be application/json' },
        { status: 415 },
      )
    }

    const declaredLength = Number(request.headers.get('content-length') ?? 0)
    if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BYTES) {
      return NextResponse.json({ error: 'Request body is too large' }, { status: 413 })
    }

    const body = await request.text()
    if (Buffer.byteLength(body, 'utf8') > MAX_REQUEST_BYTES) {
      return NextResponse.json({ error: 'Request body is too large' }, { status: 413 })
    }

    const { overview, quoteRequest, salesContact } = parseEmailRequest(JSON.parse(body))
    assertQuoteEmailConfigured()
    const quote = await createQuote(quoteRequest)
    const email = await sendQuoteEmails(quoteRequest, quote, salesContact, overview)

    return NextResponse.json(
      {
        quote,
        customerEmailId: email.customerEmailId,
        salesContactName: email.salesContactName,
        salesEmailId: email.salesEmailId,
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
    }
    if (error instanceof QuoteConfigurationError || error instanceof QuoteEmailConfigurationError) {
      return NextResponse.json(
        { error: 'El servicio de correo no está configurado.' },
        { status: 503 },
      )
    }
    if (error instanceof QuoteRequestError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof QuoteEmailDeliveryError) {
      console.error('Resend quote email failed', error.message)
      return NextResponse.json(
        { error: 'No fue posible enviar la cotización por correo.' },
        { status: 502 },
      )
    }

    console.error('Quote email request failed', error)
    return NextResponse.json(
      { error: 'El servicio de correo no está disponible temporalmente.' },
      { status: 502 },
    )
  }
}
