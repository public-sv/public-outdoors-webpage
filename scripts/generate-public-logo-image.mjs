import { readFile, writeFile } from 'node:fs/promises'
import { deflateSync } from 'node:zlib'
import sharp from 'sharp'

const sourceUrl = new URL('../assets/brand/public-logo.svg', import.meta.url)
const outputUrl = new URL('../src/lib/publicLogoImage.ts', import.meta.url)
const source = await readFile(sourceUrl, 'utf8')
const croppedSource = source.replace(
  'viewBox="0 0 210 210"',
  'viewBox="0 75 210 60"',
)

if (croppedSource === source) {
  throw new Error('The PUBLIC logo viewBox could not be cropped')
}

const { data, info } = await sharp(Buffer.from(croppedSource))
  .resize(1260, 360, { fit: 'fill' })
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true })
const compressed = deflateSync(data, { level: 9 })
const moduleSource = `// Generated from assets/brand/public-logo.svg by scripts/generate-public-logo-image.mjs.\nexport const publicLogoImage = {\n  width: ${info.width},\n  height: ${info.height},\n  data: '${compressed.toString('base64')}',\n} as const\n`

await writeFile(outputUrl, moduleSource)
console.log(`Generated ${outputUrl.pathname}`)
