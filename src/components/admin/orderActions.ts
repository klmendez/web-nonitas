import { downloadCsv } from '../../lib/csv'
import { cop } from '../../lib/format'
import { fulfillmentLabels, fulfillmentStatus, paymentSummary } from '../../lib/orderStatus'
import { OrderService } from '../../services/orderService'
import { WhatsAppNotificationService } from '../../services/whatsappNotificationService'
import type { OrderStatus, PedidoFirestore } from '../../types/order'
import { ask, notify } from './ui/feedback'

type Order = PedidoFirestore & { id: string }
type Fulfillment = keyof typeof fulfillmentLabels

/** Estados que se pueden elegir: «En ruta» solo corresponde a los domicilios. */
export function statusOptions(order: Order) {
  return Object.entries(fulfillmentLabels)
    .filter(([value]) => value !== 'en_camino' || order.servicio === 'domicilio' || order.estado === 'en_camino')
}

export async function updateOrderStatus(order: Order, next: Fulfillment) {
  const status: OrderStatus = next === 'registrado' ? (paymentSummary(order).balance === 0 ? 'pagado' : 'no_pagado') : next
  if (status === 'cancelado' && !await ask({ title: `¿Cancelar el pedido ${order.numeroOrden}?`, text: order.paidTotal ? `Tiene ${cop(order.paidTotal)} cobrados. Cancelarlo no devuelve el dinero: si lo entregas al cliente, registra la devolución en el detalle del pedido.` : 'Dejará de aparecer como pendiente. Puedes cambiar el estado después.', action: 'Cancelar pedido', cancel: 'Volver', danger: true })) return false
  try {
    await OrderService.updateOrder(order.id, { estado: status })
    notify(`${order.numeroOrden}: ${fulfillmentLabels[fulfillmentStatus(status)].toLowerCase()}.`)
    WhatsAppNotificationService.sendStatusNotification(order, status)
    return true
  } catch {
    notify('No se pudo actualizar el estado del pedido.', 'error')
    return false
  }
}

const paidOrder = 'Este pedido tiene cobros registrados y no se puede eliminar. Cambia su estado a Cancelado.'

export async function removeOrder(order: Order) {
  if (order.paidTotal) {
    notify(paidOrder, 'error')
    return false
  }
  if (!await ask({ title: `¿Eliminar el pedido ${order.numeroOrden}?`, text: 'Se borrará de forma permanente. Si solo quieres anularlo, cambia su estado a Cancelado.', action: 'Eliminar', danger: true })) return false
  try {
    await OrderService.deleteOrder(order.id)
    notify('Pedido eliminado.')
    return true
  } catch (cause) {
    // Un pedido cobrado y devuelto queda en cero, pero conserva sus movimientos de caja.
    notify(cause instanceof Error && cause.message.includes('order_payments') ? paidOrder : 'No se pudo eliminar el pedido.', 'error')
    return false
  }
}

export function exportOrders(orders: Order[]) {
  downloadCsv('pedidos-nonitas', [
    ['Orden', 'Cliente', 'Telefono', 'Direccion', 'Estado', 'Total', 'Fecha', 'Método de pago', 'Estado del pago', 'Cobrado', 'Saldo'],
    ...orders.map(order => {
      const payment = paymentSummary(order)
      return [
        order.numeroOrden, order.cliente.nombres, order.cliente.celular, order.cliente.direccion || 'Para llevar',
        fulfillmentLabels[fulfillmentStatus(order.estado)], order.total, order.createdAt?.toDate?.().toLocaleDateString('es-CO') ?? 'N/A',
        order.formaPago, payment.label, payment.collected, payment.balance,
      ]
    }),
  ])
}
