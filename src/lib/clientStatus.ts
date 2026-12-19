import { INACTIVE_DAYS_THRESHOLD, VIP_MIN_GASTADO, VIP_MIN_PEDIDOS } from '../data/constants'
import type { FirestoreClient } from '../services/clientService'

/** Días desde la última compra; null para quienes todavía no han comprado. */
export function daysSincePurchase(client: FirestoreClient): number | null {
  if (!client.totalPedidos || !client.ultimoPedido?.toDate) return null
  return Math.max(0, Math.floor((Date.now() - client.ultimoPedido.toDate().getTime()) / 86_400_000))
}

export function clientStatus(client: FirestoreClient) {
  return {
    vip: client.totalPedidos >= VIP_MIN_PEDIDOS || client.totalGastado >= VIP_MIN_GASTADO,
    inactive: (daysSincePurchase(client) ?? -1) >= INACTIVE_DAYS_THRESHOLD,
  }
}

export function lastPurchaseLabel(client: FirestoreClient) {
  const days = daysSincePurchase(client)
  if (days === null) return 'Sin compras'
  return days === 0 ? 'Hoy' : days === 1 ? 'Ayer' : `Hace ${days} días`
}
