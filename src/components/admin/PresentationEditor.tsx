import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { describe, fold } from '../../lib/catalogFamilies'
import { supabase } from '../../lib/supabase'
import type { CatalogItem } from './CatalogAdmin'
import ProductCategorySelect from './ProductCategorySelect'
import { Field, FormSheet } from './ui/controls'
import { discardChanges } from './useUnsavedChanges'

type Row = { key: string; id?: string; name: string; flavor: string; size: string; price: string }
const familyOf = (item: CatalogItem) => item.family_name || describe(item.name, item.category).name
const categoryOf = (item?: CatalogItem) => !item || item.category === 'Por configurar' ? '' : item.category
const blank = (): Row => ({ key: crypto.randomUUID(), name: '', flavor: '', size: '', price: '' })
function toRow(item: CatalogItem): Row {
  const label = item.presentation_name || describe(item.name, item.category).label
  return { key: item.id, id: item.id, name: item.name, flavor: item.flavor_name || '', size: fold(label).startsWith('presentacion por confirmar') ? '' : label, price: String(item.price) }
}

/** Reúne los sabores y tamaños de un producto; cada combinación tiene su precio y su existencia. */
export default function PresentationEditor({ items, close, saved, initialItemId }: { items: CatalogItem[]; close: () => void; saved: () => Promise<void>; initialItemId?: string }) {
  const initialItem = items.find(item => item.id === initialItemId)
  const matching = (name: string) => items.filter(item => fold(familyOf(item)) === fold(name))
  const [family, setFamily] = useState(initialItem ? familyOf(initialItem) : '')
  const [loaded, setLoaded] = useState(Boolean(initialItem))
  const [category, setCategory] = useState(categoryOf(initialItem))
  const [itemType, setItemType] = useState<CatalogItem['item_type']>(initialItem?.item_type ?? 'carta')
  const [rows, setRows] = useState<Row[]>(() => initialItem ? matching(familyOf(initialItem)).map(toRow) : [])
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const names = [...new Set(items.map(familyOf))].sort((a, b) => a.localeCompare(b, 'es'))

  const loadFamily = async (value: string) => {
    const name = value.trim()
    if (!name) return setError('Escribe el nombre del producto.')
    if (dirty && !await discardChanges()) return
    const matches = matching(name)
    setDirty(false)
    setFamily(name)
    setCategory(categoryOf(matches[0]))
    setItemType(matches[0]?.item_type ?? 'carta')
    setRows(matches.length ? matches.map(toRow) : [blank()])
    setError('')
    setLoaded(true)
  }
  const change = (next: (current: Row[]) => Row[]) => { setDirty(true); setRows(next) }
  const update = (key: string, changes: Partial<Row>) => change(current => current.map(row => row.key === key ? { ...row, ...changes } : row))
  const save = async () => {
    if (!supabase || saving) return
    const payload = rows.map(row => ({ id: row.id ?? null, name: row.id ? row.name : [family, row.flavor.trim(), row.size.trim()].filter(Boolean).join(' '), price: row.price, family, flavor: row.flavor.trim(), size: row.size.trim() }))
    if (!category.trim() || !rows.length || rows.some(row => (!row.id && !row.size.trim()) || !/^\d{1,9}$/.test(row.price))) return setError('Indica una categoría, al menos una presentación y un precio en pesos para cada una.')
    if (new Set(payload.map(row => fold(row.name))).size !== payload.length) return setError('Hay presentaciones repetidas.')
    const sized = payload.filter(row => row.size)
    if (new Set(sized.map(row => `${fold(row.flavor)}|${fold(row.size)}`)).size !== sized.length) return setError('Cada combinación de sabor y tamaño debe ser diferente.')
    setSaving(true)
    setError('')
    const result = await supabase.rpc('configure_product_presentations', { p_category: category.trim(), p_item_type: itemType, p_rows: payload })
    if (result.error) {
      setError(result.error.message)
      setSaving(false)
      return
    }
    await saved()
    close()
  }
  const cancel = async () => { if (!saving && (!dirty || await discardChanges())) close() }
  const others = items.filter(item => !rows.some(row => row.id === item.id))

  return <FormSheet wide title="Sabores, tamaños y precios" description="Cada combinación tiene su propio precio y existencia." close={() => void cancel()} dirty={dirty} busy={saving} error={error}
    submit={() => loaded ? void save() : void loadFamily(family)} submitLabel={loaded ? 'Guardar precios y tamaños' : 'Continuar'}>
    <div className="panel-fields">
      <Field label="Producto existente"><select value={names.includes(family) ? family : ''} onChange={event => { if (event.target.value) void loadFamily(event.target.value) }}>
        <option value="">Selecciona un producto</option>{names.map(name => <option key={name}>{name}</option>)}
      </select></Field>
      {!loaded && <Field label="O escribe un producto nuevo"><input value={family} onChange={event => setFamily(event.target.value)} placeholder="Ej. Yogurt griego" /></Field>}
    </div>
    {loaded && <>
      <div className="panel-fields">
        <Field label="Categoría"><ProductCategorySelect value={category} onChange={value => { setDirty(true); setCategory(value) }} existing={items.map(item => item.category)} /></Field>
        <Field label="Tipo"><select value={itemType} onChange={event => { setDirty(true); setItemType(event.target.value as CatalogItem['item_type']) }}><option value="carta">Producto</option><option value="bebida">Bebida</option><option value="otro">Acompañante</option></select></Field>
      </div>
      <fieldset className="panel-fieldset"><legend className="panel-label">Presentaciones de {family}</legend>
        {rows.map(row => <div key={row.key} className="presentation-row">
          <Field label="Sabor (opcional)"><input value={row.flavor} onChange={event => update(row.key, { flavor: event.target.value })} placeholder="Ej. Fresa" /></Field>
          <Field label="Tamaño"><input value={row.size} onChange={event => update(row.key, { size: event.target.value })} placeholder="Ej. 12 oz" /></Field>
          <Field label="Precio ($)"><input type="number" inputMode="numeric" min="0" max="999999999" step="1" value={row.price} onChange={event => update(row.key, { price: event.target.value })} /></Field>
          <button type="button" className="panel-icon" aria-label={`Quitar ${row.size || 'presentación nueva'} de esta edición`} title="Quitar de esta edición" onClick={() => change(current => current.filter(value => value.key !== row.key))}><Trash2 size={18} /></button>
          {row.id && <small>{row.name} · conserva su existencia y visibilidad</small>}
        </div>)}
        <button type="button" className="panel-secondary" onClick={() => change(current => [...current, blank()])}><Plus size={18} aria-hidden />Agregar tamaño</button>
        <p className="panel-note">Las presentaciones nuevas se crean ocultas hasta que las actives.</p>
        {others.length > 0 && <Field label="Agregar un producto que ya existe"><select value="" onChange={event => {
          const item = items.find(value => value.id === event.target.value)
          if (item) change(current => [...current, toRow(item)])
        }}><option value="">Selecciona un producto</option>{others.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></Field>}
      </fieldset>
    </>}
  </FormSheet>
}
