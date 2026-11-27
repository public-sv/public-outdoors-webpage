import { readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const sourceUrl = new URL('../assets/brand/public-logo.svg', import.meta.url)
const outputUrl = new URL('../src/lib/publicEmailLogoImage.ts', import.meta.url)
const source = await readFile(sourceUrl, 'utf8')
const croppedSource = source.replace(
  'viewBox="0 0 210 210"',
  'viewBox="0 75 210 60"',
)

if (croppedSource === source) {
  throw new Error('The PUBLIC logo viewBox could not be cropped')
}

const image = await sharp(Buffer.from(croppedSource))
  .resize(420, 120, { fit: 'fill' })
  .png({ compressionLevel: 9, palette: true })
  .toBuffer()

const moduleSource = `// Generated from assets/brand/public-logo.svg by scripts/generate-email-logo-image.mjs.\nexport const publicEmailLogoPngBase64 = '${image.toString('base64')}'\n`

await writeFile(outputUrl, moduleSource)
console.log(`Generated ${outputUrl.pathname}`)
