import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Cake, GitMerge, IdCard, Mail, Pencil, Phone, Plus, Trash2, X } from 'lucide-react'
import { formatBirthdayLabel, isBirthdayToday } from '../../lib/birthday'
import { clientStatus, lastPurchaseLabel } from '../../lib/clientStatus'
import { cop } from '../../lib/format'
import { fulfillmentLabels, fulfillmentStatus } from '../../lib/orderStatus'
import { placeLabel } from '../../lib/tablePlaces'
import { buildClientQuickMessages } from '../../lib/whatsappTemplates'
import { ClientService, type FirestoreClient } from '../../services/clientService'
import { OrderService } from '../../services/orderService'
import type { PedidoFirestore } from '../../types/order'
import { ErrorState, Skeleton } from './AdminState'
import { Badge, Field, FormSheet, SearchField, Segmented } from './ui/controls'
import { ask, notify } from './ui/feedback'
import { discardChanges } from './useUnsavedChanges'
import WhatsAppQuickSend from './WhatsAppQuickSend'

type Props = { client: FirestoreClient; onClose: () => void; onChanged: () => void }
const initialForm = (client: FirestoreClient) => ({
  nombres: client.nombres,
  celular: client.celular,
  fechaNacimiento: client.fechaNacimiento ? `2000-${client.fechaNacimiento.slice(-5)}` : '',
  correo: client.correo || '',
  cedula: client.cedula || '',
  notaAdmin: client.notaAdmin || '',
})

export default function ClientDetailModal({ client, onClose, onChanged }: Props) {
  const [tab, setTab] = useState<'pedidos' | 'direcciones' | 'opciones'>('pedidos')
  const [orders, setOrders] = useState<(PedidoFirestore & { id: string })[] | null>(null)
  const [ordersError, setOrdersError] = useState('')
  const [revision, setRevision] = useState(0)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(() => initialForm(client))
  const [tags, setTags] = useState(client.etiquetas ?? [])
  const [tagInput, setTagInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dirty = editing && (JSON.stringify(form) !== JSON.stringify(initialForm(client)) || tags.join('\n') !== (client.etiquetas ?? []).join('\n') || Boolean(tagInput.trim()))
  const { vip, inactive } = clientStatus(client)

  useEffect(() => {
    let active = true
    setOrders(null)
    setOrdersError('')
    void (client.id ? OrderService.getOrdersByCustomerId(client.id) : OrderService.getOrdersByPhone(client.celular))
      .then(result => { if (active) setOrders(result) })
      .catch(() => { if (active) setOrdersError('No se pudo cargar el historial de pedidos.') })
    return () => { active = false }
  }, [client.id, client.celular, revision])

  const close = async () => { if (!busy && (!dirty || await discardChanges())) onClose() }
  const stopEditing = async () => {
    if (busy || (dirty && !await discardChanges())) return
    setForm(initialForm(client))
    setTags(client.etiquetas ?? [])
    setTagInput('')
    setError('')
    setEditing(false)
  }
  const addTag = () => {
    const value = tagInput.trim()
    if (value && !tags.includes(value)) setTags([...tags, value])
    setTagInput('')
  }
  const run = async (task: () => Promise<void>, done: string, failure: string) => {
    setBusy(true)
    setError('')
    try {
      await task()
      notify(done)
      onChanged()
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : failure)
    } finally { setBusy(false) }
  }
  const save = () => {
    const pendingTag = tagInput.trim()
    void run(async () => {
      if (!form.nombres.trim()) throw new Error('El nombre es obligatorio.')
      if (!form.celular.trim()) throw new Error('El teléfono es obligatorio.')
      await ClientService.updateClient(client.celular, {
        celular: form.celular,
        nombres: form.nombres.trim(),
        fechaNacimiento: form.fechaNacimiento ? form.fechaNacimiento.slice(5) : null,
        correo: form.correo.trim() || null,
        cedula: form.cedula.trim() || null,
        notaAdmin: form.notaAdmin.trim() || null,
        etiquetas: pendingTag && !tags.includes(pendingTag) ? [...tags, pendingTag] : tags,
      })
    }, 'Datos del contacto guardados.', 'No se pudieron guardar los cambios.')
  }
  const remove = async () => {
    if (await ask({ title: `¿Eliminar a ${client.nombres}?`, text: 'Se quitará de tus contactos. Sus pedidos anteriores se conservan.', action: 'Eliminar', danger: true })) {
      void run(() => ClientService.deleteClient(client.celular), 'Contacto eliminado.', 'No se pudo eliminar el contacto.')
    }
  }
  const merge = async (target: FirestoreClient) => {
    if (await ask({
      title: `¿Fusionar a ${target.nombres} con ${client.nombres}?`,
      text: `El contacto ${target.celular} desaparecerá. Sus direcciones, notas, etiquetas, pedidos y totales pasarán a ${client.celular}. No se puede deshacer.`,
      action: 'Fusionar', danger: true,
    })) void run(() => ClientService.mergeClients(client.celular, target.celular), 'Contactos fusionados.', 'No se pudieron fusionar los contactos.')
  }

  if (editing) return <FormSheet title="Editar contacto" description={client.nombres} close={() => void stopEditing()} dirty={dirty} busy={busy} error={error} submit={save} submitLabel="Guardar cambios">
    <div className="panel-fields">
      <Field label="Nombre" wide><input required value={form.nombres} onChange={event => setForm({ ...form, nombres: event.target.value })} /></Field>
      <Field label="Teléfono"><input required type="tel" inputMode="tel" value={form.celular} onChange={event => setForm({ ...form, celular: event.target.value })} /></Field>
      <Field label="Correo"><input type="email" value={form.correo} onChange={event => setForm({ ...form, correo: event.target.value })} /></Field>
      <Field label="Cumpleaños" hint="Solo se guardan el día y el mes."><input type="date" value={form.fechaNacimiento} onChange={event => setForm({ ...form, fechaNacimiento: event.target.value })} /></Field>
      <Field label="Cédula"><input inputMode="numeric" value={form.cedula} onChange={event => setForm({ ...form, cedula: event.target.value.replace(/\D/g, '') })} /></Field>
    </div>
    <div className="panel-fieldset">
      <div className="clients-tag-input">
        <Field label="Etiquetas" hint="Por ejemplo, mayorista o frecuente."><input value={tagInput} onChange={event => setTagInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addTag() } }} /></Field>
        <button type="button" className="panel-secondary" disabled={!tagInput.trim()} onClick={addTag}><Plus size={17} aria-hidden />Añadir</button>
      </div>
      {tags.length > 0 && <div className="clients-tags">{tags.map(tag => <button key={tag} type="button" className="clients-tag" aria-label={'Quitar etiqueta ' + tag} onClick={() => setTags(tags.filter(item => item !== tag))}>{tag}<X size={15} aria-hidden /></button>)}</div>}
      <Field label="Nota interna" hint="Solo la ve el equipo."><textarea rows={3} value={form.notaAdmin} onChange={event => setForm({ ...form, notaAdmin: event.target.value })} /></Field>
    </div>
  </FormSheet>

  return <FormSheet title={client.nombres} description={client.totalPedidos ? 'Cliente' : 'Prospecto'} close={() => void close()} busy={busy} error={error}
    extra={<button type="button" className="panel-primary" onClick={() => setEditing(true)}><Pencil size={17} aria-hidden />Editar</button>}>
    <section className="panel-stack">
      <div className="clients-contact">
        <a href={'tel:' + client.celular}><Phone size={17} aria-hidden />{client.celular}</a>
        <WhatsAppQuickSend phone={client.celular} templates={buildClientQuickMessages(client)} />
        {client.correo && <a href={'mailto:' + client.correo}><Mail size={17} aria-hidden />{client.correo}</a>}
        {client.fechaNacimiento && <span><Cake size={17} aria-hidden />{formatBirthdayLabel(client.fechaNacimiento)}{isBirthdayToday(client.fechaNacimiento) && ' · ¡Hoy!'}</span>}
        {client.cedula && <span><IdCard size={17} aria-hidden />C.C. {client.cedula}</span>}
      </div>
      {(vip || inactive || tags.length > 0) && <div className="clients-tags">{vip && <Badge tone="warn">VIP</Badge>}{inactive && <Badge>Inactivo</Badge>}{tags.map(tag => <Badge key={tag} tone="accent">{tag}</Badge>)}</div>}
      {client.notaAdmin && <p className="panel-alert"><span>{client.notaAdmin}</span></p>}
      <dl className="panel-figures">
        <div><dt>Pedidos</dt><dd>{client.totalPedidos}</dd></div>
        <div><dt>Total gastado</dt><dd>{cop(client.totalGastado)}</dd></div>
        <div><dt>Última compra</dt><dd>{lastPurchaseLabel(client)}</dd></div>
      </dl>
    </section>
    <Segmented variant="tabs" label="Información del contacto" value={tab} change={setTab} options={[
      { id: 'pedidos', label: 'Pedidos' },
      { id: 'direcciones', label: 'Direcciones', count: client.direcciones?.length || undefined },
      { id: 'opciones', label: 'Opciones' },
    ]} />
    {tab === 'pedidos' && (ordersError ? <ErrorState retry={() => setRevision(value => value + 1)}>{ordersError}</ErrorState>
      : !orders ? <Skeleton label="Cargando pedidos" rows={3} />
        : !orders.length ? <p className="panel-note">No hay pedidos registrados.</p>
          : <ul className="panel-list">{orders.map(order => <li key={order.id}>
            <div><Link to={'/admin/pedido/' + order.id} state={{ volver: '?seccion=clientes' }}><strong>{order.numeroOrden}</strong></Link> · {order.createdAt?.toDate?.().toLocaleDateString('es-CO')}
              <small>{order.items.map(item => `${item.qty} × ${item.product.name}`).join(', ')}</small>
              <small>{order.servicio === 'domicilio' ? order.cliente.direccion || 'Domicilio' : order.servicio === 'local' ? order.cliente.mesa ? placeLabel(order.cliente.mesa) : 'En el local' : 'Para llevar'} · {fulfillmentLabels[fulfillmentStatus(order.estado)]}</small></div>
            <strong>{cop(order.total)}</strong>
          </li>)}</ul>)}
    {tab === 'direcciones' && (client.direcciones?.length ? <ul className="panel-list">{client.direcciones.map((address, index) => <li key={index}>
      <div><strong>{address.direccion}</strong><small>{[address.barrio, address.referencia].filter(Boolean).join(' · ')}</small>{address.lastUsed?.toDate && <small>Última vez: {address.lastUsed.toDate().toLocaleDateString('es-CO')}</small>}</div>
    </li>)}</ul> : <p className="panel-note">No hay direcciones guardadas.</p>)}
    {tab === 'opciones' && <section className="panel-stack">
      <MergeSearch client={client} disabled={busy} choose={target => void merge(target)} />
      <div className="panel-fieldset"><button type="button" className="panel-text" data-danger disabled={busy} onClick={() => void remove()}><Trash2 size={17} aria-hidden />Eliminar contacto</button></div>
    </section>}
  </FormSheet>
}

function MergeSearch({ client, disabled, choose }: { client: FirestoreClient; disabled: boolean; choose: (target: FirestoreClient) => void }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<FirestoreClient[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (query.trim().length < 2) return
    let active = true
    const timer = window.setTimeout(() => void ClientService.searchClients(query)
      .then(found => { if (active) setResults(found.filter(item => item.celular !== client.celular)) })
      .catch(() => { if (active) setError('No se pudo buscar. Intenta de nuevo.') }), 300)
    return () => { active = false; window.clearTimeout(timer) }
  }, [client.celular, query])
  return <>
    <div><h3 className="panel-title">Fusionar un contacto repetido</h3><p className="panel-note">Busca el duplicado. Sus datos y pedidos pasarán a {client.nombres}.</p></div>
    <SearchField label="Buscar duplicado por nombre o teléfono" value={query} change={value => { setQuery(value); setResults(null); setError('') }} />
    {error && <p role="alert" className="panel-alert" data-kind="error">{error}</p>}
    {results && (results.length ? <ul className="panel-list">{results.map(item => <li key={item.celular}>
      <div><strong>{item.nombres}</strong><small>{item.celular}</small></div>
      <button type="button" className="panel-secondary" disabled={disabled} onClick={() => choose(item)}><GitMerge size={17} aria-hidden />Fusionar</button>
    </li>)}</ul> : <p role="status" className="panel-note">No encontramos otros contactos con esa búsqueda.</p>)}
  </>
}
