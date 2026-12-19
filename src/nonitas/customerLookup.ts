import { supabase } from '../lib/supabase'

/** Dirección guardada: la pista es lo único que se muestra; la completa se queda en el servidor. */
export type KnownAddress = { id: string; barrio: string | null; hint: string }
export type KnownCustomer = { found: boolean; addresses: KnownAddress[] }

const unknown: KnownCustomer = { found: false, addresses: [] }
const answers = new Map<string, Promise<KnownCustomer>>()

/** Si la búsqueda falla, el formulario pide los datos como a un cliente nuevo. */
export function findCustomer(phone: string): Promise<KnownCustomer> {
  if (!supabase) return Promise.resolve(unknown)
  const known = answers.get(phone)
  if (known) return known
  const search = (async () => {
    const { data, error } = await supabase.rpc('find_nonitas_customer', { p_phone: phone })
    if (!error && data) return data as KnownCustomer
    answers.delete(phone)
    return unknown
  })().catch(() => {
    answers.delete(phone)
    return unknown
  })
  answers.set(phone, search)
  return search
}

/** Un pedido nuevo puede agregar direcciones. */
export const forgetCustomer = (phone: string) => answers.delete(phone)
