import { useState } from 'react'
import { cop } from '../../lib/format'
import { OrderService } from '../../services/orderService'
import type { PedidoFirestore } from '../../types/order'
import { Field } from './ui/controls'
import { notify } from './ui/feedback'

const digits = (value: string) => value.replace(/\D/g, '')
const thousands = (value: string) => value && Number(value).toLocaleString('es-CO')

/** Cambio para el cliente y reparto del dinero entre el domiciliario y el negocio. */
export default function CashSplit({ order }: { order: PedidoFirestore & { id: string } }) {
  const [received, setReceived] = useState('')
  const [courier, setCourier] = useState(String(order.montoDomiciliario || order.delivery || ''))
  const [busy, setBusy] = useState(false)
  const money = Number(received)
  const share = Number(courier)
  const save = async () => {
    setBusy(true)
    try {
      await OrderService.updateOrder(order.id, { montoDomiciliario: share, montoNegocio: order.total - share })
      notify('Reparto guardado.')
    } catch { notify('No se pudo guardar el reparto.', 'error') } finally { setBusy(false) }
  }
  return <>
    <div className="panel-fields">
      <Field label="El cliente entrega ($)"><input inputMode="numeric" placeholder="0" value={thousands(received)} onChange={event => setReceived(digits(event.target.value))} /></Field>
      <Field label="Para el domiciliario ($)"><input inputMode="numeric" placeholder="0" value={thousands(courier)} onChange={event => setCourier(digits(event.target.value))} /></Field>
    </div>
    <dl className="od-totals" aria-live="polite">
      <div><dt>Total del pedido</dt><dd>{cop(order.total)}</dd></div>
      {money > 0 && <div data-total><dt>{money < order.total ? 'Falta por pagar' : 'Cambio para el cliente'}</dt><dd>{cop(Math.abs(money - order.total))}</dd></div>}
      {share > 0 && <div><dt>Para Nonitas Panda</dt><dd>{cop(order.total - share)}</dd></div>}
    </dl>
    <button type="button" className="panel-secondary" disabled={!share || busy} onClick={() => void save()}>{busy ? 'Guardando…' : 'Guardar reparto'}</button>
  </>
}
