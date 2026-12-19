import { useState, type ReactNode } from 'react'
import { supabase } from '../../lib/supabase'
import type { CatalogItem } from './CatalogAdmin'
import { normalize, units, type InventoryItem } from './inventory'
import ProductCategorySelect from './ProductCategorySelect'
import { Field, FormSheet, SearchField, Segmented } from './ui/controls'
import { discardChanges } from './useUnsavedChanges'

const stockLabel = (item: InventoryItem) => item.stock_tracked ? `${units.format(Number(item.quantity))} ${item.unit}` : 'Sin conteo'

export function MovementForm({ staff, items, initial, thumb, close, saved }: {
  staff: boolean; items: InventoryItem[]; initial?: InventoryItem; thumb: (item: InventoryItem) => ReactNode; close: () => void; saved: (text: string) => Promise<void>
}) {
  const [selected, setSelected] = useState(initial)
  const [search, setSearch] = useState('')
  const [direction, setDirection] = useState<'entrada' | 'salida'>('entrada')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dirty = Boolean(amount || reason)
  const quantity = Number(amount)
  const incoming = direction === 'entrada'
  const cancel = async () => { if (!busy && (!dirty || await discardChanges())) close() }
  const save = async () => {
    if (!selected || !Number.isFinite(quantity) || quantity <= 0 || !reason.trim()) return setError('Elige un producto e indica cantidad y motivo.')
    setBusy(true)
    setError('')
    const { error: failed } = await supabase!.rpc('adjust_inventory', { p_item_id: selected.id, p_change: incoming ? quantity : -quantity, p_reason: reason.trim() })
    if (failed) {
      setError(failed.message)
      setBusy(false)
    } else await saved(`${incoming ? 'Entrada' : 'Salida'} de ${selected.name} registrada.`)
  }
  const matches = items.filter(item => normalize(item.name + ' ' + item.unit).includes(normalize(search)))
  const current = Number(selected?.quantity ?? 0)
  return <FormSheet title={staff ? 'Registrar entrada' : 'Registrar movimiento'} description={selected ? undefined : 'Elige el producto.'} close={() => void cancel()} dirty={dirty} busy={busy} error={error}
    submit={selected ? () => void save() : undefined} submitLabel={incoming ? 'Registrar entrada' : 'Registrar salida'}>
    {!selected ? <>
      <SearchField label="Buscar producto" value={search} change={setSearch} />
      <ul className="inv-picker">{matches.map(item => <li key={item.id}><button type="button" onClick={() => setSelected(item)}>{thumb(item)}<span><strong>{item.name}</strong><small>{stockLabel(item)}</small></span></button></li>)}</ul>
      {!matches.length && <p role="status" className="panel-note">No encontramos productos con esa búsqueda.</p>}
    </> : <>
      <div className="inv-selected">{thumb(selected)}<div className="panel-grow"><strong>{selected.name}</strong><small>Disponible: {stockLabel(selected)}</small></div>
        <button type="button" className="panel-text" onClick={() => setSelected(undefined)}>Cambiar</button></div>
      {!staff && <Segmented variant="switch" label="Tipo de movimiento" value={direction} change={setDirection} options={[{ id: 'entrada', label: 'Entrada' }, { id: 'salida', label: 'Salida' }]} />}
      <Field label="Cantidad" hint={quantity > 0 && selected.stock_tracked ? `Quedarán ${units.format(current + (incoming ? quantity : -quantity))} ${selected.unit}.` : undefined}
        error={!incoming && selected.stock_tracked && quantity > current && `Solo hay ${units.format(current)} disponibles.`}>
        <input required inputMode="numeric" pattern="[0-9]+" autoComplete="off" value={amount} onChange={event => setAmount(event.target.value.replace(/\D/g, ''))} />
      </Field>
      <Field label="Motivo"><input required maxLength={200} autoComplete="off" value={reason} onChange={event => setReason(event.target.value)} placeholder="Compra, merma, ajuste…" /></Field>
      <div className="panel-chips" role="group" aria-label="Motivos frecuentes">{(incoming ? ['Compra', 'Producción', 'Ajuste de conteo'] : ['Merma', 'Consumo interno', 'Ajuste de conteo']).map(text =>
        <button key={text} type="button" aria-pressed={reason === text} onClick={() => setReason(text)}>{text}</button>)}</div>
    </>}
  </FormSheet>
}

export function InventoryProductForm({ staff, item, product, categories, close, saved }: {
  staff: boolean; item?: InventoryItem; product?: CatalogItem; categories: string[]; close: () => void; saved: (text: string) => Promise<void>
}) {
  const [initial] = useState(() => ({
    name: item?.name ?? '', unit: item?.unit ?? 'unidad', quantity: String(item?.quantity ?? 0), minimum: String(item?.minimum_quantity ?? 0),
    price: String(product?.price ?? 0), category: product?.category ?? '', type: product?.item_type ?? '' as CatalogItem['item_type'] | '', visible: product?.available ?? false,
  }))
  const [form, setForm] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const update = (changes: Partial<typeof form>) => setForm(current => ({ ...current, ...changes }))
  const dirty = JSON.stringify(form) !== JSON.stringify(initial)
  const cancel = async () => { if (!busy && (!dirty || await discardChanges())) close() }
  const save = async () => {
    const minimum = Number(form.minimum)
    if (!Number.isFinite(minimum) || minimum < 0 || !form.name.trim() || !form.unit.trim()) return setError('Revisa el nombre, la unidad y el mínimo.')
    setBusy(true)
    setError('')
    const shared = { p_name: form.name.trim(), p_unit: form.unit.trim(), p_minimum: minimum, p_item_type: form.type, p_category: form.category.trim() }
    const { error: failed } = item
      ? await supabase!.rpc('save_inventory_product', { ...shared, p_id: item.id, p_quantity: Number(form.quantity), p_expected: Number(item.quantity), p_price: Number(form.price), p_visible: form.visible })
      : await supabase!.rpc('create_configured_inventory', { ...shared, p_initial: Number(form.quantity), p_price: staff ? 0 : Number(form.price), p_visible: staff ? false : form.visible })
    if (failed) {
      setError(failed.message)
      setBusy(false)
    } else await saved(item ? 'Datos del producto actualizados.' : 'Producto agregado al inventario.')
  }
  return <FormSheet title={item ? 'Editar producto' : 'Nuevo producto'} description={item ? 'Los cambios de existencia quedan en Movimientos.' : 'También se creará en el catálogo.'}
    close={() => void cancel()} dirty={dirty} busy={busy} error={error} submit={() => void save()} submitLabel={item ? 'Guardar cambios' : 'Agregar producto'}>
    <div className="panel-fields">
      <Field label="Nombre" wide><input required maxLength={120} autoComplete="off" value={form.name} onChange={event => update({ name: event.target.value })} placeholder="Ej. Donitas sencillas" /></Field>
      <Field label="Tipo de producto"><select required value={form.type} onChange={event => update({ type: event.target.value as CatalogItem['item_type'] })}><option value="">Selecciona un tipo</option><option value="carta">Producto</option><option value="bebida">Bebida</option><option value="otro">Acompañante</option></select></Field>
      <Field label="Categoría"><ProductCategorySelect value={form.category} onChange={category => update({ category })} existing={categories} /></Field>
    </div>
    <fieldset className="panel-fieldset"><legend className="panel-label">Existencias</legend><div className="panel-fields">
      <Field label={item ? 'Existencia actual' : 'Existencia inicial'}><input required type="number" inputMode="decimal" min="0" step="0.001" value={form.quantity} onChange={event => update({ quantity: event.target.value })} /></Field>
      <Field label="Existencia mínima" hint="Avisa al llegar a esta cantidad."><input required type="number" inputMode="decimal" min="0" step="0.001" value={form.minimum} onChange={event => update({ minimum: event.target.value })} /></Field>
      <Field label="Unidad"><input required maxLength={30} value={form.unit} onChange={event => update({ unit: event.target.value })} placeholder="unidad, litro…" /></Field>
    </div></fieldset>
    {!staff && <fieldset className="panel-fieldset"><legend className="panel-label">Venta</legend><div className="panel-fields">
      <Field label="Precio ($)"><input type="number" inputMode="numeric" min="0" step="1" required value={form.price} onChange={event => update({ price: event.target.value })} /></Field>
    </div><label className="panel-check"><input type="checkbox" checked={form.visible} onChange={event => update({ visible: event.target.checked })} />Visible en la carta</label></fieldset>}
  </FormSheet>
}
