import { readFile, writeFile } from 'node:fs/promises'
import { deflateSync } from 'node:zlib'
import sharp from 'sharp'

const icons = ['whatsapp', 'linkedin', 'facebook', 'instagram', 'globe']
const generated = {}

for (const icon of icons) {
  const sourceUrl = new URL(`../assets/brand/footer-${icon}.svg`, import.meta.url)
  const source = (await readFile(sourceUrl, 'utf8')).replaceAll('currentColor', '#fafafa')
  const { data, info } = await sharp(Buffer.from(source))
    .resize(240, 240, { fit: 'fill' })
    .flatten({ background: '#231f20' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  generated[icon] = {
    data: deflateSync(data, { level: 9 }).toString('base64'),
    height: info.height,
    width: info.width,
  }
}

const outputUrl = new URL('../src/lib/footerIconImages.ts', import.meta.url)
const moduleSource = `// Generated from assets/brand/footer-*.svg by scripts/generate-footer-icon-images.mjs.\nexport const footerIconImages = ${JSON.stringify(generated, null, 2)} as const\n`

await writeFile(outputUrl, moduleSource)
console.log(`Generated ${outputUrl.pathname}`)
