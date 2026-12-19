import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { ArrowLeft, Check, Store, Truck } from 'lucide-react'
import { FaWhatsapp } from 'react-icons/fa'
import { cartTotal, itemTotal, reviewItem, type Item } from './cart'
import { clearStoredContacts, isMobile, normalizeMobile, prepareReference, type Customer } from './checkoutData'
import { findCustomer, forgetCustomer, type KnownCustomer } from './customerLookup'
import { deliveryFee, findDeliveryZone } from './delivery'
import NeighborhoodField from './NeighborhoodField'
import type { Barrio } from '../data/barrios'
import { monthName } from '../lib/birthday'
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

const twoDigits = (value: number) => String(value).padStart(2, '0')
// 2024 es bisiesto: permite el 29 de febrero.
const daysIn = (month: string) => month ? new Date(2024, Number(month), 0).getDate() : 31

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
  const validPhone = isMobile(phone)
  const [lookup, setLookup] = useState<{ phone: string; customer: KnownCustomer } | null>(null)
  const known = validPhone && lookup?.phone === phone ? lookup.customer : null
  const searching = validPhone && !known
  const canOrder = cart.length > 0 && !cart.some(reviewItem)
  const subtotal = cartTotal(cart)
  const delivery = customer.service === 'domicilio'
  const addresses = known?.addresses ?? []
  const saved = customer.savedAddress === null ? addresses[0] : addresses.find(({ id }) => id === customer.savedAddress)
  const neighborhood = saved ? saved.barrio ?? '' : customer.neighborhood.trim()
  const fee = deliveryFee(customer.service, neighborhood, zones)
  const birthdayStarted = Boolean(customer.birthDay || customer.birthMonth)
  const total = fee === null ? null : subtotal + fee
  const productCount = cart.reduce((count, item) => count + item.qty, 0)

  useEffect(clearStoredContacts, [])
  useEffect(() => {
    if (!validPhone) return
    let active = true
    void findCustomer(phone).then((found) => { if (active) setLookup({ phone, customer: found }) })
    return () => { active = false }
  }, [phone, validPhone])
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
    if (!canOrder || savingRef.current || searching) return
    if (!validPhone) {
      setError('Escribe un celular colombiano de 10 dígitos, con o sin +57.')
      event.currentTarget
        .querySelector<HTMLInputElement>('#checkout-phone')
        ?.focus()
      return
    }
    if (
      (!known?.found && !customer.name.trim()) ||
      !customer.service ||
      (delivery && !saved && (!neighborhood || !customer.address.trim()))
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
      const zone = findDeliveryZone(neighborhood, zones)
      const payload = {
        cliente: {
          celular: phone,
          nombres: known?.found ? undefined : customer.name.trim(),
          fechaNacimiento: !known?.found && customer.birthDay && customer.birthMonth ? `${customer.birthMonth}-${customer.birthDay}` : undefined,
          ...(!delivery ? {} : saved ? { direccionGuardada: saved.id } : {
            direccion: customer.address.trim(),
            barrio: zone?.name ?? neighborhood,
            barrioId: zone?.id,
            referencia: customer.reference.trim(),
          }),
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
      known?.found ? `Celular: +57 ${phone}` : `${customer.name.trim()} · +57 ${phone}`,
      !delivery
        ? 'Recoger en el local'
        : saved
          ? ['Domicilio', saved.barrio].filter(Boolean).join(' · ') + `\nDirección guardada: ${saved.hint}`
          : `Domicilio · ${neighborhood}\nDirección: ${customer.address.trim()}`,
      delivery && !saved &&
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
    forgetCustomer(phone)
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
                aria-invalid={!!error && !validPhone}
                aria-describedby="checkout-phone-status"
                onChange={(event) => {
                  const { value } = event.target
                  setCustomer((current) => ({ ...current, phone: value, savedAddress: null }))
                  setError('')
                }}
              />
              <p id="checkout-phone-status" className="known-customer" role="status" data-found={known?.found || undefined}>
                {known?.found ? <><Check size={17} aria-hidden="true" /> Cliente encontrado</>
                  : searching ? 'Buscando tus datos…'
                    : known ? 'No encontramos datos con este número. Completa los tuyos.'
                      : 'Escríbelo completo para buscar tus datos.'}
              </p>
              {known && !known.found && (
                <>
                  <label htmlFor="checkout-name">Nombre y apellido</label>
                  <input
                    id="checkout-name"
                    autoComplete="name"
                    required
                    maxLength={100}
                    value={customer.name}
                    onChange={(event) => update('name', event.target.value)}
                  />
                  <div className="birthday-fields" role="group" aria-labelledby="checkout-birthday">
                    <span id="checkout-birthday">Cumpleaños <small>(opcional)</small></span>
                    <select aria-label="Día" required={birthdayStarted} value={customer.birthDay} onChange={(event) => update('birthDay', event.target.value)}>
                      <option value="">Día</option>
                      {Array.from({ length: daysIn(customer.birthMonth) }, (_, index) => <option key={index} value={twoDigits(index + 1)}>{index + 1}</option>)}
                    </select>
                    <select aria-label="Mes" required={birthdayStarted} value={customer.birthMonth} onChange={(event) => {
                      const { value } = event.target
                      setCustomer((current) => ({ ...current, birthMonth: value, birthDay: Number(current.birthDay) > daysIn(value) ? '' : current.birthDay }))
                    }}>
                      <option value="">Mes</option>
                      {Array.from({ length: 12 }, (_, index) => <option key={index} value={twoDigits(index + 1)}>{monthName(index + 1)}</option>)}
                    </select>
                  </div>
                </>
              )}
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
                  {!!addresses.length && (
                    <div className="saved-addresses" role="radiogroup" aria-label="Direcciones guardadas">
                      {addresses.map((item) => (
                        <label key={item.id}>
                          <input type="radio" name="saved-address" checked={saved === item} onChange={() => update('savedAddress', item.id)} />
                          <span>{[item.barrio, item.hint].filter(Boolean).join(', ')}</span>
                        </label>
                      ))}
                      <label>
                        <input type="radio" name="saved-address" checked={!saved} onChange={() => update('savedAddress', '')} />
                        <span>Otra dirección</span>
                      </label>
                    </div>
                  )}
                  {saved && <p className="zone-hint" data-ready={fee === null ? undefined : true} aria-live="polite">
                    {fee === null ? 'La tienda te confirma la tarifa del domicilio.' : 'Domicilio: ' + money(fee)}
                  </p>}
                  {!saved && <>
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
                  </>}
                </>
              )}
            </fieldset>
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
            <button className="primary" type="submit" disabled={saving || searching}>
              {saving ? 'Guardando pedido…' : supabase ? 'Guardar pedido y continuar' : 'Revisar y preparar pedido'}
            </button>
          </aside>
        </form>
      )}
    </section>
  )
}
