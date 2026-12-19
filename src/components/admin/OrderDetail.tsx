import { useEffect, useState } from 'react'
import { MapPin, MessageCircle, Pencil, Phone, Trash2 } from 'lucide-react'
import { paymentMethodLabel } from '../../data/constants'
import { EXTRAS } from '../../data/extras'
import { isFixedPrice } from '../../data/products'
import { TOPPINGS } from '../../data/toppings'
import { cop } from '../../lib/format'
import { fulfillmentLabels, fulfillmentStatus, paymentSummary } from '../../lib/orderStatus'
import { placeLabel } from '../../lib/tablePlaces'
import { getExtrasDetail, getToppingNamesList, type OrderItem } from '../../lib/whatsapp'
import { OrderService } from '../../services/orderService'
import type { PedidoFirestore } from '../../types/order'
import { ErrorState, Skeleton } from './AdminState'
import CashSplit from './CashSplit'
import OrderActivity from './OrderActivity'
import OrderEditModal from './OrderEditModal'
import OrderMessages from './OrderMessages'
import OrderPayments from './OrderPayments'
import { removeOrder, statusOptions, updateOrderStatus } from './orderActions'
import ActionMenu from './ui/ActionMenu'
import { Badge } from './ui/controls'
import { notify } from './ui/feedback'
import './OrderDetail.css'

type Order = PedidoFirestore & { id: string }
const versions: Record<string, string> = { ahogada: 'Ahogada', picosa: 'Picosa' }
const sizes: Record<string, string> = { pequeno: 'Pequeño', mediano: 'Mediano', grande: 'Grande' }
const date = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
type Moment = Date | string | number | { toDate(): Date } | null | undefined
function when(value: Moment) {
  if (!value) return 'Sin fecha'
  return date.format(typeof value === 'object' && 'toDate' in value ? value.toDate() : new Date(value))
}

function linePrice(item: OrderItem) {
  const { prices, category } = item.product
  if (category === 'gomitas') {
    return item.version && item.size ? (prices as Record<string, Record<string, number>>)[item.version]?.[item.size] ?? 0 : 0
  }
  if (category !== 'frutafresh') return 0
  if (isFixedPrice(prices)) return prices.fijo ?? 0
  return item.size ? item.product.prices && 'porSize' in prices ? prices.porSize?.[item.size] ?? 0 : 0 : 0
}

/** Detalle compartido: caja solo consulta y cobra; administración también edita, cambia el estado y contacta al cliente. */
export default function OrderDetail({ id, admin = false, onRemoved }: { id: string; admin?: boolean; onRemoved?: () => void }) {
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [editing, setEditing] = useState(false)
  const refresh = () => setRevision(value => value + 1)
  useEffect(() => OrderService.subscribeToOrder(id, next => {
    setOrder(next)
    setError('')
    setLoading(false)
  }, cause => {
    setError(cause.message)
    setLoading(false)
  }), [id, revision])

  if (loading) return <Skeleton label="Cargando pedido" />
  if (!order) return <ErrorState retry={refresh}>{error || 'No encontramos este pedido. Puede que se haya eliminado.'}</ErrorState>

  const payment = paymentSummary(order)
  const state = fulfillmentStatus(order.estado)
  const { cliente } = order
  const service = order.servicio === 'domicilio' ? 'Domicilio' : order.servicio === 'local' ? `En el local${cliente.mesa ? ' · ' + placeLabel(cliente.mesa) : ''}` : 'Para llevar'
  const maps = cliente.coordenadas ? `https://maps.google.com/?q=${cliente.coordenadas.lat},${cliente.coordenadas.lng}` : cliente.mapsLink
  const phone = cliente.celular?.replace(/\D/g, '')
  const contact = `https://api.whatsapp.com/send?phone=57${phone}&text=${encodeURIComponent(`Hola ${cliente.nombres}! Te contactamos desde Nonitas Panda sobre tu pedido ${order.numeroOrden}.`)}`
  const live = cliente.ubicacionTiempoReal?.at(-1)
  const serve = async (item: OrderItem, served: boolean) => {
    const mark = (value: boolean) => setOrder(current => current && { ...current, items: current.items.map(line => line.id === item.id ? { ...line, servido: value } : line) })
    mark(served)
    try { await OrderService.setItemServed(order.id, item.id, served) } catch {
      mark(!served)
      notify('No se pudo actualizar el producto. Inténtalo nuevamente.', 'error')
    }
  }

  return <article className="od">
    {error && <p role="alert" className="panel-alert" data-kind="error"><span>No se pudo actualizar el pedido: {error}</span><button type="button" className="panel-text" onClick={refresh}>Reintentar</button></p>}
    <header className="od-head">
      <div><h2>{order.numeroOrden}<Badge tone={payment.balance === 0 ? 'ok' : order.estado === 'cancelado' ? 'neutral' : 'warn'}>{payment.label}</Badge></h2><p>{when(order.createdAt)} · {service}</p></div>
      <div className="od-state">
        {admin ? <select aria-label="Estado del pedido" value={state} onChange={event => void updateOrderStatus(order, event.target.value as typeof state).then(changed => { if (changed) refresh() })}>
          {statusOptions(order).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select> : <Badge tone={state === 'cancelado' ? 'bad' : 'accent'}>{fulfillmentLabels[state]}</Badge>}
        {admin && <>
          <button type="button" className="panel-secondary" onClick={() => setEditing(true)}><Pencil size={17} aria-hidden />Editar</button>
          <ActionMenu label="Más acciones del pedido" actions={[
            phone ? { label: 'Contactar por WhatsApp', icon: MessageCircle, href: contact } : null,
            maps ? { label: 'Ver en Maps', icon: MapPin, href: maps } : null,
            { label: 'Eliminar pedido', icon: Trash2, danger: true, run: () => void removeOrder(order).then(removed => { if (removed) onRemoved?.() }) },
          ]} />
        </>}
      </div>
    </header>

    <div className="od-columns">
      <OrderPayments order={order} canRefund={admin} onChanged={refresh} />

      <div className="od-main">
        <section className="panel-card" aria-labelledby="od-productos">
          <h3 id="od-productos" className="panel-title">Productos ({order.items.reduce((sum, item) => sum + item.qty, 0)})</h3>
          <ul className="panel-list od-items">{order.items.map((item, index) => {
            const toppings = item.product.toppingsIncludedMax ? getToppingNamesList(item.toppingIds, TOPPINGS) : []
            const extras = getExtrasDetail(item.extrasQty, item.qty, EXTRAS, item.extraSelections ?? {}, TOPPINGS)
            const discounts = item.discounts ?? []
            const base = linePrice(item) * item.qty
            const total = base + extras.reduce((sum, extra) => sum + extra.total, 0) - discounts.reduce((sum, discount) => sum + discount.descuento, 0)
            const variant = [item.version && versions[item.version], item.size && sizes[item.size]].filter(Boolean).join(' · ')
            return <li key={item.id || index}>
              <div>
                <p className="od-line"><strong>{item.qty} × {item.product.name}</strong>{total > 0 && <b>{cop(total)}</b>}</p>
                {variant && <small>{variant}</small>}
                {(extras.length > 0 || discounts.length > 0) && <small>Precio del producto: {cop(base)}</small>}
                {toppings.length > 0 && <small>Incluye: {toppings.join(', ')}</small>}
                {extras.map((extra, position) => <small key={position} className="od-line"><span>+ {extra.name}{extra.qty > 1 ? ` × ${extra.qty}` : ''}{extra.selectionNames?.length ? ` (${extra.selectionNames.join(', ')})` : ''}</span><span>{cop(extra.total)}</span></small>)}
                {discounts.map((discount, position) => <small key={position} className="od-line od-discount"><span>{discount.nombre}</span><span>−{cop(discount.descuento)}</span></small>)}
                {item.note?.trim() && <p className="od-note">{item.note}</p>}
                {admin && order.servicio === 'local' && <label className="panel-check"><input type="checkbox" checked={Boolean(item.servido)} onChange={event => void serve(item, event.target.checked)} />
                  Llevado a {cliente.mesa ? placeLabel(cliente.mesa) : 'la mesa'}{item.qty > 1 && ` (las ${item.qty} unidades)`}</label>}
              </div>
            </li>
          })}</ul>
          <dl className="od-totals">
            {order.subtotal !== order.total && <div><dt>Subtotal</dt><dd>{cop(order.subtotal)}</dd></div>}
            {order.servicio === 'domicilio' && <div><dt>Envío</dt><dd>{cop(order.delivery)}</dd></div>}
            {(order.descuentoTotal ?? 0) > 0 && <>
              {(order.promociones ?? []).map((promo, index) => <div key={index}><dt>{promo.nombre}</dt><dd>−{cop(promo.descuento)}</dd></div>)}
              <div><dt>Descuento total</dt><dd>−{cop(order.descuentoTotal!)}</dd></div>
            </>}
            <div data-total><dt>Total</dt><dd>{cop(order.total)}</dd></div>
            {order.detallesPago?.length ? order.detallesPago.map((item, index) => <div key={index}>
              <dt>{paymentMethodLabel(item.metodo)}{order.servicio === 'domicilio' && item.entregadoDomiciliario && ' · al domiciliario'}</dt><dd>{cop(item.monto)}</dd>
            </div>) : <div><dt>Método previsto</dt><dd>{paymentMethodLabel(order.formaPago)}</dd></div>}
          </dl>
        </section>

        <section className="panel-card" aria-labelledby="od-cliente">
          <h3 id="od-cliente" className="panel-title">Cliente y entrega</h3>
          <dl className="od-facts">
            <div><dt>Cliente</dt><dd>{cliente.nombres || 'Consumidor final'}</dd></div>
            {admin && phone && <div><dt>Teléfono</dt><dd><a className="panel-text" href={'tel:' + phone}><Phone size={16} aria-hidden />{cliente.celular}</a></dd></div>}
            {admin && cliente.cedula && <div><dt>Cédula (descuento de cumpleaños)</dt><dd>{cliente.cedula}</dd></div>}
            <div><dt>Servicio</dt><dd>{service}</dd></div>
            {order.servicio === 'domicilio' && <div data-wide><dt>Dirección</dt><dd>{[cliente.direccion, cliente.barrio].filter(Boolean).join(' · ') || 'Sin dirección'}{cliente.referencia && <small>{cliente.referencia}</small>}
              {maps && <a className="panel-text" target="_blank" rel="noreferrer" href={maps}><MapPin size={16} aria-hidden />Ver en Google Maps</a>}
              {live && (cliente.ubicacionTiempoReal?.length ?? 0) > 1 && <small>Ubicación en tiempo real, actualizada {when(live.timestamp)}</small>}</dd></div>}
            {admin && order.notaAdmin && <div data-wide><dt>Nota interna</dt><dd>{order.notaAdmin}</dd></div>}
          </dl>
        </section>

        {admin && phone && <details className="panel-card panel-details"><summary>Enviar mensaje al cliente</summary><OrderMessages order={order} /></details>}
        {admin && <details className="panel-card panel-details"><summary>Calculadora de cambio y reparto</summary><CashSplit order={order} /></details>}
        <details className="panel-card panel-details"><summary>Historial del pedido</summary>
          <OrderActivity orderId={order.id} revision={order.updatedAt.toMillis() + revision} />
          {(order.historialEstado?.length ?? 0) > 1 && <><h4 className="panel-label">Cambios de estado</h4>
            <ul className="panel-list">{order.historialEstado!.map((entry, index) => <li key={index}><span>{fulfillmentLabels[fulfillmentStatus(entry.estado)]}</span><small>{when(entry.timestamp)}</small></li>)}</ul></>}
          <p className="panel-note">Última actualización: {when(order.updatedAt)}</p>
        </details>
      </div>
    </div>
    {editing && <OrderEditModal order={order} onClose={() => setEditing(false)} onSave={() => { notify('Pedido actualizado.'); refresh() }} />}
  </article>
}
