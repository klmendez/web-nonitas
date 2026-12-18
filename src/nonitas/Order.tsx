import { useState, type Dispatch, type SetStateAction } from 'react'
import { ArrowRight, Pencil, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import {
  cartTotal,
  itemTotal,
  MAX_QUANTITY,
  reviewItem,
  type Item,
  type ItemDetails,
} from './cart'
import { money, type Product } from './menu'
import { isCustomizable, selectedOptions } from './options'
import ProductPhoto from './ProductPhoto'
import ProductOptions from './ProductOptions'
import Quantity from './Quantity'

type Props = {
  cart: Item[]
  setCart: Dispatch<SetStateAction<Item[]>>
  notes: string
  setNotes: (value: string) => void
  onAdd: (product: Product, details: ItemDetails[]) => void
  subtotal: number
  revision: string
}

export default function Order({
  cart,
  setCart,
  notes,
  setNotes,
  onAdd,
  subtotal,
  revision,
}: Props) {
  const [editing, setEditing] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [additional, setAdditional] = useState<Product | null>(null)
  const item = cart.find((line) => line.id === editing)

  function update(id: string, delta: number) {
    setCart((items) =>
      items
        .map((line) =>
          line.id === id
            ? { ...line, qty: Math.min(MAX_QUANTITY, line.qty + delta) }
            : line,
        )
        .filter((line) => line.qty > 0),
    )
  }
  if (!cart.length)
    return (
      <section className="empty wrap">
        <ShoppingBag />
        <h1>Tu pedido está vacío</h1>
        {revision && <p role="status">{revision}</p>}
        <p>Elige tu primer postre y personalízalo a tu gusto.</p>
        <a href="#carta" className="primary">
          Ver la carta <ArrowRight />
        </a>
      </section>
    )

  const total = cartTotal(cart)
  const needsReview = cart.some(reviewItem)
  return (
    <section className="wrap page order-page">
      <div className="title">
        <h1>Mi pedido</h1>
        <a href="#carta">
          Seguir comprando <Plus size={16} />
        </a>
      </div>
      <p role="status" className="order-status">
        {status || revision}
      </p>
      <div className="order">
        <ul>
          {cart.map((line, index) => {
            const { product, qty, id, choices, note } = line
            const options = selectedOptions(product.photo, choices)
            const labels = [...new Set(options.map((option) => option.label))]
            const issue = reviewItem(line)
            const individual = isCustomizable(product.photo)
            return (
              <li key={id} className="order-line">
                <ProductPhoto
                  className="photo"
                  product={product}
                  sizes="112px"
                />
                <div>
                  {individual && (
                    <span className="line-unit">Unidad {index + 1}</span>
                  )}
                  <h2>{product.name}</h2>
                  {labels.map((label) => (
                    <p key={label}>
                      <b>{label}</b> ·{' '}
                      {options
                        .filter((option) => option.label === label)
                        .map(({ option, cost }) =>
                          cost
                            ? `${option} (+${money(cost)} por unidad)`
                            : option,
                        )
                        .join(', ')}
                    </p>
                  ))}
                  {note && (
                    <p>
                      <b>Observaciones</b> · {note}
                    </p>
                  )}
                  {issue && <p className="line-issue">{issue}</p>}
                  <button
                    className="edit-line"
                    onClick={() => {
                      setStatus('')
                      setEditing(id)
                    }}
                    aria-label={`Editar ${product.name}, línea ${index + 1}`}
                  >
                    <Pencil size={15} /> Editar
                  </button>
                  <div className="buy">
                    {individual ? (
                      <div className="unit-actions">
                        <button
                          type="button"
                          onClick={() => setAdditional(product)}
                          aria-label={`Personalizar otra unidad de ${product.name}`}
                        >
                          <Plus size={16} /> Otra unidad
                        </button>
                        <button
                          type="button"
                          className="remove-unit"
                          onClick={() => update(id, -1)}
                          aria-label={`Eliminar ${product.name}, línea ${index + 1}`}
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    ) : (
                      <Quantity
                        name={product.name}
                        value={qty}
                        removable
                        onChange={(delta) => update(id, delta)}
                      />
                    )}
                    <strong>{money(itemTotal(line))}</strong>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
        <div className="summary">
          <label htmlFor="notes">
            Notas del pedido <span>(opcional)</span>
          </label>
          <textarea
            id="notes"
            value={notes}
            rows={3}
            maxLength={300}
            onChange={(event) => setNotes(event.target.value)}
          />
          <div className="total" aria-live="polite">
            Subtotal de productos <strong>{money(total)}</strong>
          </div>
          {needsReview ? (
            <p className="line-issue">
              Edita los productos marcados para continuar.
            </p>
          ) : (
            <a className="primary" href="#finalizar">
              Continuar con mis datos <ArrowRight />
            </a>
          )}
        </div>
      </div>
      {item && (
        <ProductOptions
          key={item.id}
          item={item}
          product={item.product}
          onClose={() => setEditing(null)}
          onSave={([details]) => {
            setCart((items) =>
              items.map((line) =>
                line.id === item.id ? { ...line, ...details } : line,
              ),
            )
            setStatus('Cambios guardados.')
          }}
        />
      )}
      {additional && (
        <ProductOptions
          product={additional}
          fromOrder
          subtotal={subtotal}
          onClose={() => setAdditional(null)}
          onSave={(details) => onAdd(additional, details)}
        />
      )}
    </section>
  )
}
