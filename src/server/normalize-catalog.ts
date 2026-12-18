type JsonRecord = Record<string, unknown>

function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function normalizedText(value: unknown, fallback = '') {
  return typeof value === 'string' ? value.trim() : fallback
}

function normalizeImage(value: unknown, fallbackUrl: string, fallbackAlt: string) {
  const image = isRecord(value) ? value : {}

  return {
    ...image,
    url: normalizedText(image.url) || fallbackUrl,
    alt: normalizedText(image.alt) || fallbackAlt,
  }
}

function normalizeSpace(value: unknown, locationName: string, fallbackImageUrl: string) {
  if (!isRecord(value)) return value

  const name = normalizedText(value.name)

  return {
    ...value,
    category: value.category === 'innovation' ? 'innovations' : value.category,
    name,
    description: normalizedText(value.description),
    image: normalizeImage(
      value.image,
      fallbackImageUrl,
      name ? `${name} en ${locationName}` : locationName,
    ),
  }
}

function normalizeLocation(value: unknown) {
  if (!isRecord(value)) return value

  const name = normalizedText(value.name)
  const coverImage = normalizeImage(value.cover_image, '', name)
  const spaces = Array.isArray(value.spaces)
    ? value.spaces.map((space) => normalizeSpace(space, name, coverImage.url))
    : value.spaces

  return {
    ...value,
    name,
    city: normalizedText(value.city),
    description: normalizedText(value.description, name),
    cover_image: coverImage,
    spaces,
  }
}

export function normalizeCatalogResponse(value: unknown): unknown {
  if (!isRecord(value) || !Array.isArray(value.locations)) return value

  const locations = value.locations
    .map(normalizeLocation)
    .filter((location) => (
      isRecord(location) &&
      Array.isArray(location.spaces) &&
      location.spaces.length > 0
    ))

  return { locations }
}
