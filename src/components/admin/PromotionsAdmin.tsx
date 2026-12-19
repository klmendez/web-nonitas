import { useCallback, useState } from 'react'
import { deleteField, Timestamp } from 'firebase/firestore'
import { Pencil, Plus, Power, Trash2 } from 'lucide-react'
import { cop } from '../../lib/format'
import { ProductService, type FirestoreProduct } from '../../services/productService'
import { PromotionService } from '../../services/promotionService'
import type { Promotion, PromotionType } from '../../types/promotion'
import { EmptyState, ErrorState, Skeleton } from './AdminState'
import ActionMenu from './ui/ActionMenu'
import { Badge, Field, FormSheet, SearchField } from './ui/controls'
import { ask, notify } from './ui/feedback'
import { discardChanges } from './useUnsavedChanges'
import { useInitialLoad } from './ui/useInitialLoad'

type Promo = Promotion & { id: string }
const types: Record<PromotionType, string> = { porcentaje: 'Porcentaje', valor_fijo: 'Valor fijo', '2x1': '2x1', combo: 'Combo' }
const messageOf = (cause: unknown, fallback: string) => cause instanceof Error ? cause.message : fallback
const localDateTime = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
const shortDate = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric' })

function valueLabel(promo: Promo) {
  if (promo.tipo === 'porcentaje') return `${promo.valor} %`
  return promo.tipo === 'valor_fijo' ? cop(promo.valor) : types[promo.tipo]
}
function stateOf(promo: Promo): [label: string, tone: 'ok' | 'warn' | 'neutral'] {
  if (!promo.activa) return ['Inactiva', 'neutral']
  if (promo.usosMaximos && (promo.usosActuales ?? 0) >= promo.usosMaximos) return ['Agotada', 'warn']
  if (promo.fechaFin && promo.fechaFin.toMillis() < Date.now()) return ['Vencida', 'warn']
  if (promo.fechaInicio && promo.fechaInicio.toMillis() > Date.now()) return ['Programada', 'warn']
  return ['Activa', 'ok']
}

export default function PromotionsAdmin() {
  const [promos, setPromos] = useState<Promo[] | null>(null)
  const [products, setProducts] = useState<FirestoreProduct[] | null>(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<Promo | 'nueva' | null>(null)
  const load = useCallback(async () => {
    setError('')
    try {
      const [loaded, catalog] = await Promise.all([PromotionService.getPromotions(), ProductService.getProducts()])
      setPromos(loaded)
      setProducts(catalog)
    } catch (cause) { setError(messageOf(cause, 'No se pudieron cargar las promociones.')) }
  }, [])
  useInitialLoad(load)

  const toggle = async (promo: Promo) => {
    try {
      await PromotionService.updatePromotion(promo.id, { activa: !promo.activa })
      notify(promo.activa ? 'Promoción desactivada.' : 'Promoción activada.')
      await load()
    } catch (cause) { notify(messageOf(cause, 'No se pudo cambiar la promoción.'), 'error') }
  }
  const remove = async (promo: Promo) => {
    if (!await ask({ title: `¿Eliminar «${promo.nombre}»?`, text: 'Los pedidos que ya la usaron conservan su descuento.', action: 'Eliminar', danger: true })) return
    try {
      await PromotionService.deletePromotion(promo.id)
      notify('Promoción eliminada.')
      await load()
    } catch (cause) { notify(messageOf(cause, 'No se pudo eliminar la promoción.'), 'error') }
  }

  if (!promos || !products) return error ? <ErrorState retry={() => void load()}>{error}</ErrorState> : <Skeleton label="Cargando promociones" />
  const create = <button type="button" className="panel-primary" onClick={() => setEditing('nueva')}><Plus size={18} aria-hidden />Nueva promoción</button>
  return <div className="panel-stack">
    <div className="panel-toolbar"><p className="panel-note">{promos.filter(promo => stateOf(promo)[0] === 'Activa').length} activas de {promos.length}</p><div className="panel-push">{create}</div></div>
    {error && <p role="alert" className="panel-alert" data-kind="error">{error}</p>}
    {!promos.length ? <EmptyState action={create}>Todavía no hay promociones.</EmptyState> : <div className="panel-data"><table>
      <thead><tr><th>Promoción</th><th>Descuento</th><th>Productos</th><th>Código y usos</th><th>Estado</th><th><span className="sr-only">Acciones</span></th></tr></thead>
      <tbody>{promos.map(promo => {
        const [label, tone] = stateOf(promo)
        return <tr key={promo.id}>
          <td data-cell="title"><button type="button" className="panel-row-link" onClick={() => setEditing(promo)}>{promo.nombre}</button>{promo.descripcion && <small>{promo.descripcion}</small>}{promo.fechaFin && <small>Hasta el {shortDate.format(promo.fechaFin.toDate())}</small>}</td>
          <td data-cell="value">{valueLabel(promo)}</td>
          <td data-cell="meta">{promo.productosIds?.length ? promo.productosIds.length === 1 ? products.find(product => product.id === promo.productosIds[0])?.name ?? '1 producto' : `${promo.productosIds.length} productos` : 'Todos los productos'}</td>
          <td data-cell="meta">{promo.codigo ? <>Cupón <strong>{promo.codigo}</strong></> : 'Automática'} · {promo.usosMaximos ? `${promo.usosActuales ?? 0} de ${promo.usosMaximos} usos` : 'sin límite'}</td>
          <td data-cell="status"><Badge tone={tone}>{label}</Badge></td>
          <td data-cell="actions"><ActionMenu label={'Acciones de ' + promo.nombre} actions={[
            { label: 'Editar', icon: Pencil, run: () => setEditing(promo) },
            { label: promo.activa ? 'Desactivar' : 'Activar', icon: Power, run: () => void toggle(promo) },
            { label: 'Eliminar', icon: Trash2, danger: true, run: () => void remove(promo) },
          ]} /></td>
        </tr>
      })}</tbody>
    </table></div>}
    {editing && <PromotionForm promo={editing === 'nueva' ? null : editing} products={products} close={() => setEditing(null)} saved={async () => {
      setEditing(null)
      notify('Promoción guardada.')
      await load()
    }} />}
  </div>
}

function PromotionForm({ promo, products, close, saved }: { promo: Promo | null; products: FirestoreProduct[]; close: () => void; saved: () => Promise<void> }) {
  const [initial] = useState(() => ({
    nombre: promo?.nombre ?? '',
    descripcion: promo?.descripcion ?? '',
    tipo: promo?.tipo ?? 'porcentaje' as PromotionType,
    valor: promo ? String(promo.valor) : '',
    productosIds: promo?.productosIds ?? [] as string[],
    cantidadMinima: promo?.cantidadMinima ? String(promo.cantidadMinima) : '',
    codigo: promo?.codigo ?? '',
    usosMaximos: promo?.usosMaximos ? String(promo.usosMaximos) : '',
    activa: promo?.activa ?? true,
    fechaInicio: promo?.fechaInicio?.toDate ? localDateTime(promo.fechaInicio.toDate()) : '',
    fechaFin: promo?.fechaFin?.toDate ? localDateTime(promo.fechaFin.toDate()) : '',
  }))
  const [form, setForm] = useState(initial)
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dirty = JSON.stringify(form) !== JSON.stringify(initial)
  const update = (changes: Partial<typeof form>) => setForm(current => ({ ...current, ...changes }))
  const wrongDates = Boolean(form.fechaInicio && form.fechaFin && form.fechaFin <= form.fechaInicio)
  const needsValue = form.tipo === 'porcentaje' || form.tipo === 'valor_fijo'
  const cancel = async () => { if (!busy && (!dirty || await discardChanges())) close() }
  const save = async () => {
    if (busy) return
    if (!form.nombre.trim() || (needsValue && !form.valor)) return setError('Escribe el nombre y el valor de la promoción.')
    if (wrongDates) return setError('La fecha final debe ser posterior al inicio.')
    setBusy(true)
    setError('')
    const code = form.codigo.trim().toUpperCase()
    const data: Record<string, unknown> = {
      nombre: form.nombre.trim(),
      descripcion: form.descripcion.trim(),
      tipo: form.tipo,
      valor: Number(form.valor) || 1,
      productosIds: form.productosIds,
      activa: form.activa,
    }
    // Al editar, vaciar un campo opcional también lo borra en la base de datos.
    const optional = (name: string, value: unknown) => { if (value) data[name] = value; else if (promo) data[name] = deleteField() }
    optional('cantidadMinima', Number(form.cantidadMinima))
    optional('codigo', code)
    optional('usosMaximos', Number(form.usosMaximos))
    optional('fechaInicio', form.fechaInicio && Timestamp.fromDate(new Date(form.fechaInicio)))
    optional('fechaFin', form.fechaFin && Timestamp.fromDate(new Date(form.fechaFin)))
    try {
      if (promo) await PromotionService.updatePromotion(promo.id, data as Partial<Promotion>)
      else await PromotionService.addPromotion({ ...data, usosActuales: 0 } as unknown as Omit<Promotion, 'id' | 'createdAt' | 'updatedAt'>)
      await saved()
    } catch (cause) {
      setError(messageOf(cause, 'No se pudo guardar la promoción.'))
      setBusy(false)
    }
  }
  const matching = products.filter(product => product.name.toLocaleLowerCase('es').includes(search.trim().toLocaleLowerCase('es')))
  return <FormSheet title={promo ? 'Editar promoción' : 'Nueva promoción'} close={() => void cancel()} dirty={dirty} busy={busy} error={error} submit={() => void save()} submitLabel={promo ? 'Guardar cambios' : 'Crear promoción'}>
    <div className="panel-fields">
      <Field label="Nombre" wide><input id="promo-nombre" required value={form.nombre} onChange={event => update({ nombre: event.target.value })} placeholder="Ej. 2x1 en obleas" /></Field>
      <Field label="Tipo"><select value={form.tipo} onChange={event => update({ tipo: event.target.value as PromotionType })}>{Object.entries(types).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
      {needsValue ? <Field label={form.tipo === 'porcentaje' ? 'Porcentaje de descuento' : 'Valor del descuento ($)'}>
        <input type="number" inputMode="numeric" required min="1" max={form.tipo === 'porcentaje' ? 100 : undefined} value={form.valor} onChange={event => update({ valor: event.target.value })} placeholder={form.tipo === 'porcentaje' ? '10' : '5000'} />
      </Field> : <Field label="Cantidad mínima"><input type="number" inputMode="numeric" min="1" value={form.cantidadMinima} onChange={event => update({ cantidadMinima: event.target.value })} placeholder="2" /></Field>}
      <Field label="Descripción para el cliente (opcional)" wide><input value={form.descripcion} onChange={event => update({ descripcion: event.target.value })} /></Field>
    </div>
    <fieldset className="panel-fieldset">
      <legend className="panel-label">Productos</legend>
      <p className="panel-note">{form.productosIds.length ? `Aplica a ${form.productosIds.length} ${form.productosIds.length === 1 ? 'producto' : 'productos'}.` : 'Sin marcar ninguno, aplica a todos.'}</p>
      <SearchField label="Buscar producto" value={search} change={setSearch} />
      <div className="promo-products">{matching.map(product => <label key={product.id} className="panel-check">
        <input type="checkbox" checked={form.productosIds.includes(product.id!)} onChange={event => update({ productosIds: event.target.checked ? [...form.productosIds, product.id!] : form.productosIds.filter(id => id !== product.id) })} />
        {product.name}
      </label>)}{!matching.length && <p className="panel-note">No hay productos con ese nombre.</p>}</div>
    </fieldset>
    <fieldset className="panel-fieldset">
      <legend className="panel-label">Condiciones (opcionales)</legend>
      <div className="panel-fields">
        <Field label="Código de cupón" wide hint="Vacío: se aplica sola. Con código: el cliente debe escribirlo."><input className="uppercase" autoComplete="off" value={form.codigo} onChange={event => update({ codigo: event.target.value.toUpperCase() })} placeholder="NONITAS10" /></Field>
        <Field label="Límite de usos" hint={promo ? `Usada ${promo.usosActuales ?? 0} veces.` : 'Vacío: sin límite.'}><input type="number" inputMode="numeric" min="1" value={form.usosMaximos} onChange={event => update({ usosMaximos: event.target.value })} /></Field>
        {needsValue && <Field label="Cantidad mínima"><input type="number" inputMode="numeric" min="1" value={form.cantidadMinima} onChange={event => update({ cantidadMinima: event.target.value })} /></Field>}
        <Field label="Empieza"><input type="datetime-local" value={form.fechaInicio} onChange={event => update({ fechaInicio: event.target.value })} /></Field>
        <Field label="Termina" error={wrongDates && 'Debe ser posterior al inicio.'}><input type="datetime-local" value={form.fechaFin} onChange={event => update({ fechaFin: event.target.value })} /></Field>
      </div>
      <label className="panel-check"><input type="checkbox" checked={form.activa} onChange={event => update({ activa: event.target.checked })} />Promoción activa</label>
    </fieldset>
  </FormSheet>
}
