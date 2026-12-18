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
  remember: false,
}

export function normalizeMobile(phone: string) {
  return phone.replace(/\D/g, '').replace(/^57(?=3\d{9}$)/, '')
}

type Profile = Pick<Customer, 'name' | 'neighborhood' | 'address' | 'reference'>
const profileKey = (phone: string) => 'nonitas-contact-' + phone
const validMobile = /^3\d{9}$/
export const isMobile = (phone: string) => validMobile.test(phone)

export function loadProfile(phone: string): Profile | null {
  if (!isMobile(phone)) return null
  try {
    const profile = JSON.parse(
      localStorage.getItem(profileKey(phone)) ?? 'null',
    )
    if (
      profile &&
      [
        profile.name,
        profile.neighborhood,
        profile.address,
        profile.reference,
      ].every((value) => typeof value === 'string')
    ) {
      return profile
    }
  } catch {
    // An unavailable profile does not prevent ordering.
  }
  return null
}

export function rememberProfile(phone: string, customer: Customer) {
  if (!customer.remember) return
  try {
    const profile = loadProfile(phone)
    const { name, service, neighborhood, address, reference } = customer
    localStorage.setItem(
      profileKey(phone),
      JSON.stringify({
        name,
        neighborhood:
          service === 'domicilio'
            ? neighborhood
            : (profile?.neighborhood ?? ''),
        address: service === 'domicilio' ? address : (profile?.address ?? ''),
        reference:
          service === 'domicilio' ? reference : (profile?.reference ?? ''),
      }),
    )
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
