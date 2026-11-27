# Public Outdoors quotation PDF generator — v2

This package contains the updated quotation PDF generator requested on November 23, 2026.

## What changed

- Each selected advertising space accepts an optional positive integer `quantity`.
- The PDF displays `Cantidad` in its own column.
- `Precio mensual US$` displays the unit price.
- Subtotal, IVA, and total use `quantity × unit price`.
- The campaign description is displayed once in a bordered, merged column.
- The updated PUBLIC logo and footer icons are embedded in the PDF.
- LinkedIn, Facebook, Instagram, the website, and WhatsApp footer items are clickable.
- Customer phone remains optional and is hidden when it is not provided.

## Files Nathan needs to replace or add

Copy these four files together, preserving their relative paths:

- `src/lib/createQuotePdf.ts` — PDF renderer
- `src/lib/quote.ts` — shared quotation types and totals
- `src/lib/publicLogoImage.ts` — embedded logo used by the renderer
- `src/lib/footerIconImages.ts` — embedded footer icons used by the renderer

The renderer imports the other three modules, so all four are required.

The generated image modules are committed source files and require no image-processing dependency at runtime.

## Quantity request

The frontend will send `quantity` on each selection:

```json
{
  "customer": {
    "name": "Carlos González",
    "email": "carlos@example.com",
    "phone": "+503 7000-0000"
  },
  "campaign": {
    "idea": "December product launch"
  },
  "selections": [
    {
      "locationId": "las-ramblas-santa-tecla",
      "spaceId": "fix-3pos-st",
      "quantity": 2
    }
  ]
}
```

`quantity` should be validated as a positive integer. For backward compatibility, a missing value can be treated as `1`.

The catalog should expose:

- `available`: units currently available
- `total_quantity`: total units belonging to that advertising space

The requested quantity must not exceed `available`.

## Calling the PDF renderer

The backend resolves the selected IDs and official unit price. When constructing a `QuoteDocument`, set each item's `lineTotal` to `unit price × quantity`:

```ts
import { createQuotePdfBlob } from './src/lib/createQuotePdf'
import type { QuoteDocument } from './src/lib/quote'

const quote: QuoteDocument = {
  schemaVersion: 1,
  quoteId: 'example-quote-id',
  issuedAt: '2026-11-23T12:00:00.000Z',
  validUntil: '2026-11-30T12:00:00.000Z',
  currency: 'USD',
  taxRate: 0.13,
  customer: {
    name: 'Carlos González',
    email: 'carlos@example.com',
    phone: '+503 7000-0000',
  },
  campaign: {
    idea: 'December product launch',
  },
  items: [
    {
      medium: 'Cilindro fijo (por cara)',
      locationName: 'Las Ramblas Santa Tecla',
      quantity: 2,
      lineTotal: 2400,
      url: 'https://publicoutdoors.com/disponibilidad',
    },
  ],
}

const pdfBlob = createQuotePdfBlob(quote)
const pdfBytes = new Uint8Array(await pdfBlob.arrayBuffer())
```

In this example, the unit price displayed is `US$1,200.00`, the quantity is `2`, and the subtotal contribution is `US$2,400.00`.

The `createQuotePdfBlob` function is server-safe and does not use browser DOM APIs. The separate `downloadQuotePdf` helper is only for browser use.

## Source assets

The original SVG files are included under `assets/brand/`. They are provided for future visual changes; the renderer uses the already-generated TypeScript image modules.

The asset-regeneration scripts are intentionally excluded from this email handoff because they are not required at runtime and email providers commonly block JavaScript files inside ZIP attachments.

## Reference output

Open `sample/quote-quantity-sample.pdf` to compare the expected final layout and clickable footer links.
