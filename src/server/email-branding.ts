import 'server-only'
import { publicEmailLogoPngBase64 } from '../lib/publicEmailLogoImage'

const PUBLIC_EMAIL_LOGO_CID = 'public-email-logo'

export const publicEmailLogoAttachment = {
  content: publicEmailLogoPngBase64,
  content_id: PUBLIC_EMAIL_LOGO_CID,
  content_type: 'image/png',
  filename: 'public-logo.png',
} as const

export function publicEmailLogoHtml(marginBottom: number) {
  return `<img src="cid:${PUBLIC_EMAIL_LOGO_CID}" width="147" height="42" alt="PUBLIC" style="display:block;width:147px;height:42px;margin:0 0 ${marginBottom}px;border:0">`
}
