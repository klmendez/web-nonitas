import { Fragment, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Armchair, CirclePlus, Download, Eye, List, ListChecks, MapPin, MessageCircle, Pencil, ReceiptText, RefreshCw, ShoppingBag, SlidersHorizontal, Trash2, Truck } from 'lucide-react'
import { bogotaToday, periodDates, type AdminPeriod } from '../../lib/adminPeriods'
import { cop } from '../../lib/format'
import { fulfillmentLabels, fulfillmentStatus, paymentSummary } from '../../lib/orderStatus'
import { placeLabel } from '../../lib/tablePlaces'
import { buildOrderQuickMessages } from '../../lib/whatsappTemplates'
import type { PedidoFirestore } from '../../types/order'
import { EmptyState, Pagination } from './AdminState'
import { exportOrders, removeOrder, statusOptions, updateOrderStatus } from './orderActions'
import TablesView from './TablesView'
import ActionMenu from './ui/ActionMenu'
import { Badge, SearchField, Segmented } from './ui/controls'
import { useSearchParam, useViewParams } from './ui/useViewParams'
import { WhatsAppDialog } from './WhatsAppQuickSend'
import './CashierOrdersBoard.css'

type Order = PedidoFirestore & { id: string }
type Fulfillment = keyof typeof fulfillmentLabels
const size = 15
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' })
const time = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const filters = ['Todos', 'Pendientes', 'Pagados', 'Entregados'] as const
type Filter = typeof filters[number]
const periods = { todos: 'Todas las fechas', dia: 'Día', semana: 'Semana', mes: 'Mes' } as const

function matches(order: Order, filter: Filter) {
  if (filter === 'Todos') return true
  if (order.estado === 'cancelado') return false
  if (filter === 'Entregados') return order.estado === 'entregado'
  return filter === 'Pagados' ? paymentSummary(order).balance === 0 : paymentSummary(order).balance > 0
}
function serviceLabel(order: Order) {
  if (order.servicio === 'local') return order.cliente.mesa ? placeLabel(order.cliente.mesa) : 'En el local'
  return order.servicio === 'domicilio' ? 'Domicilio' : 'Para llevar'
}
const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

type Props = { orders: Order[]; refresh: () => void; takingOrders?: boolean; tablesFirst?: boolean; /** Solo administración: permite editar, cambiar el estado, exportar y eliminar. */
  admin?: { edit: (order: Order) => void }
}

export default function CashierOrdersBoard({ orders, refresh, takingOrders = false, tablesFirst = takingOrders, admin }: Props) {
  const { get, set } = useViewParams()
  const view = get('vista') || (tablesFirst ? 'mesas' : 'lista')
  const busyPlaces = new Set(orders
    .filter(order => matches(order, 'Pendientes') && order.servicio === 'local' && Number(order.cliente.mesa) > 0)
    .map(order => Number(order.cliente.mesa)))
  return <div className="panel-stack">
    <div className="panel-toolbar">
      <Segmented variant="switch" label="Vista de pedidos" value={view} change={value => set({ vista: value })} options={[
        { id: 'lista', label: 'Lista', icon: List },
        { id: 'mesas', label: 'Mesas', icon: Armchair, count: busyPlaces.size || undefined },
      ]} />
      <button type="button" className="panel-icon" aria-label="Actualizar pedidos y mesas" title="Actualizar" onClick={refresh}><RefreshCw size={19} /></button>
      {!takingOrders && <div className="panel-push panel-toolbar">
        {admin && <Link className="panel-secondary" to="/admin?seccion=tomar-pedido" aria-label="Tomar pedido"><CirclePlus size={18} aria-hidden /><span className="not-phone">Tomar pedido</span><span className="only-phone">Pedido</span></Link>}
        <Link className="panel-primary co-sell" to="/admin?seccion=registrar-venta"><CirclePlus size={18} aria-hidden />Registrar venta</Link>
      </div>}
    </div>
    {view === 'mesas' ? <TablesView orders={orders} takingOrders={takingOrders} canConfigure={Boolean(admin)} />
      : <OrderList orders={takingOrders ? orders.filter(order => order.servicio === 'local' && Number(order.cliente.mesa) > 0) : orders} takingOrders={takingOrders} admin={admin} />}
  </div>
}

function OrderList({ orders, takingOrders, admin }: Pick<Props, 'orders' | 'takingOrders' | 'admin'>) {
  const navigate = useNavigate()
  const location = useLocation()
  const { get, set } = useViewParams()
  const [search, setSearch] = useSearchParam()
  const usual = admin ? 'todos' : 'dia'
  const period = (get('periodo') || usual) as AdminPeriod | 'todos'
  const date = get('fecha') || bogotaToday()
  const status = (get('estado') || 'todos') as Fulfillment | 'todos'
  const filter = filters.find(item => item === get('filtro')) ?? 'Todos'
  const [expanded, setExpanded] = useState('')
  const [messaging, setMessaging] = useState<Order | null>(null)
  const extra = Number(period !== usual) + Number(status !== 'todos')
  const [showFilters, setShowFilters] = useState(extra > 0)
  const filterBy = (changes: Record<string, string | null>) => set({ ...changes, pagina: null })

  const range = period === 'todos' ? null : periodDates(date, period)
  const recent = orders.filter(order => {
    const orderDay = day.format(order.createdAt.toDate())
    return (!range || (orderDay >= range.from && orderDay < range.until))
      && (status === 'todos' || fulfillmentStatus(order.estado) === status)
      && normalize([order.numeroOrden, order.cliente.nombres, order.cliente.celular, serviceLabel(order)].join(' ')).includes(normalize(search))
  })
  const visible = recent.filter(order => matches(order, filter))
  const page = Math.min(Math.max(1, Number(get('pagina')) || 1), Math.max(1, Math.ceil(visible.length / size)))
  const reset = () => {
    setSearch('')
    set({ buscar: null, filtro: null, estado: null, fecha: null, pagina: null, periodo: admin ? null : 'todos' })
  }
  // El detalle recibe estos filtros y los devuelve al volver.
  const back = { volver: location.search }
  const open = (order: Order) => navigate('/admin/pedido/' + order.id, { state: back })
  const maps = (order: Order) => order.cliente.coordenadas
    ? `https://maps.google.com/?q=${order.cliente.coordenadas.lat},${order.cliente.coordenadas.lng}` : order.cliente.mapsLink

  return <section className="panel-stack" aria-label="Lista de pedidos">
    <div className="panel-toolbar">
      <SearchField label="Buscar pedido, cliente o mesa" value={search} change={setSearch} />
      <button type="button" className="panel-secondary" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
        <SlidersHorizontal size={17} aria-hidden />Filtros{extra > 0 && ` (${extra})`}
      </button>
    </div>
    {showFilters && <div className="panel-toolbar co-filters">
      <select aria-label="Período de pedidos" value={period} onChange={event => filterBy({ periodo: event.target.value })}>
        {Object.entries(periods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      {period !== 'todos' && <input type="date" aria-label="Fecha de los pedidos" value={date} onChange={event => { if (event.target.value) filterBy({ fecha: event.target.value }) }} />}
      <select aria-label="Filtrar por estado" value={status} onChange={event => filterBy({ estado: event.target.value === 'todos' ? null : event.target.value })}>
        <option value="todos">Todos los estados</option>
        {Object.entries(fulfillmentLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
      </select>
      {admin && <button type="button" className="panel-secondary" disabled={!visible.length} onClick={() => exportOrders(visible)}><Download size={17} aria-hidden />Exportar ({visible.length})</button>}
    </div>}
    <Segmented label="Filtrar por pago y entrega" value={filter} change={value => filterBy({ filtro: value === 'Todos' ? null : value })}
      options={filters.map(id => ({ id, label: id, count: recent.filter(order => matches(order, id)).length }))} />
    {visible.length > 0 ? <div className="panel-data co-orders"><table>
      <thead><tr><th>Pedido</th><th>Cliente</th><th>Servicio</th><th>Total</th><th>Pago</th><th>Estado</th><th><span className="sr-only">Acciones</span></th></tr></thead>
      <tbody>{visible.slice((page - 1) * size, page * size).map(order => {
        const ServiceIcon = order.servicio === 'local' ? Armchair : order.servicio === 'domicilio' ? Truck : ShoppingBag
        const payment = paymentSummary(order)
        const state = fulfillmentStatus(order.estado)
        const place = maps(order)
        const toggle = () => setExpanded(expanded === order.id ? '' : order.id)
        return <Fragment key={order.id}>
          <tr data-open={takingOrders ? undefined : true} onClick={takingOrders ? undefined : event => {
            const target = event.target
            if (target instanceof Element && event.currentTarget.contains(target) && !target.closest('a, button, select, dialog')) open(order)
          }}>
            <td data-cell="title">{takingOrders ? order.numeroOrden : <Link to={'/admin/pedido/' + order.id} state={back}>{order.numeroOrden}</Link>}<small>{time.format(order.createdAt.toDate())}</small></td>
            <td data-cell="meta">{order.cliente.nombres || 'Consumidor final'}</td>
            <td data-cell="meta"><span className="co-service"><ServiceIcon size={16} aria-hidden />{serviceLabel(order)}</span></td>
            <td data-cell="value">{cop(order.total)}{payment.collected > 0 && payment.balance > 0 && <small>Debe {cop(payment.balance)}</small>}</td>
            <td data-cell="status"><Badge tone={payment.balance === 0 ? 'ok' : order.estado === 'cancelado' ? 'neutral' : 'warn'}>{payment.label}</Badge></td>
            <td data-cell="status">{admin ? <select aria-label={'Estado de ' + order.numeroOrden} value={state} onChange={event => void updateOrderStatus(order, event.target.value as Fulfillment)}>
              {statusOptions(order).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
              : <Badge tone={state === 'cancelado' ? 'bad' : state === 'entregado' ? 'accent' : 'neutral'}>{fulfillmentLabels[state]}</Badge>}</td>
            <td data-cell="actions">{takingOrders
              ? <button type="button" className="panel-icon" aria-label={'Productos de ' + order.numeroOrden} aria-expanded={expanded === order.id} onClick={toggle}><Eye size={19} /></button>
              : <ActionMenu label={'Acciones de ' + order.numeroOrden} actions={[
                { label: 'Ver y cobrar', icon: ReceiptText, run: () => open(order) },
                { label: expanded === order.id ? 'Ocultar productos' : 'Ver productos', icon: ListChecks, run: toggle },
                admin && { label: 'Editar pedido', icon: Pencil, run: () => admin.edit(order) },
                admin && order.cliente.celular ? { label: 'Enviar WhatsApp', icon: MessageCircle, run: () => setMessaging(order) } : null,
                place ? { label: 'Ver ubicación', icon: MapPin, href: place } : null,
                admin && { label: 'Eliminar pedido', icon: Trash2, danger: true, run: () => void removeOrder(order) },
              ]} />}</td>
          </tr>
          {expanded === order.id && <tr className="co-expanded"><td data-cell="wide" colSpan={7}>
            <ul>{order.items.map((item, index) => <li key={index}>{item.qty} × {item.product.name}{item.version ? ' (' + item.version + ')' : ''}</li>)}</ul>
            <small>{[`Pago: ${order.formaPago}`, (order.descuentoTotal ?? 0) > 0 && `Descuento: ${cop(order.descuentoTotal ?? 0)}`, order.cliente.celular, order.cliente.direccion, order.cliente.referencia].filter(Boolean).join(' · ')}</small>
          </td></tr>}
        </Fragment>
      })}</tbody>
    </table></div>
      : <EmptyState reset={orders.length ? reset : undefined}>{orders.length ? 'No hay pedidos que coincidan con los filtros.' : 'Todavía no hay pedidos.'}</EmptyState>}
    <Pagination total={visible.length} page={page} size={size} change={next => { set({ pagina: String(next) }); window.scrollTo({ top: 0 }) }} />
    {messaging && <WhatsAppDialog phone={messaging.cliente.celular} templates={buildOrderQuickMessages(messaging)} close={() => setMessaging(null)} />}
  </section>
}
