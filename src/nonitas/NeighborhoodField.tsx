import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { Barrio } from '../data/barrios'
import { findDeliveryZone, searchDeliveryZones } from './delivery'
import { money } from './menu'

type Props = { value: string; onChange: (value: string) => void; zones: readonly Barrio[] }

/** Barrio con búsqueda mientras se escribe; «Es otro barrio» queda siempre a la vista. */
export default function NeighborhoodField({ value, onChange, zones }: Props) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const matches = useMemo(() => searchDeliveryZones(value, zones), [value, zones])
  const zone = findDeliveryZone(value, zones)
  const text = value.trim()
  const other = matches.length

  // En pantallas pequeñas sube el campo para que el teclado no tape las opciones.
  useEffect(() => {
    if (open && matchMedia('(max-width: 47.49rem), (max-height: 32rem)').matches) input.current?.scrollIntoView({ block: 'start' })
  }, [open])

  function choose(index: number) {
    if (index < other) onChange(matches[index].name)
    setOpen(false)
    setActive(-1)
    input.current?.focus()
  }
  function move(index: number) {
    setOpen(true)
    setActive(index)
    document.getElementById(id + index)?.scrollIntoView({ block: 'nearest' })
  }
  function keys(event: KeyboardEvent) {
    if (event.key === 'ArrowDown') move(active >= other ? 0 : active + 1)
    else if (event.key === 'ArrowUp') move(active <= 0 ? other : active - 1)
    else if (event.key === 'Enter' && open && active >= 0) choose(active)
    else if (event.key === 'Escape' && open) setOpen(false)
    else return
    event.preventDefault()
  }

  const hint = !text ? 'Escribe y elige tu barrio para calcular el domicilio.'
    : zone ? zone.price === null ? 'La tienda te confirma la tarifa para ' + zone.name + '.' : 'Domicilio a ' + zone.name + ': ' + money(zone.price)
      : matches.length ? 'Elige tu barrio en la lista para calcular el domicilio.'
        : 'No está en la lista: la tienda te confirma la tarifa.'

  return <div className="zone-field">
    <label htmlFor="checkout-neighborhood">Barrio</label>
    <input
      id="checkout-neighborhood"
      ref={input}
      role="combobox"
      required
      maxLength={100}
      autoComplete="off"
      placeholder="Escribe tu barrio"
      aria-expanded={open}
      aria-controls={id}
      aria-autocomplete="list"
      aria-activedescendant={open && active >= 0 ? id + active : undefined}
      aria-describedby={id + 'nota'}
      value={value}
      onFocus={() => setOpen(!zone)}
      onClick={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={keys}
      onChange={(event) => {
        onChange(event.target.value)
        setOpen(true)
        setActive(event.target.value.trim() ? 0 : -1)
      }}
    />
    {/* Conserva el foco en el campo al tocar una opción. */}
    <ul id={id} role="listbox" aria-label="Barrios" hidden={!open} onMouseDown={(event) => event.preventDefault()}>
      {matches.map((item, index) => (
        <li key={item.id} id={id + index} role="option" aria-selected={active === index} onClick={() => choose(index)}>
          {item.name}<span>{item.price === null ? 'Por confirmar' : money(item.price)}</span>
        </li>
      ))}
      <li className="zone-other" id={id + other} role="option" aria-selected={active === other} onClick={() => choose(other)}>
        {text && !zone ? 'Es otro barrio: «' + text + '»' : 'Es otro barrio'}<span>Por confirmar</span>
      </li>
    </ul>
    <p id={id + 'nota'} className="zone-hint" data-ready={zone && zone.price !== null ? true : undefined} aria-live="polite">{hint}</p>
  </div>
}
