export type Customer = {
  phone: string
  name: string
  service: '' | 'recoger' | 'domicilio'
  neighborhood: string
  address: string
  reference: string
  remember: boolean
}

export const emptyCustomer: Customer = {
  phone: '',
  name: '',
  service: '',
  neighborhood: '',
  address: '',
  reference: '',
  remember: true,
}

export function normalizeMobile(phone: string) {
  return phone.replace(/\D/g, '').replace(/^57(?=3\d{9}$)/, '')
}

export type SavedAddress = Pick<Customer, 'neighborhood' | 'address' | 'reference'>
type Profile = { name: string; addresses: SavedAddress[] }
const maxAddresses = 5
const emptyAddress: SavedAddress = { neighborhood: '', address: '', reference: '' }
const profileKey = (phone: string) => 'nonitas-contact-' + phone
const validMobile = /^3\d{9}$/
export const isMobile = (phone: string) => validMobile.test(phone)

const isAddress = (value: unknown): value is SavedAddress =>
  !!value && typeof value === 'object' &&
  (['neighborhood', 'address', 'reference'] as const).every((key) => typeof (value as SavedAddress)[key] === 'string')

/** Datos que este dispositivo guardó para el celular; nunca se consultan en el servidor. */
export function loadProfile(phone: string): Profile | null {
  if (!isMobile(phone)) return null
  try {
    const saved = JSON.parse(localStorage.getItem(profileKey(phone)) ?? 'null')
    if (typeof saved?.name !== 'string') return null
    // Las versiones anteriores guardaban una sola dirección junto al nombre.
    const list: unknown[] = Array.isArray(saved.addresses) ? saved.addresses : [saved]
    return {
      name: saved.name,
      addresses: list.filter(isAddress).filter((item) => item.address.trim()).map(({ neighborhood, address, reference }) => ({ neighborhood, address, reference })),
    }
  } catch {
    // An unavailable profile does not prevent ordering.
  }
  return null
}

export function sameAddress(a: SavedAddress, b: SavedAddress) {
  return (['neighborhood', 'address', 'reference'] as const).every((key) => a[key].trim() === b[key].trim())
}

/** Al completar un celular conocido llena nombre y dirección, sin tocar lo que la persona escribió. */
export function withPhone(current: Customer, value: string): Customer {
  const next = { ...current, phone: value }
  const before = normalizeMobile(current.phone)
  const after = normalizeMobile(value)
  if (before === after) return next
  const previous = loadProfile(before)
  const found = loadProfile(after)
  if (!current.name.trim() || current.name === previous?.name) next.name = found?.name ?? ''
  if (sameAddress(current, emptyAddress) || previous?.addresses.some((item) => sameAddress(item, current)))
    Object.assign(next, found?.addresses[0] ?? emptyAddress)
  return next
}

export function rememberProfile(phone: string, customer: Customer) {
  try {
    if (!customer.remember) {
      localStorage.removeItem(profileKey(phone))
      return
    }
    const saved = loadProfile(phone)?.addresses ?? []
    const { name, service, neighborhood, address, reference } = customer
    const used = { neighborhood: neighborhood.trim(), address: address.trim(), reference: reference.trim() }
    const samePlace = (item: SavedAddress) => item.neighborhood === used.neighborhood && item.address === used.address
    const addresses = service === 'domicilio'
      ? [used, ...saved.filter((item) => !samePlace(item))].slice(0, maxAddresses)
      : saved
    localStorage.setItem(profileKey(phone), JSON.stringify({ name: name.trim(), addresses }))
  } catch {
    // Private browsing may block persistence.
  }
}

export function prepareReference(phone: string, draft: string) {
  const key = 'nonitas-prepared-order-' + phone
  const id =
    'NP-' +
    Array.from(crypto.getRandomValues(new Uint8Array(5)), (byte) =>
      byte.toString(16).padStart(2, '0'),
    )
      .join('')
      .toUpperCase()
  try {
    const previous = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (previous?.draft === draft && typeof previous.id === 'string')
      return previous.id
    sessionStorage.setItem(key, JSON.stringify({ id, draft }))
  } catch {
    // The prepared request can still be opened in WhatsApp.
  }
  return id
}
