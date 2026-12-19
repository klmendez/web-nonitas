export type InventoryItem = { id: string; name: string; unit: string; quantity: number; stock_tracked: boolean; minimum_quantity: number; deleted_at: string | null }

export const units = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 3 })
export const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
export const dateKey = (value: Date) => value.toLocaleDateString('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' })
export function startOfWeek(key: string) {
  const day = new Date(key + 'T12:00:00Z')
  day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7)
  return day.toISOString().slice(0, 10)
}
export function statusOf(item: InventoryItem) {
  if (!item.stock_tracked) return 'Sin conteo'
  if (Number(item.quantity) <= 0) return 'Agotado'
  return Number(item.quantity) <= Number(item.minimum_quantity) ? 'Stock bajo' : 'Disponible'
}
