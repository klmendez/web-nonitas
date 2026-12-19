import { useState } from 'react'
import { Send } from 'lucide-react'
import { paymentMethodLabel } from '../../data/constants'
import { cop } from '../../lib/format'
import type { PedidoFirestore } from '../../types/order'
import { Field } from './ui/controls'

function presets(order: PedidoFirestore): [label: string, text: string][] {
  const products = order.items.map(item => {
    const details = [
      item.version && (item.version === 'ahogada' ? 'Ahogada' : 'Picosa'),
      item.size && (item.size === 'pequeno' ? 'Peq' : item.size === 'mediano' ? 'Med' : 'Gde'),
    ].filter(Boolean).join(' · ')
    return `• x${item.qty} ${item.product.name}${details && ` (${details})`}`
  }).join('\n')
  const address = order.servicio === 'domicilio' && order.cliente.direccion
    ? `\nDirección: ${order.cliente.direccion}${order.cliente.barrio ? ` (${order.cliente.barrio})` : ''}` : ''
  const payment = `${(order.descuentoTotal ?? 0) > 0 ? `\nDescuento: -${cop(order.descuentoTotal!)}` : ''}\nTotal: ${cop(order.total)} · ${paymentMethodLabel(order.formaPago)}`
  const compose = (status: string, closing: string, delivery = '') =>
    `Hola ${order.cliente.nombres}!\n\n${status}\n\nProductos:\n${products}${delivery}${payment}\n\n${closing}`
  const code = `*${order.numeroOrden}*`
  return [
    ['Confirmado', compose(`Tu pedido ${code} ha sido *CONFIRMADO*.`, '¡Gracias por elegir Nonitas Panda!', address)],
    ['En preparación', compose(`Tu pedido ${code} está en *PREPARACIÓN*.`, 'Pronto estará listo. ¡Te avisamos!', address)],
    ['En camino', compose(`Tu pedido ${code} ya está *EN CAMINO*.`, '¡Espéralo pronto!', address)],
    ['Listo para recoger', compose(`Tu pedido ${code} está *LISTO PARA RECOGER*.`, '¡Pasa cuando quieras!')],
    ['Pago pendiente', compose(`Recordatorio: tu pedido ${code} tiene *PAGO PENDIENTE*.`, 'Coordina el pago con nuestra tienda. Envíanos el comprobante para confirmar. ¡Gracias!')],
    ['Entregado', compose(`Tu pedido ${code} ha sido *ENTREGADO*.`, '¿Todo estuvo bien? ¡Nos encantaría saber tu opinión!')],
  ]
}

export default function OrderMessages({ order }: { order: PedidoFirestore }) {
  const [text, setText] = useState('')
  const number = order.cliente.celular.replace(/\D/g, '')
  const phone = number.startsWith('57') ? number : '57' + number
  return <>
    <div className="panel-chips od-presets" role="group" aria-label="Plantillas">{presets(order).map(([label, message]) =>
      <button key={label} type="button" aria-pressed={text === message} onClick={() => setText(message)}>{label}</button>)}</div>
    <Field label="Mensaje"><textarea rows={4} value={text} onChange={event => setText(event.target.value)} placeholder="Elige una plantilla o escribe tu mensaje" /></Field>
    <button type="button" className="panel-primary" disabled={!text.trim()} onClick={() => window.open(`https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text.trim())}`, '_blank')}>
      <Send size={17} aria-hidden />Enviar por WhatsApp
    </button>
  </>
}
