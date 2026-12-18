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
