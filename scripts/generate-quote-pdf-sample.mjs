import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import {
  createQuotePdfBlob,
  quoteDocumentFromPdfOptions,
} from '../src/lib/createQuotePdf.ts'

function positiveInteger(value, fallback, label) {
  if (value === undefined) return fallback

  const quantity = Number(value)
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new Error(`${label} must be a positive integer`)
  }
  return quantity
}

const [cylinderArgument, billboardArgument] = process.argv.slice(2)
const cylinderQuantity = positiveInteger(cylinderArgument, 8, 'Cylinder quantity')
const billboardQuantity = positiveInteger(billboardArgument, 1, 'Billboard quantity')
const outputUrl = new URL('../output/pdf/quote-quantity-sample.pdf', import.meta.url)

const quote = quoteDocumentFromPdfOptions({
  campaignIdea: 'Lanzamiento de producto en diciembre',
  customerEmail: 'carlos@example.com',
  customerName: 'Carlos González',
  customerPhone: '+503 7000-0000',
  entries: [
    {
      locationName: 'Las Ramblas Santa Tecla',
      name: 'Cilindro fijo (por cara)',
      price: 1200,
      quantity: cylinderQuantity,
      url: 'https://publicoutdoors.com/disponibilidad',
    },
    {
      locationName: 'Surf City',
      name: 'Valla Surf City',
      price: 2500,
      quantity: billboardQuantity,
      url: 'https://publicoutdoors.com/disponibilidad',
    },
  ],
})

const pdf = createQuotePdfBlob(quote)
await mkdir(new URL('../output/pdf/', import.meta.url), { recursive: true })
await writeFile(outputUrl, new Uint8Array(await pdf.arrayBuffer()))

console.log(`Created ${fileURLToPath(outputUrl)}`)
