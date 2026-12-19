import { useCallback, useState } from 'react'
import { Cake, Download, FileUser, MessageCircle, UserPlus } from 'lucide-react'
import { INACTIVE_DAYS_THRESHOLD } from '../../data/constants'
import { isBirthdayToday } from '../../lib/birthday'
import { clientStatus, lastPurchaseLabel } from '../../lib/clientStatus'
import { downloadCsv } from '../../lib/csv'
import { cop } from '../../lib/format'
import { buildClientQuickMessages } from '../../lib/whatsappTemplates'
import { ClientService, normalizePhone, type FirestoreClient } from '../../services/clientService'
import { EmptyState, ErrorState, Pagination, Skeleton } from './AdminState'
import BirthdayCalendar from './BirthdayCalendar'
import ClientDetailModal from './ClientDetailModal'
import SupabaseAdminAccess from './SupabaseAdminAccess'
import ActionMenu from './ui/ActionMenu'
import { Badge, Field, FormSheet, SearchField, Segmented } from './ui/controls'
import { notify } from './ui/feedback'
import { useSearchParam, useViewParams } from './ui/useViewParams'
import { discardChanges } from './useUnsavedChanges'
import { WhatsAppDialog } from './WhatsAppQuickSend'
import { useInitialLoad } from './ui/useInitialLoad'

const size = 15
const orders = {
  reciente: 'Compra más reciente',
  antigua: 'Compra más antigua',
  nombre: 'Nombre A–Z',
  'nombre-desc': 'Nombre Z–A',
  gasto: 'Mayor gasto',
  'gasto-asc': 'Menor gasto',
  pedidos: 'Más pedidos',
  'pedidos-asc': 'Menos pedidos',
} as const
type Order = keyof typeof orders
const lastTime = (client: FirestoreClient) => client.ultimoPedido?.toMillis?.() ?? 0
const compare: Record<Order, (a: FirestoreClient, b: FirestoreClient) => number> = {
  reciente: (a, b) => lastTime(b) - lastTime(a),
  antigua: (a, b) => lastTime(a) - lastTime(b),
  nombre: (a, b) => a.nombres.localeCompare(b.nombres, 'es'),
  'nombre-desc': (a, b) => b.nombres.localeCompare(a.nombres, 'es'),
  gasto: (a, b) => b.totalGastado - a.totalGastado,
  'gasto-asc': (a, b) => a.totalGastado - b.totalGastado,
  pedidos: (a, b) => b.totalPedidos - a.totalPedidos,
  'pedidos-asc': (a, b) => a.totalPedidos - b.totalPedidos,
}

function useContacts() {
  const [clients, setClients] = useState<FirestoreClient[] | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try {
      setClients(await ClientService.getAllContacts())
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudieron cargar los clientes.')
    }
  }, [])
  useInitialLoad(load)
  return { clients, error, load }
}

function ContactsError({ error, retry }: { error: string; retry: () => void }) {
  return <div className="panel-stack">
    <ErrorState retry={retry}>{error}</ErrorState>
    <SupabaseAdminAccess onConnected={retry} />
  </div>
}

export function BirthdaysAdmin() {
  const { clients, error, load } = useContacts()
  if (error) return <ContactsError error={error} retry={() => void load()} />
  if (!clients) return <Skeleton label="Cargando cumpleaños" />
  return <BirthdayCalendar clients={clients.filter(client => client.totalPedidos > 0)} />
}

export default function ClientsAdmin() {
  const { clients, error, load } = useContacts()
  const { get, set } = useViewParams()
  const [search, setSearch] = useSearchParam()
  const [selected, setSelected] = useState<FirestoreClient | null>(null)
  const [messaging, setMessaging] = useState<FirestoreClient | null>(null)
  const [adding, setAdding] = useState(false)
  if (error) return <ContactsError error={error} retry={() => void load()} />
  if (!clients) return <Skeleton label="Cargando clientes" />

  const view = get('tipo') === 'prospectos' ? 'prospectos' : 'clientes'
  const filter = get('filtro') === 'vip' || get('filtro') === 'inactivos' ? get('filtro') : 'todos'
  const tag = get('etiqueta')
  const order: Order = get('orden') in orders ? get('orden') as Order : 'reciente'
  const ofView = (id: string) => clients.filter(client => id === 'clientes' ? client.totalPedidos > 0 : client.totalPedidos === 0)
  const tags = [...new Set(clients.flatMap(client => client.etiquetas ?? []))].sort()
  const text = search.trim().toLocaleLowerCase('es')
  const digits = search.replace(/\D/g, '')
  const visible = ofView(view)
    .filter(client => !text || client.nombres.toLocaleLowerCase('es').includes(text) || (digits && client.celular.includes(digits)))
    .filter(client => filter === 'todos' || clientStatus(client)[filter === 'vip' ? 'vip' : 'inactive'])
    .filter(client => !tag || client.etiquetas?.includes(tag))
    .sort(compare[order])
  const page = Math.min(Math.max(1, Number(get('pagina')) || 1), Math.max(1, Math.ceil(visible.length / size)))
  const change = (changes: Record<string, string | null>) => set({ ...changes, pagina: null })
  const filtered = Boolean(text || tag || filter !== 'todos')
  const exportCsv = () => downloadCsv('clientes', [
    ['Nombre', 'Teléfono', 'Correo', 'Cumpleaños', 'Pedidos', 'Total Gastado', 'Última Compra', 'Etiquetas', 'Nota'],
    ...visible.map(client => [
      client.nombres, client.celular, client.correo, client.fechaNacimiento, client.totalPedidos, client.totalGastado,
      client.ultimoPedido?.toDate?.().toLocaleDateString('es-CO'), client.etiquetas?.join('; '), client.notaAdmin,
    ]),
  ])

  return <div className="panel-stack">
    <div className="panel-toolbar">
      <Segmented variant="switch" label="Tipo de contacto" value={view} change={value => { setSearch(''); set({ tipo: value, buscar: null, filtro: null, etiqueta: null, pagina: null }) }}
        options={[{ id: 'clientes', label: 'Clientes', count: ofView('clientes').length }, { id: 'prospectos', label: 'Prospectos', count: ofView('prospectos').length }]} />
      <div className="panel-push panel-toolbar">
        <button type="button" className="panel-secondary" disabled={!visible.length} onClick={exportCsv}><Download size={17} aria-hidden />Exportar</button>
        <button type="button" className="panel-primary" onClick={() => setAdding(true)}><UserPlus size={18} aria-hidden />Nuevo prospecto</button>
      </div>
    </div>
    <div className="panel-toolbar">
      <SearchField label="Buscar por nombre o teléfono" value={search} change={setSearch} />
      <select aria-label="Ordenar contactos" value={order} onChange={event => change({ orden: event.target.value })}>
        {Object.entries(orders).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      {tags.length > 0 && <select aria-label="Filtrar por etiqueta" value={tag} onChange={event => change({ etiqueta: event.target.value || null })}>
        <option value="">Todas las etiquetas</option>{tags.map(name => <option key={name}>{name}</option>)}
      </select>}
    </div>
    {view === 'clientes' && <Segmented label="Filtrar clientes" value={filter} change={value => change({ filtro: value === 'todos' ? null : value })}
      options={[{ id: 'todos', label: 'Todos' }, { id: 'vip', label: 'VIP' }, { id: 'inactivos', label: `Sin comprar hace ${INACTIVE_DAYS_THRESHOLD} días` }]} />}
    {visible.length > 0 ? <div className="panel-data clients"><table>
      <thead><tr><th>Contacto</th><th>Teléfono</th><th>Etiquetas</th><th>Pedidos</th><th>Total gastado</th><th>Última compra</th><th><span className="sr-only">Acciones</span></th></tr></thead>
      <tbody>{visible.slice((page - 1) * size, page * size).map(client => {
        const { vip, inactive } = clientStatus(client)
        return <tr key={client.id ?? client.celular} data-open onClick={event => {
          const target = event.target
          if (target instanceof Element && event.currentTarget.contains(target) && !target.closest('a, button, dialog')) setSelected(client)
        }}>
          <td data-cell="title"><button type="button" className="panel-row-link" onClick={() => setSelected(client)}>{client.nombres}{isBirthdayToday(client.fechaNacimiento) && <Cake size={16} aria-label="Hoy es su cumpleaños" />}</button></td>
          <td data-cell="meta">{client.celular}</td>
          <td data-cell="meta"><span className="clients-tags">{vip && <Badge tone="warn">VIP</Badge>}{inactive && <Badge>Inactivo</Badge>}{client.etiquetas?.map(name => <Badge key={name} tone="accent">{name}</Badge>)}</span></td>
          <td data-cell="desktop">{client.totalPedidos}</td>
          <td data-cell="value">{client.totalPedidos > 0 ? cop(client.totalGastado) : '—'}{client.totalPedidos > 0 && <small className="panel-phone-label">{client.totalPedidos} {client.totalPedidos === 1 ? 'pedido' : 'pedidos'}</small>}</td>
          <td data-cell="status" className="clients-last">{lastPurchaseLabel(client)}</td>
          <td data-cell="actions"><ActionMenu label={'Acciones de ' + client.nombres} actions={[
            { label: 'Ver ficha', icon: FileUser, run: () => setSelected(client) },
            { label: 'Enviar WhatsApp', icon: MessageCircle, run: () => setMessaging(client) },
          ]} /></td>
        </tr>
      })}</tbody>
    </table></div>
      : <EmptyState reset={filtered ? () => { setSearch(''); change({ buscar: null, filtro: null, etiqueta: null }) } : undefined}>
        {filtered ? `No hay ${view} que coincidan.` : view === 'clientes' ? 'Los contactos pasan a clientes con su primer pedido.' : 'No hay prospectos. Agrega a quien quieras invitar a comprar.'}
      </EmptyState>}
    <Pagination page={page} size={size} total={visible.length} change={next => { set({ pagina: String(next) }); window.scrollTo({ top: 0 }) }} />
    {adding && <ProspectForm close={() => setAdding(false)} saved={async () => {
      setAdding(false); setSearch(''); set({ tipo: 'prospectos', buscar: null, filtro: null, etiqueta: null, pagina: null })
      notify('Prospecto agregado.')
      await load()
    }} />}
    {selected && <ClientDetailModal key={selected.celular} client={selected} onClose={() => setSelected(null)} onChanged={() => void load()} />}
    {messaging && <WhatsAppDialog phone={messaging.celular} templates={buildClientQuickMessages(messaging)} close={() => setMessaging(null)} />}
  </div>
}

function ProspectForm({ close, saved }: { close: () => void; saved: () => Promise<void> }) {
  const [form, setForm] = useState({ nombres: '', celular: '', fechaNacimiento: '', correo: '' })
  const [touched, setTouched] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const dirty = Object.values(form).some(Boolean)
  const cancel = async () => { if (!busy && (!dirty || await discardChanges())) close() }
  const invalidPhone = Boolean(form.celular) && !/^3\d{9}$/.test(normalizePhone(form.celular))
  const save = async () => {
    setTouched(true)
    if (!form.nombres.trim() || !form.celular.trim()) { setError('Nombre y teléfono son obligatorios.'); return }
    setBusy(true)
    setError('')
    try {
      await ClientService.createManualClient({
        nombres: form.nombres.trim(),
        celular: form.celular.trim(),
        fechaNacimiento: form.fechaNacimiento ? form.fechaNacimiento.slice(5) : undefined,
        correo: form.correo.trim() || undefined,
      })
      await saved()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo crear el prospecto.')
      setBusy(false)
    }
  }
  return <FormSheet title="Nuevo prospecto" description="Pasará a clientes cuando haga su primer pedido." close={() => void cancel()} dirty={dirty} busy={busy} error={error} submit={() => void save()} submitLabel="Crear prospecto">
    <div className="panel-fields">
      <Field label="Nombre" wide><input required autoComplete="off" value={form.nombres} onChange={event => setForm({ ...form, nombres: event.target.value })} /></Field>
      <Field label="Teléfono" wide error={touched && invalidPhone && 'Revisa el número: un celular tiene 10 dígitos y empieza por 3.'}>
        <input required type="tel" inputMode="tel" autoComplete="off" value={form.celular} onBlur={() => setTouched(true)} onChange={event => setForm({ ...form, celular: event.target.value })} />
      </Field>
      <Field label="Cumpleaños (opcional)"><input type="date" value={form.fechaNacimiento} onChange={event => setForm({ ...form, fechaNacimiento: event.target.value })} /></Field>
      <Field label="Correo (opcional)"><input type="email" autoComplete="off" value={form.correo} onChange={event => setForm({ ...form, correo: event.target.value })} /></Field>
    </div>
  </FormSheet>
}
