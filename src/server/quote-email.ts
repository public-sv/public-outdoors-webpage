import 'server-only'
import type { QuoteCreationRequest, QuoteCreationResponse } from '../lib/quote'
import { publicEmailLogoAttachment, publicEmailLogoHtml } from './email-branding'

const RESEND_EMAILS_URL = 'https://api.resend.com/emails'
const DEFAULT_QUOTE_EMAIL_FROM = 'PUBLIC Outdoors <cotizaciones@publicoutdoors.com>'
const REQUEST_TIMEOUT_MS = 15_000

type JsonRecord = Record<string, unknown>

export class QuoteEmailConfigurationError extends Error {}
export class QuoteEmailDeliveryError extends Error {}

export type QuoteSalesContactId = 'iris' | 'zayda'

export interface QuoteEmailOverviewItem {
  medium: string
  locationName: string
  quantity: number
}

function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;',
  })[character] ?? character)
}

function emailConfiguration() {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  if (!apiKey) throw new QuoteEmailConfigurationError('RESEND_API_KEY is not configured')

  const from = process.env.QUOTE_EMAIL_FROM?.trim() || DEFAULT_QUOTE_EMAIL_FROM
  if (from.length > 320 || !from.includes('@')) {
    throw new QuoteEmailConfigurationError('QUOTE_EMAIL_FROM is invalid')
  }

  const salesContacts = {
    iris: {
      name: 'Iris Quinteros',
      email: process.env.QUOTE_EMAIL_IRIS?.trim() ?? '',
    },
    zayda: {
      name: 'Zayda Reyes',
      email: process.env.QUOTE_EMAIL_ZAYDA?.trim() ?? '',
    },
  } satisfies Record<QuoteSalesContactId, { name: string; email: string }>

  for (const [id, contact] of Object.entries(salesContacts)) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email)) {
      throw new QuoteEmailConfigurationError(`QUOTE_EMAIL_${id.toUpperCase()} is invalid`)
    }
  }

  return { apiKey, from, salesContacts }
}

export function assertQuoteEmailConfigured() {
  emailConfiguration()
}

function quoteExpiryLabel(expiresAt: string) {
  return new Intl.DateTimeFormat('es-SV', {
    dateStyle: 'long',
    timeZone: 'America/El_Salvador',
  }).format(new Date(expiresAt))
}

function overviewHtml(overview: QuoteEmailOverviewItem[]) {
  return overview.map((item) => `
    <tr>
      <td style="padding:12px 0;border-bottom:1px solid #514b4d">
        <strong style="display:block;font-size:14px">${escapeHtml(item.medium)}</strong>
        <span style="color:#b9b5b6;font-size:12px">${escapeHtml(item.locationName)}</span>
      </td>
      <td style="padding:12px 0;border-bottom:1px solid #514b4d;text-align:right;font-size:14px">${item.quantity}</td>
    </tr>`).join('')
}

function overviewText(overview: QuoteEmailOverviewItem[]) {
  return overview
    .map((item) => `- ${item.quantity} × ${item.medium} — ${item.locationName}`)
    .join('\n')
}

function emailShell(content: string) {
  return `<!doctype html>
<html lang="es">
  <body bgcolor="#231f20" style="margin:0;background:#231f20;color:#ffffff;font-family:Arial,Helvetica,sans-serif">
    <div style="max-width:640px;margin:0 auto;padding:48px 24px;background:#231f20">
      ${publicEmailLogoHtml(40)}
      ${content}
      <hr style="margin:40px 0 20px;border:0;border-top:1px solid #514b4d">
      <p style="margin:0;color:#999496;font-size:12px;line-height:1.6">PUBLIC Outdoors · El Salvador<br>cotizaciones@publicoutdoors.com</p>
    </div>
  </body>
</html>`
}

function customerEmailHtml(
  request: QuoteCreationRequest,
  quote: QuoteCreationResponse,
  overview: QuoteEmailOverviewItem[],
  salesContactName: string,
) {
  const expiry = escapeHtml(quoteExpiryLabel(quote.expiresAt))
  return emailShell(`
      <p style="margin:0 0 12px;color:#b9b5b6;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase">Tu próxima campaña</p>
      <h1 style="margin:0 0 28px;font-size:42px;line-height:.95;letter-spacing:-.05em">Recibimos tu<br>cotización.</h1>
      <p style="margin:0 0 16px;font-size:16px;line-height:1.6">Hola, ${escapeHtml(request.customer.name)}.</p>
      <p style="margin:0 0 24px;color:#d8d5d6;font-size:15px;line-height:1.65">PUBLIC recibió tu solicitud. ${escapeHtml(salesContactName)} revisará la disponibilidad y podrá ayudarte con los siguientes pasos.</p>
      <table role="presentation" style="width:100%;margin:0 0 24px;border-collapse:collapse">
        <tr><th style="padding:0 0 8px;text-align:left;color:#b9b5b6;font-size:11px;letter-spacing:.12em;text-transform:uppercase">Selección</th><th style="padding:0 0 8px;text-align:right;color:#b9b5b6;font-size:11px;letter-spacing:.12em;text-transform:uppercase">Cantidad</th></tr>
        ${overviewHtml(overview)}
      </table>
      <div style="margin:0 0 28px;padding:18px 20px;border-left:3px solid #5ab947;background:#2e292b">
        <p style="margin:0 0 6px;color:#b9b5b6;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase">Idea de campaña</p>
        <p style="margin:0;font-size:15px;line-height:1.5">${escapeHtml(request.campaign.idea)}</p>
      </div>
      <a href="${escapeHtml(quote.downloadUrl)}" style="display:inline-block;padding:15px 24px;border-radius:999px;background:#ffffff;color:#231f20;font-size:12px;font-weight:800;letter-spacing:.1em;text-decoration:none;text-transform:uppercase">Descargar cotización</a>
      <p style="margin:18px 0 0;color:#999496;font-size:12px;line-height:1.5">El enlace estará disponible hasta el ${expiry}. El PDF también está adjunto a este correo.</p>`)
}

function customerEmailText(
  request: QuoteCreationRequest,
  quote: QuoteCreationResponse,
  overview: QuoteEmailOverviewItem[],
  salesContactName: string,
) {
  return [
    `Hola, ${request.customer.name}.`,
    `PUBLIC recibió tu solicitud de cotización. ${salesContactName} revisará la disponibilidad y podrá ayudarte con los siguientes pasos.`,
    `Tu selección:\n${overviewText(overview)}`,
    `Idea de campaña: ${request.campaign.idea}`,
    `Descargar cotización: ${quote.downloadUrl}`,
    `El enlace estará disponible hasta el ${quoteExpiryLabel(quote.expiresAt)}. También incluimos el PDF adjunto.`,
    'PUBLIC Outdoors · El Salvador',
  ].join('\n\n')
}

function salesEmailHtml(
  request: QuoteCreationRequest,
  quote: QuoteCreationResponse,
  overview: QuoteEmailOverviewItem[],
  salesContactName: string,
) {
  return emailShell(`
      <p style="margin:0 0 12px;color:#b9b5b6;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase">Nueva solicitud</p>
      <h1 style="margin:0 0 28px;font-size:42px;line-height:.95;letter-spacing:-.05em">Nueva cotización<br>para revisar.</h1>
      <p style="margin:0 0 16px;font-size:16px;line-height:1.6">Hola, ${escapeHtml(salesContactName.split(' ')[0])}.</p>
      <p style="margin:0 0 24px;color:#d8d5d6;font-size:15px;line-height:1.65"><strong>${escapeHtml(request.customer.name)}</strong> preparó una cotización desde el sitio web.</p>
      <div style="margin:0 0 24px;padding:18px 20px;background:#2e292b;font-size:14px;line-height:1.7">
        <strong>Correo:</strong> ${escapeHtml(request.customer.email)}<br>
        ${request.customer.phone ? `<strong>Teléfono:</strong> ${escapeHtml(request.customer.phone)}<br>` : ''}
        <strong>Idea:</strong> ${escapeHtml(request.campaign.idea)}
      </div>
      <table role="presentation" style="width:100%;margin:0 0 28px;border-collapse:collapse">
        <tr><th style="padding:0 0 8px;text-align:left;color:#b9b5b6;font-size:11px;letter-spacing:.12em;text-transform:uppercase">Selección</th><th style="padding:0 0 8px;text-align:right;color:#b9b5b6;font-size:11px;letter-spacing:.12em;text-transform:uppercase">Cantidad</th></tr>
        ${overviewHtml(overview)}
      </table>
      <a href="${escapeHtml(quote.downloadUrl)}" style="display:inline-block;padding:15px 24px;border-radius:999px;background:#ffffff;color:#231f20;font-size:12px;font-weight:800;letter-spacing:.1em;text-decoration:none;text-transform:uppercase">Abrir cotización</a>`)
}

function salesEmailText(
  request: QuoteCreationRequest,
  quote: QuoteCreationResponse,
  overview: QuoteEmailOverviewItem[],
  salesContactName: string,
) {
  return [
    `Hola, ${salesContactName.split(' ')[0]}.`,
    `${request.customer.name} preparó una cotización desde el sitio web.`,
    `Correo: ${request.customer.email}`,
    request.customer.phone ? `Teléfono: ${request.customer.phone}` : '',
    `Idea de campaña: ${request.campaign.idea}`,
    `Selección:\n${overviewText(overview)}`,
    `Abrir cotización: ${quote.downloadUrl}`,
  ].filter(Boolean).join('\n\n')
}

async function sendResendEmail({
  apiKey,
  attachmentFilename,
  attachmentUrl,
  from,
  html,
  idempotencyKey,
  subject,
  text,
  to,
}: {
  apiKey: string
  attachmentFilename: string
  attachmentUrl: string
  from: string
  html: string
  idempotencyKey: string
  subject: string
  text: string
  to: string
}) {
  const response = await fetch(RESEND_EMAILS_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html,
      text,
      attachments: [
        publicEmailLogoAttachment,
        { path: attachmentUrl, filename: attachmentFilename },
      ],
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })

  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = isRecord(payload) && typeof payload.message === 'string'
      ? payload.message
      : `Resend returned ${response.status}`
    throw new QuoteEmailDeliveryError(detail)
  }
  if (!isRecord(payload) || typeof payload.id !== 'string' || !payload.id) {
    throw new QuoteEmailDeliveryError('Resend returned an invalid response')
  }
  return payload.id
}

export async function sendQuoteEmails(
  request: QuoteCreationRequest,
  quote: QuoteCreationResponse,
  salesContactId: QuoteSalesContactId,
  overview: QuoteEmailOverviewItem[],
) {
  const { apiKey, from, salesContacts } = emailConfiguration()
  const safeQuoteId = quote.quoteId.replace(/[^a-z0-9_-]/gi, '-').slice(0, 80)
  const salesContact = salesContacts[salesContactId]
  const attachment = {
    attachmentFilename: `cotizacion-public-${safeQuoteId}.pdf`,
    attachmentUrl: quote.downloadUrl,
  }

  const [customerEmailId, salesEmailId] = await Promise.all([
    sendResendEmail({
      apiKey,
      from,
      to: request.customer.email,
      subject: 'PUBLIC recibió tu solicitud de cotización',
      html: customerEmailHtml(request, quote, overview, salesContact.name),
      text: customerEmailText(request, quote, overview, salesContact.name),
      idempotencyKey: `public-quote/${safeQuoteId}/customer`,
      ...attachment,
    }),
    sendResendEmail({
      apiKey,
      from,
      to: salesContact.email,
      subject: `Nueva cotización de ${request.customer.name}`,
      html: salesEmailHtml(request, quote, overview, salesContact.name),
      text: salesEmailText(request, quote, overview, salesContact.name),
      idempotencyKey: `public-quote/${safeQuoteId}/sales/${salesContactId}`,
      ...attachment,
    }),
  ])

  return { customerEmailId, salesContactName: salesContact.name, salesEmailId }
}
