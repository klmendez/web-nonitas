import { useCallback, useState } from 'react'
import { Boxes, Layers, PackagePlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { catalogProductImage } from '../../lib/catalogFamilies'
import { supabase } from '../../lib/supabase'
import { EmptyState, ErrorState, Pagination, Skeleton } from './AdminState'
import type { CatalogItem } from './CatalogAdmin'
import { InventoryProductForm, MovementForm } from './InventoryForms'
import { dateKey, normalize, startOfWeek, statusOf, units, type InventoryItem } from './inventory'
import PresentationEditor from './PresentationEditor'
import ActionMenu from './ui/ActionMenu'
import { Badge, SearchField, Segmented } from './ui/controls'
import { ask, notify } from './ui/feedback'
import { useSearchParam, useViewParams } from './ui/useViewParams'
import { useInitialLoad } from './ui/useInitialLoad'

type Movement = { actor_email?: string; id: string; inventory_item_id: string; quantity_change: number; reason: string; created_at: string }
type Requirement = { inventory_item_id: string; catalog_item_id: string; quantity_required: number }
type Data = { items: InventoryItem[]; names: Record<string, string>; movements: Movement[]; catalog: CatalogItem[]; requirements: Requirement[] }

const size = 15
const states = { Todos: 'Todos los estados', 'Por reponer': 'Por reponer', Disponible: 'Disponible', 'Stock bajo': 'Stock bajo', Agotado: 'Agotado', 'Sin conteo': 'Sin conteo' }
const periods = { dia: 'Hoy', semana: 'Esta semana', mes: 'Este mes', ano: 'Este año', todos: 'Todo el historial' }
const tones = { Disponible: 'ok', 'Stock bajo': 'warn', Agotado: 'bad', 'Sin conteo': 'neutral' } as const

async function loadMovements() {
  const rows: Movement[] = []
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase!.from('inventory_movements')
      .select('id,inventory_item_id,quantity_change,reason,created_at,actor_email')
      .order('created_at', { ascending: false }).range(offset, offset + 499)
    if (error) throw error
    rows.push(...data as Movement[])
    if (data.length < 500) return rows
  }
}

async function loadInventory(staff: boolean): Promise<Data> {
  if (!supabase) throw new Error('No hay conexión con la base de datos.')
  const [stock, movements, products, linked] = await Promise.all([
    supabase.from('inventory_items').select('id,name,unit,quantity,stock_tracked,minimum_quantity,deleted_at').order('name'),
    loadMovements(),
    staff ? null : supabase.from('catalog_items').select('id,name,description,item_type,category,image_url,price,available,family_name,presentation_name,flavor_name').is('deleted_at', null).order('name'),
    staff ? null : supabase.from('catalog_inventory_requirements').select('inventory_item_id,catalog_item_id,quantity_required'),
  ])
  const failed = stock.error || products?.error || linked?.error
  if (failed) throw failed
  const items = (stock.data ?? []) as InventoryItem[]
  return {
    items: items.filter(item => !item.deleted_at),
    names: Object.fromEntries(items.map(item => [item.id, item.name])),
    movements,
    catalog: (products?.data ?? []) as CatalogItem[],
    requirements: (linked?.data ?? []) as Requirement[],
  }
}

export default function InventoryAdmin({ staff = false }: { staff?: boolean }) {
  const { get, set } = useViewParams()
  const [search, setSearch] = useSearchParam()
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState<InventoryItem | 'nuevo' | null>(null)
  const [moving, setMoving] = useState<InventoryItem | 'elegir' | null>(null)
  const [presentations, setPresentations] = useState<{ itemId?: string } | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await loadInventory(staff))
      setError('')
    } catch (cause) { setError((cause as { message?: string } | null)?.message || 'No se pudo cargar el inventario.') }
  }, [staff])
  useInitialLoad(load)

  if (!data) return error ? <ErrorState retry={() => void load()}>{error}</ErrorState> : <Skeleton label="Cargando inventario" />
  const { items, catalog, requirements } = data
  const productOf = (item: InventoryItem) => {
    const link = requirements.find(requirement => requirement.inventory_item_id === item.id)
    return catalog.find(product => product.id === link?.catalog_item_id)
  }
  const tab = get('ver') === 'movimientos' ? 'movimientos' : 'existencias'
  const category = get('categoria')
  const status = get('estado') in states ? get('estado') : 'Todos'
  const categories = [...new Set(items.map(item => productOf(item)?.category).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b, 'es'))
  const unset = catalog.some(product => product.category.toLowerCase() === 'por configurar')
  const visible = items.filter(item => normalize(item.name).includes(normalize(search))
    && (!category || productOf(item)?.category === category)
    && (status === 'Todos' || (status === 'Por reponer' ? Number(item.quantity) <= Number(item.minimum_quantity) : statusOf(item) === status)))
  const page = Math.min(Math.max(1, Number(get('pagina')) || 1), Math.max(1, Math.ceil(visible.length / size)))
  const filterBy = (changes: Record<string, string | null>) => set({ ...changes, pagina: null })

  const edit = (item: InventoryItem) => productOf(item) ? setForm(item) : notify('Falta vincular este producto al catálogo.', 'error')
  const remove = async (item: InventoryItem) => {
    if (!await ask({ title: `¿Eliminar ${item.name}?`, text: 'Saldrá del inventario y de las opciones de venta. Se conservará su historial.', action: 'Eliminar', danger: true })) return
    const { error: failed } = await supabase!.rpc('archive_inventory_product', { p_id: item.id })
    notify(failed ? failed.message : 'Producto eliminado del inventario y de las opciones de venta.', failed ? 'error' : 'ok')
    if (!failed) await load()
  }
  const thumb = (item: InventoryItem) => {
    const product = productOf(item)
    const image = catalogProductImage(product?.name ?? item.name, product?.image_url)
    return image ? <img src={image} alt="" className="panel-thumb" loading="lazy" decoding="async" /> : <span className="panel-thumb"><Boxes size={20} aria-hidden /></span>
  }
  const saved = async (text: string) => {
    setForm(null)
    setMoving(null)
    notify(text)
    await load()
  }

  return <div className="panel-stack">
    <div className="panel-toolbar">
      <Segmented variant="switch" label="Secciones de inventario" value={tab} change={value => { setSearch(''); set({ ver: value === 'movimientos' ? value : null, buscar: null, pagina: null, periodo: null, tipo: null }) }}
        options={[{ id: 'existencias', label: 'Existencias' }, { id: 'movimientos', label: 'Movimientos' }]} />
      <div className="panel-push panel-toolbar">
        {!staff && <button type="button" className="panel-secondary not-phone" onClick={() => setPresentations({})}><Layers size={17} aria-hidden />Tamaños y precios</button>}
        <button type="button" className="panel-secondary not-phone" onClick={() => setForm('nuevo')}><Plus size={18} aria-hidden />Nuevo producto</button>
        <button type="button" className="panel-primary" onClick={() => setMoving('elegir')}><PackagePlus size={18} aria-hidden />{staff ? 'Registrar entrada' : 'Registrar movimiento'}</button>
        <span className="only-phone"><ActionMenu label="Más opciones de inventario" actions={[
          { label: 'Nuevo producto', icon: Plus, run: () => setForm('nuevo') },
          !staff && { label: 'Sabores, tamaños y precios', icon: Layers, run: () => setPresentations({}) },
        ]} /></span>
      </div>
    </div>
    {error && <p role="alert" className="panel-alert" data-kind="error"><span>{error}</span><button type="button" className="panel-text" onClick={() => void load()}>Reintentar</button></p>}
    {unset && tab === 'existencias' && category !== 'Por configurar' && <p className="panel-alert"><span>Hay productos sin categoría. Complétala para ordenarlos en la carta.</span><button type="button" className="panel-text" onClick={() => filterBy({ categoria: 'Por configurar', estado: null })}>Ver productos</button></p>}

    {tab === 'movimientos' ? <Movements data={data} /> : <>
      <div className="panel-toolbar">
        <SearchField label="Buscar producto" value={search} change={setSearch} />
        {!staff && categories.length > 0 && <select aria-label="Categoría" value={category} onChange={event => filterBy({ categoria: event.target.value || null })}>
          <option value="">Todas las categorías</option>{categories.map(name => <option key={name}>{name}</option>)}
        </select>}
        <select aria-label="Estado de existencias" value={status} onChange={event => filterBy({ estado: event.target.value === 'Todos' ? null : event.target.value })}>
          {Object.entries(states).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>
      {visible.length > 0 ? <div className="panel-data"><table>
        <thead><tr><th>Producto</th><th>Unidad</th><th>Disponible</th><th>Mínimo</th><th>Estado</th><th><span className="sr-only">Acciones</span></th></tr></thead>
        <tbody>{visible.slice((page - 1) * size, page * size).map(item => {
          const label = statusOf(item)
          const product = productOf(item)
          return <tr key={item.id}>
            <td data-cell="title"><button type="button" className="panel-row-link" aria-label={'Registrar entrada de ' + item.name} onClick={() => setMoving(item)}>{thumb(item)}{item.name}</button></td>
            <td data-cell="desktop">{item.unit}</td>
            <td data-cell="value">{item.stock_tracked ? units.format(Number(item.quantity)) : '—'}<small className="panel-phone-label"> {item.unit}</small></td>
            <td data-cell="desktop">{units.format(Number(item.minimum_quantity))}</td>
            <td data-cell="status"><Badge tone={tones[label]}>{label}</Badge></td>
            <td data-cell="actions"><ActionMenu label={'Acciones de ' + item.name} actions={[
              { label: staff ? 'Registrar entrada' : 'Registrar movimiento', icon: PackagePlus, run: () => setMoving(item) },
              !staff && { label: 'Editar datos', icon: Pencil, run: () => edit(item) },
              product && { label: 'Sabores, tamaños y precios', icon: Layers, run: () => setPresentations({ itemId: product.id }) },
              !staff && { label: 'Eliminar producto', icon: Trash2, danger: true, run: () => void remove(item) },
            ]} /></td>
          </tr>
        })}</tbody>
      </table></div>
        : <EmptyState reset={items.length ? () => { setSearch(''); filterBy({ buscar: null, categoria: null, estado: null }) } : undefined}
          action={!items.length && <button type="button" className="panel-primary" onClick={() => setForm('nuevo')}>Agregar el primer producto</button>}>
          {items.length ? 'No hay productos que coincidan.' : 'El inventario está vacío.'}
        </EmptyState>}
      <Pagination page={page} size={size} total={visible.length} change={next => { set({ pagina: String(next) }); window.scrollTo({ top: 0 }) }} />
    </>}

    {form && <InventoryProductForm staff={staff} item={form === 'nuevo' ? undefined : form} product={form === 'nuevo' ? undefined : productOf(form)} categories={categories} close={() => setForm(null)} saved={saved} />}
    {moving && <MovementForm staff={staff} items={items} initial={moving === 'elegir' ? undefined : moving} thumb={thumb} close={() => setMoving(null)} saved={saved} />}
    {presentations && <PresentationEditor items={catalog} initialItemId={presentations.itemId} close={() => setPresentations(null)} saved={async () => { notify('Sabores, tamaños y precios guardados.'); await load() }} />}
  </div>
}

function Movements({ data }: { data: Data }) {
  const { get, set } = useViewParams()
  const period = (get('periodo') in periods ? get('periodo') : 'dia') as keyof typeof periods
  const type = get('tipo')
  const today = dateKey(new Date())
  const rows = data.movements.filter(movement => {
    const day = dateKey(new Date(movement.created_at))
    const inPeriod = period === 'todos' || (period === 'dia' && day === today)
      || (period === 'semana' && startOfWeek(day) === startOfWeek(today))
      || (period === 'mes' && day.slice(0, 7) === today.slice(0, 7))
      || (period === 'ano' && day.slice(0, 4) === today.slice(0, 4))
    return inPeriod && (!type || (type === 'entrada' ? movement.quantity_change > 0 : movement.quantity_change < 0))
  })
  const page = Math.min(Math.max(1, Number(get('pagina')) || 1), Math.max(1, Math.ceil(rows.length / 20)))
  return <>
    <div className="panel-toolbar">
      <select aria-label="Período de movimientos" value={period} onChange={event => set({ periodo: event.target.value, pagina: null })}>{Object.entries(periods).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
      <select aria-label="Tipo de movimiento" value={type} onChange={event => set({ tipo: event.target.value || null, pagina: null })}><option value="">Entradas y salidas</option><option value="entrada">Entradas</option><option value="salida">Salidas</option></select>
    </div>
    {rows.length > 0 ? <ul className="panel-card panel-list inv-movements">{rows.slice((page - 1) * 20, page * 20).map(movement => <li key={movement.id}>
      <div>{data.names[movement.inventory_item_id] || 'Producto'}<small>{movement.reason} · {movement.actor_email || 'Autor no registrado'} · {new Date(movement.created_at).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Bogota' })}</small></div>
      <Badge tone={movement.quantity_change > 0 ? 'ok' : 'warn'}>{movement.quantity_change > 0 && '+'}{units.format(Number(movement.quantity_change))}</Badge>
    </li>)}</ul> : <EmptyState reset={period !== 'dia' || type ? () => set({ periodo: 'todos', tipo: null, pagina: null }) : undefined}>{period === 'dia' && !type ? 'Hoy no hay movimientos registrados.' : 'No hay movimientos para estos filtros.'}</EmptyState>}
    <Pagination page={page} size={20} total={rows.length} change={next => { set({ pagina: String(next) }); window.scrollTo({ top: 0 }) }} />
  </>
}
