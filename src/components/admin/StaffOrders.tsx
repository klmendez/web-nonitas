import { useEffect, useState, type ComponentProps } from 'react'
import { OrderService } from '../../services/orderService'
import type { PedidoFirestore } from '../../types/order'
import { ErrorState, Skeleton } from './AdminState'
import CashierOrdersBoard from './CashierOrdersBoard'

/** Única suscripción a los pedidos: la comparten la lista y las mesas. */
export default function StaffOrders({ takingOrders, tablesFirst, admin }: Pick<ComponentProps<typeof CashierOrdersBoard>, 'takingOrders' | 'tablesFirst' | 'admin'>) {
  const [orders, setOrders] = useState<(PedidoFirestore & { id: string })[] | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => OrderService.subscribeToOrders(
    data => { setOrders(data); setError('') }, {},
    cause => setError(/permission/i.test(cause.message) ? 'No tienes permiso para consultar los pedidos. Revisa tu acceso.' : 'No se pudieron cargar los pedidos. ' + cause.message),
  ), [revision])
  const refresh = () => setRevision(value => value + 1)
  if (!orders) return error ? <ErrorState retry={refresh}>{error}</ErrorState> : <Skeleton label="Cargando pedidos y mesas" />
  return <>
    {error && <p role="alert" className="panel-alert" data-kind="error"><span>{error}</span><button type="button" className="panel-text" onClick={refresh}>Reintentar</button></p>}
    <CashierOrdersBoard orders={orders} refresh={refresh} takingOrders={takingOrders} tablesFirst={tablesFirst} admin={admin} />
  </>
}
