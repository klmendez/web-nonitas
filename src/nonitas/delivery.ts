import { BARRIOS, type Barrio } from '../data/barrios'

export const deliveryZones: readonly Barrio[] = BARRIOS

function normalizeZone(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

export function deliveryFee(
  service: string,
  neighborhood: string,
  zones = deliveryZones,
): number | null {
  if (service === 'recoger') return 0
  if (service !== 'domicilio') return null
  return findDeliveryZone(neighborhood, zones)?.price ?? null
}

export function findDeliveryZone(neighborhood: string, zones: readonly Barrio[]) {
  const name = normalizeZone(neighborhood)
  return zones.find((zone) => normalizeZone(zone.name) === name)
}

/** Barrios que contienen todas las palabras escritas; primero los que empiezan igual. */
export function searchDeliveryZones(query: string, zones: readonly Barrio[]) {
  const text = normalizeZone(query)
  const words = text.split(' ')
  const rank = (name: string) => name.startsWith(text) ? 0 : name.includes(' ' + text) ? 1 : 2
  return zones
    .map((zone) => ({ zone, name: normalizeZone(zone.name) }))
    // La zona genérica «Otro barrio» ya es la opción fija del campo.
    .filter(({ name }) => !name.startsWith('otro barrio') && words.every((word) => name.includes(word)))
    .sort((a, b) => rank(a.name) - rank(b.name))
    .map(({ zone }) => zone)
}
