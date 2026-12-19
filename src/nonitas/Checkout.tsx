import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { ArrowLeft, Check, Store, Truck } from 'lucide-react'
import { FaWhatsapp } from 'react-icons/fa'
import { cartTotal, itemTotal, reviewItem, type Item } from './cart'
import {
  isMobile,
  loadProfile,
  normalizeMobile,
  prepareReference,
  rememberProfile,
  sameAddress,
  withPhone,
  type Customer,
} from './checkoutData'
import { deliveryFee, findDeliveryZone } from './delivery'
import NeighborhoodField from './NeighborhoodField'
import type { Barrio } from '../data/barrios'
import { supabase } from '../lib/supabase'
import { submissionIdentity } from '../lib/submission'
import { money } from './menu'
import { selectedOptions } from './options'

type Props = {
  cart: Item[]
  notes: string
  whatsapp: string
  customer: Customer
  setCustomer: Dispatch<SetStateAction<Customer>>
  zones: readonly Barrio[]
}

export default function Checkout({
  cart,
  notes,
  whatsapp,
  customer,
  setCustomer,
  zones,
}: Props) {
  const [prepared, setPrepared] = useState<{
    id: string
    message: string
    total: number | null
    discount: number
  } | null>(null)
  const [error, setError] = useState('')
  const [payment, setPayment] = useState<'Efectivo' | 'Transferencia'>('Efectivo')
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const phone = normalizeMobile(customer.phone)
  const profile = useMemo(() => loadProfile(phone), [phone])
  const canOrder = cart.length > 0 && !cart.some(reviewItem)
  const subtotal = cartTotal(cart)
  const fee = deliveryFee(customer.service, customer.neighborhood, zones)
  const delivery = customer.service === 'domicilio'
  const total = fee === null ? null : subtotal + fee
  const productCount = cart.reduce((count, item) => count + item.qty, 0)

  useLayoutEffect(() => {
    if (!prepared) return
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [prepared])

  function update<K extends keyof Customer>(key: K, value: Customer[K]) {
    setCustomer((current) => ({ ...current, [key]: value }))
  }

  async function prepare(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canOrder || savingRef.current) return
    if (!isMobile(phone)) {
      setError('Escribe un celular colombiano de 10 dígitos, con o sin +57.')
      event.currentTarget
        .querySelector<HTMLInputElement>('#checkout-phone')
        ?.focus()
      return
    }
    if (
      !customer.name.trim() ||
      !customer.service ||
      (delivery && (!customer.neighborhood.trim() || !customer.address.trim()))
    ) {
      setError(
        'Completa el nombre, la forma de entrega y los datos de domicilio que correspondan.',
      )
      return
    }
    let savedId: string | undefined
    let discount = 0
    let quotedFee = fee
    let quotedTotal = total
    if (supabase) {
      const zone = findDeliveryZone(customer.neighborhood, zones)
      const payload = {
        cliente: {
          celular: phone,
          nombres: customer.name.trim(),
          direccion: delivery ? customer.address.trim() : '',
          barrio: delivery ? zone?.name ?? customer.neighborhood.trim() : undefined,
          barrioId: delivery ? zone?.id : undefined,
          referencia: delivery ? customer.reference.trim() : undefined,
        },
        servicio: delivery ? 'domicilio' : 'llevar',
        formaPago: payment,
        expectedSubtotal: subtotal,
        deliveryPending: delivery && fee === null,
        comentarios: notes.trim(),
        items: cart.map((line) => ({
          id: line.id,
          product: { id: line.product.id },
          qty: line.qty,
          note: [
            ...selectedOptions(line.product.photo, line.choices).map(({ label, option }) => `${label}: ${option}`),
            line.note,
          ].filter(Boolean).join(' · '),
        })),
      }
      savingRef.current = true
      setSaving(true)
      setError('')
      try {
        const { requestId } = submissionIdentity('nonitas-checkout', payload)
        const { data, error: checkoutError } = await supabase.rpc('submit_nonitas_order', {
          payload: { ...payload, requestId },
        }).single<{ order_number: string; subtotal: number; delivery: number; total: number; discount: number; delivery_pending: boolean }>()
        if (checkoutError || !data) throw new Error(checkoutError?.message || 'No llegó la confirmación del pedido.')
        savedId = data.order_number
        discount = data.discount
        quotedFee = data.delivery_pending ? null : data.delivery
        quotedTotal = data.delivery_pending ? null : data.total
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No pudimos guardar el pedido. Intenta de nuevo.')
        return
      } finally {
        savingRef.current = false
        setSaving(false)
      }
    }
    const message = [
      `${customer.name.trim()} · +57 ${phone}`,
      delivery
        ? `Domicilio · ${customer.neighborhood.trim()}\nDirección: ${customer.address.trim()}`
        : 'Recoger en el local',
      delivery &&
        customer.reference.trim() &&
        `Referencia: ${customer.reference.trim()}`,
      ...cart.map((line) =>
        [
          `• ${line.qty} × ${line.product.name} — ${money(itemTotal(line))}`,
          ...selectedOptions(line.product.photo, line.choices).map(
            ({ label, option, cost }) =>
              `  ${label}: ${option}${cost ? ` (+${money(cost)} por unidad)` : ''}`,
          ),
          line.note && `  Observaciones: ${line.note}`,
        ]
          .filter(Boolean)
          .join('\n'),
      ),
      `Productos: ${money(subtotal)}`,
      delivery && `Domicilio: ${quotedFee === null ? 'Por confirmar' : money(quotedFee)}`,
      discount > 0 && `Descuento: ${money(discount)}`,
      `Total: ${quotedTotal === null ? 'Por confirmar con el domicilio' : money(quotedTotal)}`,
      `Forma de pago: ${payment}`,
      notes.trim() && `Nota del pedido: ${notes.trim()}`,
      '¿Me confirman disponibilidad y entrega?',
    ]
      .filter(Boolean)
      .join('\n\n')
    const id = savedId ?? prepareReference(phone, message)
    rememberProfile(phone, customer)
    setPrepared({
      id,
      message: `¡Hola, Nonitas Panda! Este es mi pedido ${id}.\n\n${message}`,
      total: quotedTotal,
      discount,
    })
    setError('')
  }

  if (!canOrder) {
    return (
      <section className="wrap empty">
        <h1>Revisa tu pedido</h1>
        <p>
          Agrega un producto y completa sus personalizaciones antes de
          continuar.
        </p>
        <a href="#pedido" className="primary">
          <ArrowLeft /> Ver mi pedido
        </a>
      </section>
    )
  }

  return (
    <section className="wrap checkout-page">
      <a href="#pedido" className="checkout-back">
        <ArrowLeft size={17} /> Mi pedido
      </a>
      <h1 ref={heading} tabIndex={-1}>
        {prepared ? 'Pedido preparado' : 'Datos del pedido'}
      </h1>
      {prepared ? (
        <div className="checkout-ready">
          <Check size={24} />
          <p>
            Referencia <strong>{prepared.id}</strong>
          </p>
          {prepared.discount > 0 && <p>Descuento aplicado {money(prepared.discount)}</p>}
          <p>{prepared.total === null ? 'Total pendiente de confirmar con el domicilio' : `Total ${money(prepared.total)}`}</p>
          <p>
            Envía tu pedido a la tienda para confirmar disponibilidad y entrega.
          </p>
          <a
            className="primary"
            target="_blank"
            rel="noreferrer"
            href={whatsapp + '?text=' + encodeURIComponent(prepared.message)}
          >
            <FaWhatsapp /> Enviar pedido por WhatsApp
          </a>
          <button
            type="button"
            className="secondary"
            onClick={() => setPrepared(null)}
            hidden={Boolean(supabase)}
          >
            Editar mis datos
          </button>
        </div>
      ) : (
        <form className="checkout-grid" onSubmit={prepare}>
          <div className="checkout-fields">
            <fieldset>
              <legend>Contacto</legend>
              <label htmlFor="checkout-phone">Celular</label>
              <input
                id="checkout-phone"
                type="tel"
                required
                autoComplete="tel"
                maxLength={24}
                placeholder="300 123 4567"
                value={customer.phone}
                aria-invalid={!!error && !isMobile(phone)}
                onChange={(event) => {
                  const { value } = event.target
                  setCustomer((current) => withPhone(current, value))
                  setError('')
                }}
              />
              {profile && (
                <p className="known-customer" role="status">
                  <Check size={17} aria-hidden="true" /> Completamos los datos que guardaste.
                </p>
              )}
              <label htmlFor="checkout-name">Nombre y apellido</label>
              <input
                id="checkout-name"
                autoComplete="name"
                required
                maxLength={100}
                value={customer.name}
                onChange={(event) => update('name', event.target.value)}
              />
            </fieldset>

            <fieldset>
              <legend>¿Cómo quieres recibirlo?</legend>
              <div className="delivery-methods">
                <label>
                  <input
                    type="radio"
                    name="service"
                    required
                    checked={delivery}
                    onChange={() => update('service', 'domicilio')}
                  />
                  <Truck size={18} /> Domicilio
                </label>
                <label>
                  <input
                    type="radio"
                    name="service"
                    required
                    checked={customer.service === 'recoger'}
                    onChange={() => update('service', 'recoger')}
                  />
                  <Store size={18} /> Recoger
                </label>
              </div>
              {delivery && (
                <>
                  {!!profile?.addresses.length && (
                    <div className="saved-addresses" role="radiogroup" aria-label="Direcciones guardadas">
                      {profile.addresses.map((saved) => (
                        <label key={[saved.neighborhood, saved.address].join('|')}>
                          <input
                            type="radio"
                            name="saved-address"
                            checked={sameAddress(saved, customer)}
                            onChange={() => setCustomer((current) => ({ ...current, ...saved }))}
                          />
                          <span><b>{saved.address}</b>{saved.neighborhood}</span>
                        </label>
                      ))}
                      <label>
                        <input
                          type="radio"
                          name="saved-address"
                          checked={!profile.addresses.some((saved) => sameAddress(saved, customer))}
                          onChange={() => setCustomer((current) => ({ ...current, neighborhood: '', address: '', reference: '' }))}
                        />
                        <span><b>Otra dirección</b></span>
                      </label>
                    </div>
                  )}
                  <NeighborhoodField value={customer.neighborhood} onChange={(value) => update('neighborhood', value)} zones={zones} />
                  <label htmlFor="checkout-address">Dirección</label>
                  <input
                    id="checkout-address"
                    autoComplete="street-address"
                    maxLength={160}
                    required
                    value={customer.address}
                    onChange={(event) => update('address', event.target.value)}
                  />
                  <label htmlFor="checkout-reference">
                    Indicaciones <span>(opcional)</span>
                  </label>
                  <input
                    id="checkout-reference"
                    maxLength={180}
                    value={customer.reference}
                    onChange={(event) =>
                      update('reference', event.target.value)
                    }
                  />
                </>
              )}
            </fieldset>
            <label className="remember">
              <input
                type="checkbox"
                checked={customer.remember}
                onChange={(event) => update('remember', event.target.checked)}
              />{' '}
              Recordar mis datos en este celular o computador
            </label>
          </div>
          <aside className="checkout-summary" aria-label="Resumen de entrega">
            <h2>Resumen</h2>
            <dl aria-live="polite">
              <div>
                <dt>
                  {productCount} {productCount === 1 ? 'producto' : 'productos'}
                </dt>
                <dd>{money(subtotal)}</dd>
              </div>
              <div>
                <dt>Entrega</dt>
                <dd>
                  {delivery
                    ? fee === null
                      ? 'Por confirmar'
                      : money(fee)
                    : customer.service
                      ? 'Recogida'
                      : 'Sin elegir'}
                </dd>
              </div>
              <div className="checkout-total">
                <dt>Total</dt>
                <dd>{total === null ? 'Por confirmar' : money(total)}</dd>
              </div>
            </dl>
            {delivery && fee === null && (
              <p>
                La tienda te confirma la tarifa del domicilio antes de aceptar
                el pedido.
              </p>
            )}
            {error && (
              <p role="alert" className="line-issue">
                {error}
              </p>
            )}
            <label htmlFor="nonitas-payment">Forma de pago</label>
            <select id="nonitas-payment" value={payment} onChange={(event) => setPayment(event.target.value === 'Transferencia' ? 'Transferencia' : 'Efectivo')} disabled={saving}>
              <option>Efectivo</option>
              <option>Transferencia</option>
            </select>
            <button className="primary" type="submit" disabled={saving}>
              {saving ? 'Guardando pedido…' : supabase ? 'Guardar pedido y continuar' : 'Revisar y preparar pedido'}
            </button>
          </aside>
        </form>
      )}
    </section>
  )
}
