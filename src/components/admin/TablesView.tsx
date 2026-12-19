import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, Settings2 } from 'lucide-react'
import { cop } from '../../lib/format'
import { fulfillmentLabels, fulfillmentStatus, paymentSummary } from '../../lib/orderStatus'
import { isBar, placeLabel, placesFor } from '../../lib/tablePlaces'
import { useTableLayout } from '../../hooks/useTableLayout'
import type { PedidoFirestore } from '../../types/order'
import AdminDialog from './AdminDialog'
import { EmptyState, ErrorState, Skeleton } from './AdminState'
import TableLayoutForm from './TableLayoutForm'
import { Badge } from './ui/controls'

type Order = PedidoFirestore & { id: string }

/** Mesas y barras con sus cuentas abiertas. */
export default function TablesView({ orders, takingOrders, canConfigure }: { orders: Order[]; takingOrders: boolean; canConfigure: boolean }) {
  const navigate = useNavigate()
  const { layout, setLayout, error, reload } = useTableLayout()
  const [selected, setSelected] = useState<number | null>(null)
  const [configuring, setConfiguring] = useState(false)
  const newOrder = (place: number) => `/admin?seccion=${takingOrders ? 'tomar-pedido' : 'registrar-venta'}&mesa=${place}`
  const openOrders = orders.filter(order => order.servicio === 'local' && Number(order.cliente.mesa) > 0 && order.estado !== 'cancelado' && paymentSummary(order).balance > 0)
  const at = (place: number) => openOrders.filter(order => Number(order.cliente.mesa) === place)

  if (error && !layout) return <ErrorState retry={() => void reload()}>{error}</ErrorState>
  if (!layout) return <Skeleton label="Cargando mesas y barras" rows={3} />
  const configured = placesFor(layout)
  const enabled = new Set([...configured.tables, ...configured.bars])
  const retired = [...new Set(openOrders.map(order => Number(order.cliente.mesa)))].filter(place => !enabled.has(place))
  const groups = [
    { label: 'Mesas', places: [...configured.tables, ...retired.filter(place => !isBar(place))] },
    { label: 'Barras', places: [...configured.bars, ...retired.filter(isBar)] },
  ].filter(group => group.places.length)
  const active = selected === null ? [] : at(selected)

  return <div className="panel-stack">
    {!groups.length && <EmptyState>No hay mesas ni barras habilitadas.</EmptyState>}
    {groups.map(group => <section key={group.label}>
      <h2 className="panel-title">{group.label}</h2>
      <div className="co-places">{group.places.map(place => {
        const accounts = at(place)
        const state = !accounts.length ? 'Libre'
          : accounts.every(order => fulfillmentStatus(order.estado) === 'registrado' && !(order.paidTotal ?? 0)) ? 'Con pedido' : 'Ocupada'
        return <button key={place} type="button" data-state={state} aria-haspopup={accounts.length ? 'dialog' : undefined}
          onClick={() => accounts.length ? setSelected(place) : navigate(newOrder(place))}>
          <strong>{placeLabel(place)}</strong>
          <Badge tone={state === 'Libre' ? 'neutral' : state === 'Ocupada' ? 'ok' : 'warn'}>{state}</Badge>
          <small>{accounts.length
            ? `${cop(accounts.reduce((sum, order) => sum + paymentSummary(order).balance, 0))} · ${accounts.length} ${accounts.length === 1 ? 'pedido' : 'pedidos'}`
            : 'Toca para pedir'}{!enabled.has(place) && ' · Fuera de servicio'}</small>
        </button>
      })}</div>
    </section>)}
    {canConfigure && <button type="button" className="panel-text" onClick={() => setConfiguring(true)}><Settings2 size={18} aria-hidden />Configurar mesas y barras</button>}
    {configuring && <TableLayoutForm layout={layout} onSaved={setLayout} close={() => setConfiguring(false)} />}
    {selected !== null && active.length > 0 && <AdminDialog title={'Cuenta de ' + placeLabel(selected)} close={() => setSelected(null)}>
      <div className="panel-ask co-account">
        <h2>{placeLabel(selected)}</h2>
        {active.map(order => {
          const payment = paymentSummary(order)
          return <article key={order.id}>
            <header><strong>{order.numeroOrden}</strong><Badge>{fulfillmentLabels[fulfillmentStatus(order.estado)]}</Badge><b>{cop(payment.balance)}</b></header>
            <p>{order.items.map(item => item.qty + ' × ' + item.product.name).join(' · ')}</p>
            {payment.collected > 0 && <p>Total {cop(order.total)} · Pagado {cop(payment.collected)}</p>}
            <div className="panel-ask-actions">
              <Link className="panel-secondary" to={newOrder(selected) + '&agregar=' + encodeURIComponent(order.id)}><Plus size={18} aria-hidden />Agregar</Link>
              {!takingOrders && <Link className="panel-primary" to={'/admin/pedido/' + order.id} state={{ volver: '?seccion=pedidos&vista=mesas' }}>Ver y cobrar</Link>}
            </div>
          </article>
        })}
        <div className="panel-toolbar">
          {enabled.has(selected) && <Link className="panel-text" to={newOrder(selected)}><Plus size={18} aria-hidden />Abrir otra cuenta</Link>}
          <button type="button" className="panel-secondary panel-push" onClick={() => setSelected(null)}>Cerrar</button>
        </div>
      </div>
    </AdminDialog>}
  </div>
}
