import 'server-only'
import { publicEmailLogoAttachment, publicEmailLogoHtml } from './email-branding'

const RESEND_EMAILS_URL = 'https://api.resend.com/emails'
const DEFAULT_CONTACT_EMAIL_FROM = 'PUBLIC Website <cotizaciones@publicoutdoors.com>'
const DEFAULT_CONTACT_EMAIL_TO = 'marketing@publicsv.net'
const REQUEST_TIMEOUT_MS = 15_000

type JsonRecord = Record<string, unknown>
type ContactSalesContactId = 'iris' | 'zayda'

export class ContactEmailConfigurationError extends Error {}
export class ContactEmailDeliveryError extends Error {}

export interface ContactEmailDraft {
  email: string
  message: string
  name: string
  subject: string
  submissionId: string
  salesContact?: ContactSalesContactId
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

function requiredText(
  record: JsonRecord,
  field: keyof ContactEmailDraft,
  maximum: number,
) {
  const value = record[field]
  if (typeof value !== 'string') throw new ContactEmailDeliveryError(`${field} is invalid`)
  const normalized = value.trim()
  if (!normalized || normalized.length > maximum) {
    throw new ContactEmailDeliveryError(`${field} is invalid`)
  }
  return normalized
}

export function parseContactEmailDraft(value: unknown): ContactEmailDraft {
  if (!isRecord(value)) throw new ContactEmailDeliveryError('Invalid contact email request')

  const draft = {
    email: requiredText(value, 'email', 254).toLowerCase(),
    message: requiredText(value, 'message', 5_000),
    name: requiredText(value, 'name', 120),
    subject: requiredText(value, 'subject', 160),
    submissionId: requiredText(value, 'submissionId', 80),
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email)) {
    throw new ContactEmailDeliveryError('email is invalid')
  }
  if (!/^[a-z0-9-]{20,80}$/i.test(draft.submissionId)) {
    throw new ContactEmailDeliveryError('submissionId is invalid')
  }

  const salesContact = value.salesContact
  if (salesContact !== undefined && salesContact !== 'iris' && salesContact !== 'zayda') {
    throw new ContactEmailDeliveryError('salesContact is invalid')
  }

  return {
    ...draft,
    ...(salesContact ? { salesContact } : {}),
  }
}

function contactEmailConfiguration(salesContact?: ContactSalesContactId) {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  if (!apiKey) throw new ContactEmailConfigurationError('RESEND_API_KEY is not configured')

  const from = process.env.CONTACT_EMAIL_FROM?.trim()
    || process.env.QUOTE_EMAIL_FROM?.trim()
    || DEFAULT_CONTACT_EMAIL_FROM
  const to = salesContact
    ? process.env[`QUOTE_EMAIL_${salesContact.toUpperCase()}`]?.trim() ?? ''
    : process.env.CONTACT_EMAIL_TO?.trim() || DEFAULT_CONTACT_EMAIL_TO
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

  if (from.length > 320 || !from.includes('@')) {
    throw new ContactEmailConfigurationError('CONTACT_EMAIL_FROM is invalid')
  }
  if (!emailPattern.test(to)) {
    throw new ContactEmailConfigurationError(
      salesContact
        ? `QUOTE_EMAIL_${salesContact.toUpperCase()} is invalid`
        : 'CONTACT_EMAIL_TO is invalid',
    )
  }

  return { apiKey, from, to }
}

function emailHtml(draft: ContactEmailDraft) {
  return `<!doctype html>
<html lang="es">
  <body bgcolor="#231f20" style="margin:0;background:#231f20;color:#ffffff;font-family:Arial,Helvetica,sans-serif">
    <div style="max-width:640px;margin:0 auto;padding:48px 24px;background:#231f20">
      ${publicEmailLogoHtml(36)}
      <p style="margin:0 0 10px;color:#b9b5b6;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase">Nuevo mensaje desde el sitio web</p>
      <h1 style="margin:0 0 28px;font-size:38px;line-height:1;letter-spacing:-.045em">${escapeHtml(draft.subject)}</h1>
      <div style="margin:0 0 28px;padding:18px 20px;background:#2e292b;font-size:14px;line-height:1.7">
        <strong>Nombre:</strong> ${escapeHtml(draft.name)}<br>
        <strong>Correo:</strong> ${escapeHtml(draft.email)}
      </div>
      <div style="white-space:pre-wrap;font-size:16px;line-height:1.65">${escapeHtml(draft.message)}</div>
      <hr style="margin:40px 0 20px;border:0;border-top:1px solid #514b4d">
      <p style="margin:0;color:#999496;font-size:12px;line-height:1.6">PUBLIC Outdoors · Formulario de contacto web</p>
    </div>
  </body>
</html>`
}

function emailText(draft: ContactEmailDraft) {
  return [
    'Nuevo mensaje desde el sitio web de PUBLIC',
    `Asunto: ${draft.subject}`,
    `Nombre: ${draft.name}`,
    `Correo: ${draft.email}`,
    draft.message,
  ].join('\n\n')
}

function customerConfirmationContent(draft: ContactEmailDraft) {
  if (draft.salesContact) {
    return {
      eyebrow: 'Consulta de disponibilidad',
      heading: 'Recibimos tu<br>consulta.',
      message: 'PUBLIC recibió tu consulta de disponibilidad. Nuestro equipo la revisará y se pondrá en contacto contigo para ayudarte con los siguientes pasos.',
      subject: 'PUBLIC recibió tu consulta de disponibilidad',
      summaryLabel: 'Tu consulta',
    }
  }

  return {
    eyebrow: 'Mensaje recibido',
    heading: 'Gracias por<br>escribirnos.',
    message: 'PUBLIC recibió tu mensaje. Nuestro equipo lo revisará y se pondrá en contacto contigo para ayudarte con los siguientes pasos.',
    subject: 'PUBLIC recibió tu mensaje',
    summaryLabel: 'Tu mensaje',
  }
}

function customerConfirmationHtml(draft: ContactEmailDraft) {
  const content = customerConfirmationContent(draft)
  return `<!doctype html>
<html lang="es">
  <body bgcolor="#231f20" style="margin:0;background:#231f20;color:#ffffff;font-family:Arial,Helvetica,sans-serif">
    <div style="max-width:640px;margin:0 auto;padding:48px 24px;background:#231f20">
      ${publicEmailLogoHtml(40)}
      <p style="margin:0 0 12px;color:#b9b5b6;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase">${content.eyebrow}</p>
      <h1 style="margin:0 0 28px;font-size:42px;line-height:.95;letter-spacing:-.05em">${content.heading}</h1>
      <p style="margin:0 0 16px;font-size:16px;line-height:1.6">Hola, ${escapeHtml(draft.name)}.</p>
      <p style="margin:0 0 24px;color:#d8d5d6;font-size:15px;line-height:1.65">${content.message}</p>
      <div style="margin:0 0 28px;padding:18px 20px;border-left:3px solid #5ab947;background:#2e292b">
        <p style="margin:0 0 6px;color:#b9b5b6;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase">${content.summaryLabel}</p>
        <p style="margin:0;font-size:15px;line-height:1.5">${escapeHtml(draft.subject)}</p>
      </div>
      <p style="margin:0;color:#b9b5b6;font-size:13px;line-height:1.6">Responderemos directamente a ${escapeHtml(draft.email)}.</p>
      <hr style="margin:40px 0 20px;border:0;border-top:1px solid #514b4d">
      <p style="margin:0;color:#999496;font-size:12px;line-height:1.6">PUBLIC Outdoors · El Salvador<br>cotizaciones@publicoutdoors.com</p>
    </div>
  </body>
</html>`
}

function customerConfirmationText(draft: ContactEmailDraft) {
  const content = customerConfirmationContent(draft)
  return [
    `Hola, ${draft.name}.`,
    content.message,
    `${content.summaryLabel}: ${draft.subject}`,
    `Responderemos directamente a ${draft.email}.`,
    'PUBLIC Outdoors · El Salvador',
  ].join('\n\n')
}

async function sendResendEmail({
  apiKey,
  from,
  html,
  idempotencyKey,
  replyTo,
  subject,
  text,
  to,
}: {
  apiKey: string
  from: string
  html: string
  idempotencyKey: string
  replyTo?: string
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
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject,
      html,
      text,
      attachments: [publicEmailLogoAttachment],
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })

  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = isRecord(payload) && typeof payload.message === 'string'
      ? payload.message
      : `Resend returned ${response.status}`
    throw new ContactEmailDeliveryError(detail)
  }
  if (!isRecord(payload) || typeof payload.id !== 'string' || !payload.id) {
    throw new ContactEmailDeliveryError('Resend returned an invalid response')
  }

  return payload.id
}

export async function sendContactEmail(draft: ContactEmailDraft) {
  const { apiKey, from, to } = contactEmailConfiguration(draft.salesContact)
  const internalEmail = sendResendEmail({
    apiKey,
    from,
    to,
    replyTo: draft.email,
    subject: `Contacto web · ${draft.subject}`,
    html: emailHtml(draft),
    text: emailText(draft),
    idempotencyKey: `public-contact/${draft.submissionId}${draft.salesContact ? `/${draft.salesContact}` : ''}`,
  })
  const confirmation = customerConfirmationContent(draft)

  const [internalEmailId] = await Promise.all([
    internalEmail,
    sendResendEmail({
      apiKey,
      from,
      to: draft.email,
      subject: confirmation.subject,
      html: customerConfirmationHtml(draft),
      text: customerConfirmationText(draft),
      idempotencyKey: `public-contact/${draft.submissionId}${draft.salesContact ? `/${draft.salesContact}` : ''}/customer`,
    }),
  ])

  return internalEmailId
}
