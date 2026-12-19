import { useState } from 'react'
import { Copy, Eye, EyeOff, Layers, List, Package, Pencil, Plus } from 'lucide-react'
import { catalogProductImage, describe, fold } from '../../lib/catalogFamilies'
import { cop } from '../../lib/format'
import { EmptyState, Pagination } from './AdminState'
import type { CatalogItem } from './CatalogAdmin'
import ActionMenu from './ui/ActionMenu'
import { Badge, FormSheet, SearchField, Segmented } from './ui/controls'
import { useSearchParam, useViewParams } from './ui/useViewParams'

type Props = {
  items: CatalogItem[]
  create: () => void
  edit: (item: CatalogItem) => void
  duplicate: (item: CatalogItem) => void
  setAvailable: (item: CatalogItem, available: boolean) => void
  configure: (item?: CatalogItem) => void
}
const size = 15
const presentation = (item: CatalogItem) => {
  const label = item.presentation_name || describe(item.name, item.category).label
  return /por confirmar/i.test(label) ? 'Sin definir' : label
}
const familyName = (item: CatalogItem) => fold(item.family_name || describe(item.name, item.category).name)

function Photo({ item }: { item: CatalogItem }) {
  const image = catalogProductImage(item.name, item.image_url)
  return image ? <img loading="lazy" decoding="async" alt="" src={image} className="panel-thumb" /> : <span className="panel-thumb"><Package size={20} aria-hidden /></span>
}

export default function ProductList({ items, create, edit, duplicate, setAvailable, configure }: Props) {
  const { get, set } = useViewParams()
  const [search, setSearch] = useSearchParam()
  const [detail, setDetail] = useState('')
  const category = get('categoria')
  const visibility = get('estado')
  const categories = [...new Set(items.map(item => item.category))].sort((a, b) => a.localeCompare(b, 'es'))
  const visible = items.filter(item => (!category || item.category === category)
    && (!visibility || item.available === (visibility === 'visible'))
    && fold(item.name + ' ' + item.category).includes(fold(search.trim())))
    .sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }))
  const page = Math.min(Math.max(1, Number(get('pagina')) || 1), Math.max(1, Math.ceil(visible.length / size)))
  const filterBy = (changes: Record<string, string | null>) => set({ ...changes, pagina: null })
  const selected = items.find(item => item.id === detail)

  return <>
    <div className="panel-toolbar">
      <SearchField label="Buscar producto" value={search} change={setSearch} />
      <select aria-label="Visibilidad" value={visibility} onChange={event => filterBy({ estado: event.target.value || null })}>
        <option value="">Visibles y ocultos</option><option value="visible">Visibles en la carta</option><option value="oculto">Ocultos</option>
      </select>
      <button type="button" className="panel-secondary not-phone" onClick={() => configure()}><Layers size={17} aria-hidden />Tamaños y precios</button>
      <button type="button" className="panel-primary" onClick={create}><Plus size={18} aria-hidden />Nuevo producto</button>
      <span className="only-phone"><ActionMenu label="Más opciones de productos" actions={[{ label: 'Sabores, tamaños y precios', icon: Layers, run: () => configure() }]} /></span>
    </div>
    <Segmented label="Categorías de productos" value={category} change={value => filterBy({ categoria: value || null })}
      options={[{ id: '', label: 'Todas', count: items.length }, ...categories.map(name => ({ id: name, label: name, count: items.filter(item => item.category === name).length }))]} />
    {visible.length > 0 ? <div className="panel-data"><table>
      <thead><tr><th>Producto</th><th>Categoría</th><th>Presentación</th><th>Precio</th><th>En la carta</th><th><span className="sr-only">Acciones</span></th></tr></thead>
      <tbody>{visible.slice((page - 1) * size, page * size).map(item => <tr key={item.id}>
        <td data-cell="title"><button type="button" className="panel-row-link" onClick={() => edit(item)}><Photo item={item} />{item.name}</button></td>
        <td data-cell="desktop">{item.category}</td>
        <td data-cell="desktop">{presentation(item)}</td>
        <td data-cell="value">{cop(item.price)}</td>
        <td data-cell="status"><Badge tone={item.available ? 'ok' : 'neutral'}>{item.available ? 'Visible' : 'Oculto'}</Badge></td>
        <td data-cell="actions"><ActionMenu label={'Acciones de ' + item.name} actions={[
          { label: 'Editar', icon: Pencil, run: () => edit(item) },
          { label: 'Ver presentaciones', icon: List, run: () => setDetail(item.id) },
          { label: 'Configurar tamaños', icon: Layers, run: () => configure(item) },
          { label: 'Duplicar', icon: Copy, run: () => duplicate(item) },
          item.available ? { label: 'Retirar de la venta', icon: EyeOff, run: () => setAvailable(item, false) } : { label: 'Mostrar en la carta', icon: Eye, run: () => setAvailable(item, true) },
        ]} /></td>
      </tr>)}</tbody>
    </table></div>
      : <EmptyState reset={items.length ? () => { setSearch(''); filterBy({ buscar: null, categoria: null, estado: null }) } : undefined}
        action={!items.length && <button type="button" className="panel-primary" onClick={create}>Agregar el primer producto</button>}>
        {items.length ? 'No hay productos que coincidan.' : 'La carta todavía no tiene productos.'}
      </EmptyState>}
    <Pagination total={visible.length} size={size} page={page} change={next => { set({ pagina: String(next) }); window.scrollTo({ top: 0 }) }} />
    {selected && <FormSheet title={selected.name} description={selected.category} close={() => setDetail('')}
      extra={<button type="button" className="panel-primary" onClick={() => { setDetail(''); configure(selected) }}><Layers size={17} aria-hidden />Configurar</button>}>
      <div className="product-photo"><Photo item={selected} /><p className="panel-note">{selected.description || 'Sin descripción.'}</p></div>
      <div><h3 className="panel-title">Presentaciones y precios</h3>
        <ul className="panel-list">{items.filter(item => familyName(item) === familyName(selected)).map(item => <li key={item.id}>
          <div>{item.name}<small>{presentation(item)}{!item.available && ' · oculto'}</small></div><strong>{cop(item.price)}</strong>
          <button type="button" className="panel-icon" aria-label={'Editar ' + item.name} onClick={() => { setDetail(''); edit(item) }}><Pencil size={17} /></button>
        </li>)}</ul></div>
    </FormSheet>}
  </>
}
