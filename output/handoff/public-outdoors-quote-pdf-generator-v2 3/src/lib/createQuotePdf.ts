import {
  quoteSchemaVersion,
  quoteTotals,
  type QuoteDocument,
  type QuoteDocumentItem,
} from './quote'
import { footerIconImages } from './footerIconImages'
import { publicLogoImage } from './publicLogoImage'

export interface QuotePdfEntry {
  locationName: string
  name: string
  price: number
  quantity?: number
  url: string
}

interface QuotePdfOptions {
  campaignIdea: string
  customerEmail?: string
  customerName: string
  customerPhone?: string
  entries: QuotePdfEntry[]
  issuedAt?: string
  quoteId?: string
  taxRate?: number
  validDays?: number
}

interface PdfLink {
  rect: [number, number, number, number]
  url: string
}

interface PdfPage {
  links: PdfLink[]
  stream: string
}

const pageWidth = 612
const pageHeight = 792
const background = '0.137255 0.121569 0.12549'
const white = '0.98 0.98 0.98'
const muted = '0.78 0.76 0.77'
const red = '0.97 0.035 0.075'
const tableBottom = 190
const rowLineHeight = 10
const minimumRowHeight = 28
const footerSocialLinks = [
  {
    icon: 'linkedin',
    iconX: 145,
    label: 'Public Outdoors',
    labelX: 163,
    url: 'https://www.linkedin.com/company/publicoutdoors/',
  },
  {
    icon: 'facebook',
    iconX: 265,
    label: 'Public Outdoors',
    labelX: 281,
    url: 'https://www.facebook.com/publicoutdoors1',
  },
  {
    icon: 'instagram',
    iconX: 385,
    label: 'publicoutdoors',
    labelX: 403,
    url: 'https://www.instagram.com/publicoutdoors?utm_source=ig_web_button_share_sheet&avpt=ZDNlZDc0MzIxNw==',
  },
] as const
const footerWebsiteLink = {
  iconX: 480,
  label: 'publicoutdoors.com',
  labelX: 498,
  url: 'https://publicoutdoors.com',
} as const
const footerWhatsappLink = {
  iconX: 35,
  label: '(503) 2264-5458',
  labelX: 53,
  url: 'https://wa.me/50322645458',
} as const

function addDays(isoDate: string, days: number) {
  const date = new Date(isoDate)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString()
}

function pdfSafeText(value: string) {
  return value
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\u00a0/g, ' ')
    .replace(/[^\x20-\xFF]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

function textLine(
  text: string,
  x: number,
  y: number,
  size: number,
  font: 'F1' | 'F2' = 'F1',
  color = white,
) {
  return `${color} rg BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${pdfSafeText(text)}) Tj ET\n`
}

function estimatedTextWidth(text: string, size: number, font: 'F1' | 'F2') {
  const width = [...text].reduce((total, character) => {
    if (/[ilI1.,:;'|]/.test(character)) return total + 0.28
    if (/[MW@%]/.test(character)) return total + 0.82
    if (/[A-Z0-9$]/.test(character)) return total + 0.6
    if (character === ' ') return total + 0.28
    return total + 0.52
  }, 0)

  return width * size * (font === 'F2' ? 1.03 : 1)
}

function textRight(
  text: string,
  rightX: number,
  y: number,
  size: number,
  font: 'F1' | 'F2' = 'F1',
  color = white,
) {
  return textLine(text, rightX - estimatedTextWidth(text, size, font), y, size, font, color)
}

function textCenter(
  text: string,
  centerX: number,
  y: number,
  size: number,
  font: 'F1' | 'F2' = 'F1',
  color = white,
) {
  return textLine(text, centerX - estimatedTextWidth(text, size, font) / 2, y, size, font, color)
}

function fillRect(x: number, y: number, width: number, height: number, color: string) {
  return `${color} rg ${x} ${y} ${width} ${height} re f\n`
}

function strokeRect(x: number, y: number, width: number, height: number, color: string) {
  return `${color} RG 0.3 w ${x} ${y} ${width} ${height} re S\n`
}

function wrapText(value: string, maxLength: number) {
  const normalized = value.trim().replace(/\s+/g, ' ')
  if (!normalized) return []

  const lines: string[] = []
  let line = ''

  normalized.split(' ').forEach((word) => {
    const chunks = word.length > maxLength
      ? word.match(new RegExp(`.{1,${maxLength}}`, 'g')) ?? [word]
      : [word]

    chunks.forEach((chunk) => {
      const candidate = line ? `${line} ${chunk}` : chunk
      if (candidate.length <= maxLength) {
        line = candidate
        return
      }
      if (line) lines.push(line)
      line = chunk
    })
  })

  if (line) lines.push(line)
  return lines
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('es-SV', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value))
}

function money(value: number) {
  return `US$${new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(value)}`
}

function itemQuantity(item: QuoteDocumentItem) {
  return Number.isInteger(item.quantity) && Number(item.quantity) > 0
    ? Number(item.quantity)
    : 1
}

function drawBrand() {
  return 'q 280 0 0 80 50 650 cm /Logo Do Q\n'
}

function drawFooterIcon(icon: keyof typeof footerIconImages, x: number, y: number) {
  const resourceName = icon[0].toUpperCase() + icon.slice(1)
  return `q 14 0 0 14 ${x} ${y} cm /Footer${resourceName} Do Q\n`
}

function drawSocialIcon(icon: (typeof footerSocialLinks)[number]['icon'], x: number, y: number) {
  return drawFooterIcon(icon, x, y)
}

function drawFooter() {
  let stream = drawFooterIcon('whatsapp', footerWhatsappLink.iconX, 18)
  stream += textLine(footerWhatsappLink.label, footerWhatsappLink.labelX, 23, 8, 'F1')
  footerSocialLinks.forEach(({ icon, iconX, label, labelX }) => {
    stream += drawSocialIcon(icon, iconX, 18)
    stream += textLine(label, labelX, 23, 8, 'F2')
  })
  stream += drawFooterIcon('globe', footerWebsiteLink.iconX, 18)
  stream += textLine(footerWebsiteLink.label, footerWebsiteLink.labelX, 23, 8, 'F2')
  return stream
}

function footerLinks(): PdfLink[] {
  const socialLinks: PdfLink[] = footerSocialLinks.map(({ iconX, label, labelX, url }) => ({
    rect: [iconX, 17, labelX + estimatedTextWidth(label, 8, 'F2'), 34],
    url,
  }))
  return [
    {
      rect: [
        footerWhatsappLink.iconX,
        17,
        footerWhatsappLink.labelX + estimatedTextWidth(footerWhatsappLink.label, 8, 'F1'),
        34,
      ],
      url: footerWhatsappLink.url,
    },
    ...socialLinks,
    {
      rect: [
        footerWebsiteLink.iconX,
        17,
        footerWebsiteLink.labelX + estimatedTextWidth(footerWebsiteLink.label, 8, 'F2'),
        34,
      ],
      url: footerWebsiteLink.url,
    },
  ]
}

function drawPageHeader(quote: QuoteDocument, pageIndex: number, pageCount: number) {
  let stream = fillRect(0, 0, pageWidth, pageHeight, background)
  stream += drawBrand()
  stream += textLine(`Fecha: ${formatDate(quote.issuedAt)}`, 430, 704, 13)
  if (pageCount > 1) {
    stream += textLine(`Página ${pageIndex + 1} de ${pageCount}`, 473, 684, 8, 'F1', muted)
  }
  return stream
}

function drawCustomer(quote: QuoteDocument) {
  const customerLines = wrapText(`Atención a: ${quote.customer.name || 'Por definir'}`, 48)
  let y = 627
  let stream = ''

  customerLines.forEach((line) => {
    stream += textLine(line, 74, y, 13, 'F2')
    y -= 16
  })
  wrapText(`Correo: ${quote.customer.email}`, 64).forEach((line) => {
    stream += textLine(line, 74, y, 11)
    y -= 12
  })
  if (quote.customer.phone) {
    wrapText(`Teléfono: ${quote.customer.phone}`, 64).forEach((line) => {
      stream += textLine(line, 74, y, 11)
      y -= 12
    })
  }

  return { stream, tableY: y - 36 }
}

function drawTableHeader(y: number) {
  const fontSize = 8.5
  let stream = fillRect(72, y, 476, 30, red)
  stream += textLine('Medio', 84, y + 10, fontSize, 'F2')
  stream += textCenter('Descripción', 320, y + 16, fontSize, 'F2')
  stream += textCenter('Campaña', 320, y + 5, fontSize, 'F2')
  stream += textCenter('Cantidad', 447, y + 10, fontSize, 'F2')
  stream += textCenter('Precio mensual', 511, y + 16, fontSize, 'F2')
  stream += textCenter('US$', 511, y + 5, fontSize, 'F2')
  return stream
}

function itemLayout(item: QuoteDocumentItem) {
  const mediumLines = wrapText(item.medium, 26)
  const locationLines = wrapText(item.locationName, 26)
  const lineCount = Math.max(mediumLines.length + locationLines.length, 1)

  return {
    height: Math.max(minimumRowHeight, lineCount * rowLineHeight + 12),
    locationLines,
    mediumLines,
  }
}

function drawItem(item: QuoteDocumentItem, topY: number, height?: number) {
  const layout = itemLayout(item)
  const rowHeight = height ?? layout.height
  const quantity = itemQuantity(item)
  const unitPrice = item.lineTotal / quantity
  let stream = ''

  layout.mediumLines.forEach((line, index) => {
    stream += textLine(line, 82, topY - 13 - index * rowLineHeight, 8.5, 'F2')
  })
  layout.locationLines.forEach((line, index) => {
    const lineOffset = layout.mediumLines.length + index
    stream += textLine(line, 82, topY - 13 - lineOffset * rowLineHeight, 7.8, 'F1', muted)
  })
  stream += textCenter(String(quantity), 447, topY - 13, 8.2, 'F2')
  stream += textRight(money(unitPrice), 540, topY - 13, 8.2, 'F2')
  stream += `${muted} RG 0.3 w 78 ${topY - rowHeight} m 220 ${topY - rowHeight} l S\n`
  stream += `${muted} RG 0.3 w 420 ${topY - rowHeight} m 542 ${topY - rowHeight} l S\n`

  return { height: rowHeight, stream }
}

function drawCampaignDescription(lines: string[], topY: number, bottomY: number) {
  if (!lines.length) return ''

  const lineHeight = 11
  const textHeight = (lines.length - 1) * lineHeight
  const contentTopY = topY - 5
  let y = (contentTopY + bottomY) / 2 + textHeight / 2 - 3
  let stream = strokeRect(220, bottomY, 200, topY - bottomY, muted)
  lines.forEach((line) => {
    stream += textCenter(line, 320, y, 8.5)
    y -= lineHeight
  })
  return stream
}

function drawTotals(quote: QuoteDocument) {
  const totals = quoteTotals(quote)
  const labelRight = 440
  const amountRight = 540
  let stream = fillRect(76, 155, 472, 23, red)
  stream += textRight('SUBTOTAL:', labelRight, 163, 10, 'F2')
  stream += textRight(money(totals.subtotal), amountRight, 163, 10, 'F2')
  stream += textRight('IVA:', labelRight, 141, 10, 'F2')
  stream += textRight(money(totals.tax), amountRight, 141, 10, 'F2')
  stream += textRight('TOTAL ESTIMADO:', labelRight, 116, 10, 'F2')
  stream += textRight(money(totals.total), amountRight, 116, 12, 'F2')
  return stream
}

function drawTerms(quote: QuoteDocument) {
  const defaultNotes = [
    'Los espacios publicitarios se asignan por orden de llegada y están sujetos a disponibilidad',
    'al momento de la contratación. La emisión de esta cotización no reserva ni garantiza',
    'los espacios solicitados.',
    `Esta cotización tiene vigencia hasta el ${formatDate(quote.validUntil)}.`,
  ]
  const notes = quote.notes?.length ? quote.notes : defaultNotes
  const lines = notes.flatMap((note) => wrapText(note, 105))
  let stream = ''
  lines.forEach((line, index) => {
    stream += textLine(line, 76, 87 - index * 12, 8.5)
  })
  return stream
}

function paginateItems(
  items: QuoteDocumentItem[],
  firstTableY: number,
  campaignDescriptionHeight: number,
) {
  const pages: QuoteDocumentItem[][] = []
  let itemIndex = 0
  let pageIndex = 0

  while (itemIndex < items.length) {
    const tableY = pageIndex === 0 ? firstTableY : 625
    const contentTop = tableY - 5
    let contentHeight = 0
    const pageItems: QuoteDocumentItem[] = []

    while (itemIndex < items.length) {
      const item = items[itemIndex]
      const height = itemLayout(item).height
      const nextContentHeight = contentHeight + height
      const effectiveHeight = Math.max(nextContentHeight, campaignDescriptionHeight)
      const fits = contentTop - effectiveHeight >= tableBottom

      if (!fits && pageItems.length) break
      if (!fits && pageIndex === 0) break

      pageItems.push(item)
      itemIndex += 1
      contentHeight = nextContentHeight
    }

    pages.push(pageItems)
    pageIndex += 1
  }

  return pages
}

function buildPages(quote: QuoteDocument) {
  const customer = drawCustomer(quote)
  const campaignLines = wrapText(quote.campaign.idea, 32)
  const campaignDescriptionHeight = campaignLines.length * 11 + 20
  const itemPages = paginateItems(
    quote.items,
    customer.tableY,
    campaignDescriptionHeight,
  )
  const pageCount = itemPages.length

  return Array.from({ length: pageCount }, (_, pageIndex): PdfPage => {
    const items = itemPages[pageIndex]
    const lastPage = pageIndex === pageCount - 1
    const links: PdfLink[] = []
    let stream = drawPageHeader(quote, pageIndex, pageCount)

    if (pageIndex === 0) stream += customer.stream

    const tableY = pageIndex === 0 ? customer.tableY : 625
    stream += drawTableHeader(tableY)
    const naturalHeights = items.map((item) => itemLayout(item).height)
    const naturalContentHeight = naturalHeights.reduce((sum, height) => sum + height, 0)
    const contentHeight = Math.max(naturalContentHeight, campaignDescriptionHeight)
    const rowHeights = [...naturalHeights]
    if (rowHeights.length) {
      rowHeights[rowHeights.length - 1] += contentHeight - naturalContentHeight
    }
    let cursorY = tableY - 5
    items.forEach((item, itemIndex) => {
      const rendered = drawItem(item, cursorY, rowHeights[itemIndex])
      stream += rendered.stream
      if (item.url) {
        links.push({ rect: [78, cursorY - rendered.height, 542, cursorY], url: item.url })
      }
      cursorY -= rendered.height
    })
    stream += drawCampaignDescription(campaignLines, tableY, tableY - 5 - contentHeight)

    if (lastPage) {
      stream += drawTotals(quote)
      stream += drawTerms(quote)
    }
    stream += drawFooter()
    links.push(...footerLinks())

    return { links, stream }
  })
}

function latin1Bytes(value: string) {
  const bytes = new Uint8Array(value.length)
  for (let index = 0; index < value.length; index += 1) {
    bytes[index] = value.charCodeAt(index) & 0xff
  }
  return bytes
}

function imageXObject(image: { data: string; height: number; width: number }) {
  const data = atob(image.data)
  return `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${data.length} >>\nstream\n${data}\nendstream`
}

function createPdfBlob(pages: PdfPage[]) {
  const objects = new Map<number, string>()
  const pageReferences: string[] = []

  objects.set(1, '<< /Type /Catalog /Pages 2 0 R >>')
  objects.set(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
  objects.set(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')
  objects.set(5, imageXObject(publicLogoImage))
  objects.set(6, imageXObject(footerIconImages.whatsapp))
  objects.set(7, imageXObject(footerIconImages.linkedin))
  objects.set(8, imageXObject(footerIconImages.facebook))
  objects.set(9, imageXObject(footerIconImages.instagram))
  objects.set(10, imageXObject(footerIconImages.globe))

  let nextAnnotationObject = 11 + pages.length * 2
  pages.forEach(({ links, stream }, index) => {
    const pageObject = 11 + index * 2
    const streamObject = pageObject + 1
    const annotationReferences = links.map((link) => {
      const annotationObject = nextAnnotationObject
      nextAnnotationObject += 1
      objects.set(
        annotationObject,
        `<< /Type /Annot /Subtype /Link /Rect [${link.rect.join(' ')}] /Border [0 0 0] /H /I /A << /S /URI /URI (${pdfSafeText(link.url)}) >> >>`,
      )
      return `${annotationObject} 0 R`
    })
    const annotations = annotationReferences.length
      ? ` /Annots [${annotationReferences.join(' ')}]`
      : ''
    pageReferences.push(`${pageObject} 0 R`)
    objects.set(
      pageObject,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Logo 5 0 R /FooterWhatsapp 6 0 R /FooterLinkedin 7 0 R /FooterFacebook 8 0 R /FooterInstagram 9 0 R /FooterGlobe 10 0 R >> >> /Contents ${streamObject} 0 R${annotations} >>`,
    )
    objects.set(streamObject, `<< /Length ${latin1Bytes(stream).length} >>\nstream\n${stream}endstream`)
  })

  objects.set(2, `<< /Type /Pages /Kids [${pageReferences.join(' ')}] /Count ${pages.length} >>`)

  const objectCount = nextAnnotationObject - 1
  let pdf = '%PDF-1.4\n%âãÏÓ\n'
  const offsets = [0]
  for (let objectNumber = 1; objectNumber <= objectCount; objectNumber += 1) {
    offsets[objectNumber] = latin1Bytes(pdf).length
    pdf += `${objectNumber} 0 obj\n${objects.get(objectNumber)}\nendobj\n`
  }
  const xrefOffset = latin1Bytes(pdf).length
  pdf += `xref\n0 ${objectCount + 1}\n0000000000 65535 f \n`
  for (let objectNumber = 1; objectNumber <= objectCount; objectNumber += 1) {
    pdf += `${String(offsets[objectNumber]).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objectCount + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  return new Blob([latin1Bytes(pdf)], { type: 'application/pdf' })
}

export function createQuotePdfBlob(quote: QuoteDocument) {
  if (!quote.items.length) throw new Error('A quote requires at least one item')
  return createPdfBlob(buildPages(quote))
}

export function quoteDocumentFromPdfOptions(options: QuotePdfOptions): QuoteDocument {
  const issuedAt = options.issuedAt ?? new Date().toISOString()
  const validDays = options.validDays ?? 7

  return {
    schemaVersion: quoteSchemaVersion,
    quoteId: options.quoteId ?? crypto.randomUUID(),
    issuedAt,
    validUntil: addDays(issuedAt, validDays),
    currency: 'USD',
    taxRate: options.taxRate ?? 0.13,
    customer: {
      name: options.customerName,
      email: options.customerEmail ?? '',
      phone: options.customerPhone,
    },
    campaign: { idea: options.campaignIdea },
    items: options.entries.map((entry) => {
      const quantity = Number.isInteger(entry.quantity) && Number(entry.quantity) > 0
        ? Number(entry.quantity)
        : 1

      return {
        medium: entry.name,
        locationName: entry.locationName,
        quantity,
        lineTotal: entry.price * quantity,
        url: entry.url,
      }
    }),
  }
}

export function downloadQuotePdf(options: QuotePdfOptions) {
  if (!options.entries.length) return

  const quote = quoteDocumentFromPdfOptions(options)
  const url = URL.createObjectURL(createQuotePdfBlob(quote))
  const download = document.createElement('a')
  download.href = url
  download.download = `cotizacion-public-${quote.issuedAt.slice(0, 10)}.pdf`
  document.body.append(download)
  download.click()
  download.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
