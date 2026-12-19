import { useCallback, useEffect, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { catalogProductImage } from '../../lib/catalogFamilies'
import { uploadCatalogImage, validateCatalogImage } from '../../lib/catalogImage'
import { supabase } from '../../lib/supabase'
import { ErrorState, Skeleton } from './AdminState'
import PresentationEditor from './PresentationEditor'
import ProductCategorySelect from './ProductCategorySelect'
import ProductList from './ProductList'
import { Field, FormSheet } from './ui/controls'
import { ask, notify } from './ui/feedback'
import { discardChanges } from './useUnsavedChanges'
import { useInitialLoad } from './ui/useInitialLoad'

export type CatalogItem = {
  id: string; name: string; description: string; category: string
  item_type: 'carta' | 'bebida' | 'otro'; price: number
  image_url: string | null; available: boolean
  family_name?: string | null; presentation_name?: string | null; flavor_name?: string | null
}

/** Productos de la carta; los acompañantes se gestionan desde Inventario. */
export default function CatalogAdmin() {
  const [items, setItems] = useState<CatalogItem[] | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState<{ item?: CatalogItem; copy?: boolean } | null>(null)
  const [presentations, setPresentations] = useState<{ itemId?: string } | null>(null)
  const load = useCallback(async () => {
    const result = await supabase!.from('catalog_items').select('*').is('deleted_at', null).order('category').order('name')
    if (result.error) setError(result.error.message)
    else {
      setItems((result.data as CatalogItem[]).filter(item => item.item_type !== 'otro'))
      setError('')
    }
  }, [])
  useInitialLoad(load)

  const setAvailable = async (item: CatalogItem, available: boolean) => {
    if (!available && !await ask({ title: `¿Retirar ${item.name} de la venta?`, text: 'Dejará de verse en la carta. Se conservan su historial y su existencia, y puedes activarlo de nuevo.', action: 'Retirar' })) return
    const result = await supabase!.from('catalog_items').update({ available }).eq('id', item.id)
    if (result.error) return notify(result.error.message, 'error')
    notify(available ? 'Producto visible en la carta.' : 'Producto retirado de la venta.')
    await load()
  }

  if (!items) return error ? <ErrorState retry={() => void load()}>{error}</ErrorState> : <Skeleton label="Cargando productos" />
  return <div className="panel-stack">
    {error && <p role="alert" className="panel-alert" data-kind="error"><span>{error}</span><button type="button" className="panel-text" onClick={() => void load()}>Reintentar</button></p>}
    <ProductList items={items} create={() => setForm({})} edit={item => setForm({ item })} duplicate={item => setForm({ item, copy: true })}
      setAvailable={(item, available) => void setAvailable(item, available)} configure={item => setPresentations({ itemId: item?.id })} />
    {form && <ProductForm {...form} categories={items.map(item => item.category)} close={() => setForm(null)} saved={async () => {
      setForm(null)
      notify('Producto guardado.')
      await load()
    }} />}
    {presentations && <PresentationEditor items={items} initialItemId={presentations.itemId} close={() => setPresentations(null)} saved={async () => {
      notify('Presentaciones y precios guardados.')
      await load()
    }} />}
  </div>
}

function ProductForm({ item, copy = false, categories, close, saved }: { item?: CatalogItem; copy?: boolean; categories: string[]; close: () => void; saved: () => Promise<void> }) {
  const editing = item && !copy ? item.id : null
  const [initial] = useState(() => ({
    name: item ? item.name + (copy ? ' (copia)' : '') : '', description: item?.description ?? '', category: item?.category ?? '',
    type: item?.item_type ?? 'carta' as CatalogItem['item_type'], price: item ? String(item.price) : '', image: item?.image_url ?? '',
    available: item ? item.available && !copy : true, unit: 'unidad', stock: '0', minimum: '0',
  }))
  const [form, setForm] = useState(initial)
  const [upload, setUpload] = useState<{ file: File; url: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dirty = Boolean(upload) || copy || JSON.stringify(form) !== JSON.stringify(initial)
  const update = (changes: Partial<typeof form>) => setForm(current => ({ ...current, ...changes }))
  useEffect(() => () => { if (upload) URL.revokeObjectURL(upload.url) }, [upload])
  const photo = upload ? upload.url : catalogProductImage(form.name, form.image)

  const cancel = async () => { if (!busy && (!dirty || await discardChanges())) close() }
  const choose = (input: HTMLInputElement) => {
    const next = input.files?.[0]
    if (!next) return
    try {
      validateCatalogImage(next)
      setUpload({ file: next, url: URL.createObjectURL(next) })
      setError('')
    } catch (cause) {
      input.value = ''
      setError(cause instanceof Error ? cause.message : 'Imagen no válida.')
    }
  }
  const save = async () => {
    if (!form.name.trim() || !form.category.trim() || !form.unit.trim()) return setError('Completa nombre, categoría y unidad.')
    setBusy(true)
    setError('')
    try {
      const imageUrl = upload ? await uploadCatalogImage(upload.file) : form.image.trim() || null
      const values = { name: form.name.trim(), description: form.description.trim(), category: form.category.trim(), item_type: form.type, price: Number(form.price), image_url: imageUrl, available: form.available }
      const result = editing
        ? await supabase!.from('catalog_items').update({ ...values, business: 'la_tuba', updated_at: new Date().toISOString() }).eq('id', editing)
        : await supabase!.rpc('create_avena_product', {
          p_name: values.name, p_description: values.description, p_category: values.category, p_item_type: values.item_type, p_price: values.price,
          p_image_url: values.image_url, p_available: values.available, p_unit: form.unit.trim(), p_initial: Number(form.stock), p_minimum: Number(form.minimum),
        })
      if (result.error) throw result.error
      await saved()
    } catch (cause) {
      setError((cause as { message?: string } | null)?.message || 'No se pudo guardar el producto.')
      setBusy(false)
    }
  }
  return <FormSheet title={editing ? 'Editar producto' : copy ? 'Duplicar producto' : 'Nuevo producto'} close={() => void cancel()} dirty={dirty} busy={busy} error={error} submit={() => void save()} submitLabel={editing ? 'Guardar cambios' : 'Agregar producto'}>
    <div className="product-photo">
      {photo ? <img src={photo} alt="Vista previa del producto" /> : <span className="panel-thumb"><ImagePlus size={26} aria-hidden /></span>}
      <Field label="Foto del producto" hint="JPG, PNG o WebP, hasta 20 MB."><input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => choose(event.target)} /></Field>
      {(upload || form.image) && <button type="button" className="panel-text" onClick={() => { setUpload(null); update({ image: '' }) }}>Quitar foto</button>}
    </div>
    <div className="panel-fields">
      <Field label="Nombre con presentación" wide><input required autoComplete="off" placeholder="Ej. Choco bowl mediano" value={form.name} onChange={event => update({ name: event.target.value })} /></Field>
      <Field label="Precio ($)" hint={Number(form.price) > 0 ? undefined : 'Debe ser mayor que cero para venderse.'}><input required min="0" type="number" inputMode="numeric" value={form.price} onChange={event => update({ price: event.target.value })} /></Field>
      <Field label="Categoría"><ProductCategorySelect value={form.category} onChange={category => update({ category })} existing={categories} /></Field>
      <Field label="Tipo"><select value={form.type} onChange={event => update({ type: event.target.value as CatalogItem['item_type'] })}><option value="carta">Producto</option><option value="bebida">Bebida</option><option value="otro">Acompañante</option></select></Field>
      <Field label="Descripción" wide><textarea rows={2} value={form.description} onChange={event => update({ description: event.target.value })} /></Field>
    </div>
    <label className="panel-check"><input type="checkbox" checked={form.available} onChange={event => update({ available: event.target.checked })} />Visible en la carta</label>
    {!editing && <fieldset className="panel-fieldset"><legend className="panel-label">Inventario</legend><div className="panel-fields">
      <Field label="Existencia inicial"><input required type="number" inputMode="decimal" min="0" step="0.001" value={form.stock} onChange={event => update({ stock: event.target.value })} /></Field>
      <Field label="Existencia mínima"><input required type="number" inputMode="decimal" min="0" step="0.001" value={form.minimum} onChange={event => update({ minimum: event.target.value })} /></Field>
      <Field label="Unidad"><input required maxLength={30} value={form.unit} onChange={event => update({ unit: event.target.value })} placeholder="Vaso, litro, unidad…" /></Field>
    </div></fieldset>}
  </FormSheet>
}
