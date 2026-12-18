import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, ShoppingBag } from 'lucide-react'
import { MAX_QUANTITY, type Item, type ItemDetails } from './cart'
import { money, type Product } from './menu'
import {
  cleanChoices,
  extraPrice,
  groupsFor,
  isCustomizable,
  unitPrice,
  validChoices,
  type Group,
} from './options'
import ProductPhoto from './ProductPhoto'
import Quantity from './Quantity'

type Props = {
  product: Product
  item?: Item
  subtotal?: number
  onClose: () => void
  onSave: (units: ItemDetails[]) => void
  fromOrder?: boolean
}
const ingredientImages: Record<string, number> = {
  'Frutos rojos': 0,
  Mora: 0,
  'Mermelada de mora': 0,
  Lechera: 1,
  Chocolate: 2,
  'Chocolate negro': 2,
  Arequipe: 3,
  'Chispas de colores': 4,
  'Chispitas de colores': 4,
  'Chips blancos': 5,
  'Chips de chocolate blanco': 5,
  'Chocolate blanco': 5,
  'Chips rosados': 6,
  'Chips negros': 7,
  'Chips de chocolate negro': 7,
  Chocorramo: 8,
  Chocmelos: 9,
  'Mini chips': 10,
  Liquipops: 11,
  Masmelos: 12,
  Gusanitos: 13,
  'Man\u00ed': 14,
  Fresa: 15,
  Moritas: 16,
  Queso: 17,
  MyM: 18,
  Oreo: 19,
  Chokis: 20,
  Piazza: 21,
  'Maracuy\u00e1': 22,
  'Mermelada de maracuy\u00e1': 22,
  Quipitos: 23,
  'Perlas explosivas': 24,
}

export default function ProductOptions({
  product,
  item,
  subtotal,
  onClose,
  onSave,
  fromOrder,
}: Props) {
  const { name, photo } = product
  const dialog = useRef<HTMLDialogElement>(null)
  const confirmation = useRef<HTMLHeadingElement>(null)
  const customizable = isCustomizable(photo)
  const [units, setUnits] = useState<ItemDetails[]>(() => [
    {
      choices: cleanChoices(photo, item?.choices),
      qty: customizable ? 1 : (item?.qty ?? 1),
      note: item?.note ?? '',
    },
  ])
  const [activeUnit, setActiveUnit] = useState(0)
  const [added, setAdded] = useState(false)
  const unitHeader = useRef<HTMLHeadingElement>(null)
  const { choices, note } = units[activeUnit]
  const qty = customizable ? units.length : units[0].qty
  const groups = groupsFor(photo, choices)
  const complete = validChoices(groups, choices)
  const incompleteIndex = units.findIndex(
    (unit) => !validChoices(groupsFor(photo, unit.choices), unit.choices),
  )
  const total = units.reduce(
    (sum, unit) => sum + unitPrice(product, unit.choices) * unit.qty,
    0,
  )

  function updateUnit(change: (unit: ItemDetails) => ItemDetails) {
    setUnits((current) =>
      current.map((unit, index) =>
        index === activeUnit ? change(unit) : unit,
      ),
    )
  }

  function resizeUnits(delta: number) {
    const next = Math.max(1, Math.min(MAX_QUANTITY, qty + delta))
    if (!customizable) {
      updateUnit((unit) => ({ ...unit, qty: next }))
      return
    }
    if (next === qty) return
    if (next < qty) {
      setActiveUnit((index) => Math.min(index, next - 1))
      setUnits((current) => current.slice(0, next))
    } else {
      setUnits((current) => [...current, { choices: {}, qty: 1, note: '' }])
    }
  }

  function selectUnit(index: number) {
    setActiveUnit(index)
    unitHeader.current?.scrollIntoView({ block: 'start' })
    unitHeader.current?.focus({ preventScroll: true })
  }

  useLayoutEffect(() => {
    const element = dialog.current!
    const old = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    element.showModal()
    return () => {
      element.close()
      document.documentElement.style.overflow = old
    }
  }, [])
  useLayoutEffect(() => {
    if (added) confirmation.current?.focus({ preventScroll: true })
  }, [added])

  function toggle(group: Group, option: string) {
    updateUnit((unit) => {
      const current = unit.choices
      const existing = current[group.id] ?? []
      const next =
        group.count === 1
          ? [option]
          : existing.includes(option)
            ? existing.filter((value) => value !== option)
            : [...existing, option].slice(0, group.count)
      if (group.id !== 'acompanamiento')
        return { ...unit, choices: { ...current, [group.id]: next } }
      return {
        ...unit,
        choices: cleanChoices(photo, {
          ...current,
          acompanamiento: next,
          frutas: [],
          topping: [],
        }),
      }
    })
  }

  return (
    <dialog
      ref={dialog}
      className="detail"
      aria-labelledby="options-title"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      {added ? (
        <div className="added-panel">
          <div className="added-check">
            <Check size={30} aria-hidden="true" />
          </div>
          <h2 id="options-title" tabIndex={-1} ref={confirmation}>
            Agregado al pedido
          </h2>
          <p>
            {qty} × {name}
          </p>
          {subtotal !== undefined && (
            <p>
              Subtotal del pedido <strong>{money(subtotal)}</strong>
            </p>
          )}
          <div className="added-actions">
            <button className="secondary" onClick={onClose}>
              Seguir explorando
            </button>
            <a className="primary" href="#pedido" onClick={onClose}>
              <ShoppingBag /> Ver mi pedido
            </a>
          </div>
        </div>
      ) : (
        <form
          className="detail-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (!complete) return
            if (incompleteIndex !== -1) {
              selectUnit(incompleteIndex)
              return
            }
            onSave(units.map((unit) => ({ ...unit, note: unit.note.trim() })))
            if (item) onClose()
            else setAdded(true)
          }}
        >
          <div className="detail-toolbar">
            <button className="detail-back" type="button" onClick={onClose}>
              <ArrowLeft size={18} />{' '}
              {item || fromOrder ? 'Volver al pedido' : 'Volver a la carta'}
            </button>
          </div>
          <div className="detail-scroll">
            <header className="detail-hero">
              <div className="detail-visual">
                <ProductPhoto
                  product={product}
                  sizes="(min-width: 700px) 310px, 76vw"
                  eager
                  alt={name}
                />
              </div>
              <div className="detail-copy">
                <h2 id="options-title">{name}</h2>
                <p>{product.description}</p>
                <p className="base-price">
                  <strong>{money(product.price)}</strong>{' '}
                  <span>Precio base</span>
                </p>
              </div>
            </header>
            <div className="options detail-options">
              {customizable && !item && (
                <>
                  <div className="detail-quantity batch-quantity">
                    <span>Unidades a personalizar</span>
                    <Quantity name={name} value={qty} onChange={resizeUnits} />
                  </div>
                  {qty > 1 && (
                    <div className="unit-navigation">
                      <button
                        type="button"
                        disabled={activeUnit === 0}
                        onClick={() => selectUnit(activeUnit - 1)}
                        aria-label="Unidad anterior"
                      >
                        <ArrowLeft size={18} />
                      </button>
                      <h3 ref={unitHeader} tabIndex={-1}>
                        Unidad {activeUnit + 1} de {qty}
                      </h3>
                      <button
                        type="button"
                        disabled={activeUnit === qty - 1}
                        onClick={() => selectUnit(activeUnit + 1)}
                        aria-label="Unidad siguiente"
                      >
                        <ArrowRight size={18} />
                      </button>
                    </div>
                  )}
                </>
              )}
              {groups.map((group) => {
                const values = choices[group.id] ?? []
                const full = values.length === group.count
                const min = group.min ?? group.count
                const visual = group.options.every(
                  (option) => ingredientImages[option] !== undefined,
                )
                return (
                  <fieldset key={group.id}>
                    <legend>
                      {group.label}{' '}
                      <span aria-live="polite">
                        {values.length}/{group.count}
                      </span>
                    </legend>
                    <p className="option-rule">
                      {min === group.count
                        ? `Elige ${group.count} · Obligatorio`
                        : `Hasta ${group.count} · Opcional`}
                      {!group.extraPrices && ' · Incluido'}
                    </p>
                    <div className={visual ? 'ingredients' : 'alternatives'}>
                      {group.options.map((option) => {
                        const checked = values.includes(option)
                        const index = ingredientImages[option]
                        const cost = extraPrice(group, option)
                        return (
                          <label
                            key={option}
                            className={checked ? 'selected' : ''}
                          >
                            <input
                              type={group.count === 1 ? 'radio' : 'checkbox'}
                              name={group.id}
                              checked={checked}
                              disabled={!checked && group.count > 1 && full}
                              onChange={() => toggle(group, option)}
                            />
                            {visual && (
                              <span
                                className="ingredient"
                                aria-hidden="true"
                                style={{
                                  backgroundPosition: `${(index % 5) * 25}% ${Math.floor(index / 5) * 25}%`,
                                }}
                              >
                                {checked && <Check size={20} />}
                              </span>
                            )}
                            <span>
                              {option}
                              {group.extraPrices && (
                                <small>
                                  {cost ? `+${money(cost)}` : 'Incluido'}
                                </small>
                              )}
                            </span>
                          </label>
                        )
                      })}
                    </div>
                  </fieldset>
                )
              })}
              {!customizable && (
                <div className="detail-quantity">
                  <span>Cantidad</span>
                  <Quantity name={name} value={qty} onChange={resizeUnits} />
                </div>
              )}
              <label className="note-label" htmlFor="product-note">
                Observaciones <span>(opcional)</span>
              </label>
              <textarea
                id="product-note"
                rows={2}
                maxLength={300}
                value={note}
                onChange={(event) =>
                  updateUnit((unit) => ({ ...unit, note: event.target.value }))
                }
              />
            </div>
          </div>
          <div className="detail-bottom">
            <div className="detail-total" aria-live="polite">
              <span>
                Total · {qty} {qty === 1 ? 'unidad' : 'unidades'}
              </span>
              <strong>{money(total)}</strong>
            </div>
            <button className="primary" type="submit" disabled={!complete}>
              {item
                ? 'Guardar cambios'
                : complete && incompleteIndex !== -1
                  ? `Personalizar unidad ${incompleteIndex + 1}`
                  : 'Agregar al pedido'}
            </button>
            {!complete && <p>Completa las opciones obligatorias.</p>}
          </div>
        </form>
      )}
    </dialog>
  )
}
