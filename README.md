# PUBLIC Outdoors

Phase 2 of the PUBLIC Outdoors website. The project now runs on Next.js with
the App Router, preserves the Phase 1 animated React frontend, and adds a
server-side boundary for the online catalog API.

Production domain: [publicoutdoors.com](https://publicoutdoors.com)

## Stack

- Next.js 16 with App Router and TypeScript.
- React 19, GSAP, and the existing responsive UI.
- Next.js Route Handlers for backend/API integration.
- Netlify hosting through its automatically managed OpenNext adapter.
- Node.js 24.22.1 LTS, pinned for local and Netlify builds.

## Local development

Use the Node version declared in `.nvmrc`, then install and run the app:

```bash
nvm use
npm ci
npm run dev
```

The local site is available at `http://localhost:3000`.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server. |
| `npm run build` | Create the optimized production build. |
| `npm run start` | Serve the production build locally. |
| `npm run lint` | Run ESLint. |
| `npm run typecheck` | Run TypeScript without emitting files. |
| `npm run check` | Run lint, typecheck, and production build. |

## Architecture

```text
app/
├── [[...slug]]/page.tsx  # Existing public routes and route metadata
├── api/
│   ├── catalog/route.ts  # Server-only catalog API gateway
│   ├── health/route.ts   # Deployment/readiness endpoint
│   └── quotes/route.ts   # Server-only quote API gateway
├── layout.tsx            # Root document and global styles
├── robots.ts             # Environment-aware crawler policy
└── sitemap.ts            # Production sitemap
src/
├── ClientApp.tsx         # Client boundary for the existing animated frontend
├── server/               # Server-only API clients
└── ...                   # Phase 1 components, views, data, and animations
```

The current React Router frontend remains behind a client boundary during the
first Phase 2 setup. This keeps all existing modal navigation and GSAP behavior
stable while Next.js owns server rendering, metadata, backend endpoints, and
deployment. Individual routes can be migrated incrementally to native App
Router pages as the catalog UI is implemented.

## Environment variables

Copy `.env.example` to `.env.local` for local overrides.

| Variable | Visibility | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Public | Canonical production origin. |
| `NEXT_PUBLIC_ALLOW_INDEXING` | Public | Set to `true` only in production. |
| `CATALOG_API_URL` | Server only | HTTPS endpoint used by `/api/catalog`. |
| `CATALOG_API_KEY` | Server only | Required private key sent only by the server. |
| `CATALOG_API_KEY_HEADER` | Server only | Header used for the key; defaults to `X-API-Key`. |
| `QUOTE_API_URL` | Server only | HTTPS quote endpoint used by `/api/quotes`; reuses the catalog API key. |
| `RESEND_API_KEY` | Server only | Resend key used to deliver generated quotes by email. |
| `QUOTE_EMAIL_FROM` | Server only | Verified sender; defaults to `PUBLIC Outdoors <cotizaciones@publicoutdoors.com>`. |
| `QUOTE_EMAIL_IRIS` | Server only | Iris's recipient address; can be replaced with a testing inbox. |
| `QUOTE_EMAIL_ZAYDA` | Server only | Zayda's recipient address; can be replaced with a testing inbox. |
| `CONTACT_EMAIL_FROM` | Server only | Verified sender used for website contact messages; falls back to `QUOTE_EMAIL_FROM`. |
| `CONTACT_EMAIL_TO` | Server only | Recipient for website contact messages; defaults to `marketing@publicsv.net`. |

Never prefix API secrets with `NEXT_PUBLIC_`. Netlify Deploy Previews and branch
deploys explicitly disable indexing in `netlify.toml`.

## Backend endpoints

- `GET /api/health` reports application readiness and whether a catalog URL is
  configured. It never exposes credentials.
- `GET /api/catalog` forwards query parameters to the configured HTTPS catalog
  endpoint from the server. If the endpoint is not configured it returns `503`;
  upstream failures return `502`.
- `POST /api/quotes` validates and forwards the exact `{ customer, campaign,
  selections }` body to the private quote endpoint. The catalog IDs are taken
  directly from the live catalog objects, and the API key never reaches the
  browser.
- `POST /api/quotes/email` creates the quote through the private endpoint and
  sends two messages through Resend: a confirmation to `customer.email` and the
  lead details to the selected salesperson (Iris or Zayda). Both messages include
  the selection overview, the temporary secure download link, and the PDF as an
  attachment. Resend credentials and salesperson addresses stay on the server.
- `POST /api/contact/email` validates website contact drafts and sends them
  through Resend. General messages go to the fixed marketing inbox. Availability
  inquiries go to the selected sales contact. Both flows also send the visitor a
  confirmation; the visitor's email remains the reply-to address on the internal
  message, while the Resend key and recipients remain server-only.

The gateway applies a 10-second timeout, requires JSON responses, caches each
request variant for five minutes, and keeps `CATALOG_API_KEY` off the client.
The browser also reuses catalog data in memory and through HTTP caching. It only
calls the same-origin `/api/catalog` gateway; if the upstream service is not
configured, fails, or returns an invalid catalog, the availability interface
continues using the local TypeScript catalog.

## Netlify

`netlify.toml` runs `npm run lint && npm run build`, publishes `.next`, and pins
Node.js 24.22.1. Because the existing Netlify project predates the Next.js
migration, the configuration explicitly enables the current
`@netlify/plugin-nextjs` adapter so Netlify provisions serverless functions for
Route Handlers. Do not use the legacy Runtime v4 adapter.

Configure production values in Netlify under environment variables:

```dotenv
NEXT_PUBLIC_SITE_URL=https://publicoutdoors.com
NEXT_PUBLIC_ALLOW_INDEXING=true
CATALOG_API_URL=https://aowlcmxyfvvqbxgykvaj.supabase.co/functions/v1/public-catalog
CATALOG_API_KEY=<secret>
CATALOG_API_KEY_HEADER=X-API-Key
QUOTE_API_URL=https://aowlcmxyfvvqbxgykvaj.supabase.co/functions/v1/public-quote
RESEND_API_KEY=<secret>
QUOTE_EMAIL_FROM="PUBLIC Outdoors <cotizaciones@publicoutdoors.com>"
QUOTE_EMAIL_IRIS=ventasdigital@publicsv.net
QUOTE_EMAIL_ZAYDA=outdoors.agencias@publicsv.net
CONTACT_EMAIL_FROM="PUBLIC Website <cotizaciones@publicoutdoors.com>"
CONTACT_EMAIL_TO=marketing@publicsv.net
```

After changing an environment variable, trigger a new deploy. Keep preview
tokens scoped separately from production credentials.

## Dependency security

The repository commits `package-lock.json` for reproducible installs. Before a
release, run:

```bash
npm ci
npm audit --omit=dev
npm run check
```

Dependabot is configured to propose weekly npm and GitHub Actions updates.
Review major framework updates in a Deploy Preview before merging them.
GitHub Actions also installs the locked dependency tree, audits production
dependencies, and runs the complete release check on pull requests and pushes
to `main`.

The full development-tree audit may temporarily report upstream advisories in
build tools that are not shipped to production. Review those separately rather
than applying forced downgrades; the production audit must remain clean.
