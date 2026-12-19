import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, Printer, Undo2 } from 'lucide-react'
import { NEQUI_PHONE } from '../../data/constants'
import { cop } from '../../lib/format'
import { paymentSummary } from '../../lib/orderStatus'
import { completeSubmission, submissionIdentity } from '../../lib/submission'
import { supabase } from '../../lib/supabase'
import type { PedidoFirestore } from '../../types/order'
import SaleTicket, { type Ticket } from './SaleTicket'
import { Field, Segmented } from './ui/controls'
import { notify } from './ui/feedback'

type Payment = { id: string; amount: number; method: string; created_at: string; note: string }
const methods = [{ id: 'Efectivo', label: 'Efectivo' }, { id: 'Transferencia', label: 'Transferencia' }] as const

export default function OrderPayments({ order, onChanged, canRefund = true }: { canRefund?: boolean; order: PedidoFirestore & { id: string }; onChanged: () => void }) {
  const { id: orderId, total } = order
  const cancelled = order.estado === 'cancelado'
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [payments, setPayments] = useState<Payment[]>([])
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<typeof methods[number]['id']>('Efectivo')
  const [refund, setRefund] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const lock = useRef(false)
  const [ready, setReady] = useState(false)
  const [revision, setRevision] = useState(0)
  const { collected: paid, balance } = paymentSummary(order)

  useEffect(() => {
    let active = true
    setReady(false)
    void supabase!.from('order_payments').select('*').eq('order_id', orderId).order('created_at').then(({ data, error: loadError }) => {
      if (!active) return
      if (loadError) setError(loadError.message)
      else {
        setPayments(data)
        setReady(true)
      }
    })
    return () => { active = false }
  }, [orderId, paid, revision])

  const printCollection = (payment: Payment) => setTicket({
    number: order.numeroOrden,
    customer: order.cliente.nombres || 'Consumidor final',
    date: new Date(payment.created_at),
    payment: payment.method,
    paid: true,
    quote: { items: order.items, delivery: order.delivery, total, descuentoTotal: order.descuentoTotal ?? 0 },
    collection: {
      id: payment.id,
      amount: payment.amount,
      cashDetail: payment.note?.startsWith('Recibido:') ? payment.note : undefined,
    },
  })
  const reload = () => { setError(''); setRevision(value => value + 1); onChanged() }
  const change = (next: { refund?: boolean; method?: typeof method }) => {
    setError('')
    if (next.method) setMethod(next.method)
    if (next.refund !== undefined) { setRefund(next.refund); setAmount('') }
  }

  const synchronized = ready && paid === payments.reduce((sum, payment) => sum + payment.amount, 0)
  const tendered = Number(amount)
  const cash = !refund && method === 'Efectivo'
  const applied = cash ? Math.min(tendered, balance) : tendered
  const cashBack = cash ? tendered - applied : 0
  const limit = refund ? paid : balance
  const unavailable = !synchronized || limit <= 0 || (!refund && cancelled)
  const excessive = !cash && tendered > limit
  const collectable = balance > 0 && !cancelled

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (unavailable || excessive || !Number.isSafeInteger(tendered) || tendered <= 0 || lock.current || !supabase) return
    lock.current = true
    setSaving(true)
    setError('')
    const data = { p_order_id: orderId, p_amount: applied * (refund ? -1 : 1), p_method: method }
    const identity = submissionIdentity('payment', data)
    const note = cash ? `Recibido: ${cop(tendered)} · Cambio: ${cop(cashBack)}`
      : refund ? 'Devolución registrada en caja' : 'Cobro registrado en caja'
    try {
      const { data: paymentId, error: saveError } = await supabase.rpc('record_order_payment', {
        ...data, p_request_id: identity.requestId, p_note: note,
      })
      if (saveError) throw saveError
      completeSubmission('payment')
      setAmount('')
      if (!refund) printCollection({ id: paymentId, amount: applied, method, note, created_at: new Date().toISOString() })
      notify(refund ? 'Devolución guardada.' : applied === balance
        ? `Pago completo guardado.${cashBack ? ' Cambio: ' + cop(cashBack) + '.' : ''}`
        : 'Abono guardado. Aún queda saldo pendiente.')
      setRefund(false)
      setReady(false)
      setRevision(value => value + 1)
      onChanged()
    } catch (cause) {
      setError((cause as { message?: string } | null)?.message || 'No se pudo guardar.')
    } finally {
      lock.current = false
      setSaving(false)
    }
  }

  return <section id="cobros-pedido" className="panel-card od-pay" aria-labelledby="collection-title">
    {ticket && <SaleTicket ticket={ticket} />}
    <h3 id="collection-title" className="panel-title">{canRefund ? 'Cobros y devoluciones' : 'Cobros del pedido'}</h3>
    <dl className="panel-figures">
      <div><dt>Cobrado</dt><dd>{ready ? cop(paid) : '—'}</dd></div>
      <div data-tone={balance > 0 ? 'warn' : undefined}><dt>Saldo pendiente</dt><dd>{ready ? cop(balance) : '—'}</dd></div>
    </dl>
    {ready && !refund && balance === 0 && <p className="od-settled"><Check size={18} aria-hidden />Pedido pagado por completo.</p>}
    {ready && cancelled && balance > 0 && <p className="panel-note">El pedido está cancelado y no admite cobros.</p>}
    {(collectable || refund) && <form onSubmit={register}>
      {refund && <p className="panel-label">Registrar devolución</p>}
      <Segmented variant="switch" label="Método de pago" value={method} change={value => change({ method: value })} options={methods} />
      {!refund && method === 'Transferencia' && NEQUI_PHONE && <p className="panel-note">Nequi {NEQUI_PHONE}</p>}
      <Field label={cash ? 'Efectivo recibido ($)' : refund ? 'Importe a devolver ($)' : 'Importe a cobrar ($)'}
        error={ready && excessive && `${refund ? 'La devolución supera el dinero cobrado' : 'La transferencia supera el saldo pendiente'} (${cop(limit)}).`}>
        <input required min="1" step="1" type="number" inputMode="numeric" value={amount} onChange={event => { setAmount(event.target.value); setError('') }} />
      </Field>
      {ready && limit > 0 && tendered !== limit && <button type="button" className="panel-text" onClick={() => setAmount(String(limit))}>{refund ? 'Devolver todo' : 'Usar saldo completo'} ({cop(limit)})</button>}
      {ready && cash && !unavailable && cashBack > 0 && <p aria-live="polite" className="od-change">Cambio <strong>{cop(cashBack)}</strong></p>}
      <div className="od-pay-actions">
        {refund && <button type="button" className="panel-secondary" disabled={saving} onClick={() => change({ refund: false })}>Cancelar</button>}
        <button className="panel-primary" disabled={saving || unavailable || excessive || !Number.isSafeInteger(tendered) || tendered <= 0}>
          <Check size={18} aria-hidden />{saving ? 'Guardando…' : refund ? 'Registrar devolución' : 'Registrar cobro'}
        </button>
      </div>
    </form>}
    {error && <p role="alert" className="panel-alert" data-kind="error"><span>{error}</span><button type="button" className="panel-text" onClick={reload}>Actualizar</button></p>}
    {ready && !synchronized && <p role="status" className="panel-alert"><span>Actualizando el saldo del pedido…</span><button type="button" className="panel-text" onClick={reload}>Actualizar</button></p>}
    {payments.length > 0 && <div className="od-history">
      <h4 className="panel-label">Movimientos registrados</h4>
      <ul className="panel-list">{payments.map(payment => <li key={payment.id}>
        <div>{payment.amount < 0 ? 'Devolución · ' : ''}{payment.method}<small>{new Date(payment.created_at).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'medium', timeStyle: 'short' })}</small></div>
        <strong>{cop(payment.amount)}</strong>
        {payment.amount > 0 && <button type="button" className="panel-icon" title="Reimprimir" aria-label={'Reimprimir comprobante de ' + cop(payment.amount)} onClick={() => printCollection(payment)}><Printer size={18} /></button>}
      </li>)}</ul>
    </div>}
    {canRefund && ready && paid > 0 && !refund && <button type="button" className="panel-text" onClick={() => change({ refund: true })}><Undo2 size={17} aria-hidden />Registrar devolución</button>}
  </section>
}
