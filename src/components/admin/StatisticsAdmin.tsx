import { useEffect, useState, type CSSProperties } from 'react'
import { RefreshCw } from 'lucide-react'
import { bogotaToday, periodDates, type AdminPeriod } from '../../lib/adminPeriods'
import { cop } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import { ErrorState, Skeleton } from './AdminState'
import { Segmented } from './ui/controls'
import { useViewParams } from './ui/useViewParams'

type Statistics = { orders: number; active_orders: number; cancelled: number; order_total: number; outstanding: number; collected: number; refunded: number; cash: number; transfer: number; customers: number; prospects: number; reservations: number; products: { name: string; quantity: number }[]; services: { name: string; count: number }[] }
const serviceNames: Record<string, string> = { local: 'En el local', llevar: 'Para llevar', domicilio: 'Domicilio' }
const day = new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })
function rangeLabel(from: string, until: string) {
  const start = new Date(from + 'T12:00:00Z')
  const end = new Date(until + 'T12:00:00Z')
  end.setUTCDate(end.getUTCDate() - 1)
  return start.getTime() === end.getTime() ? day.format(start) : `${day.format(start)} – ${day.format(end)}`
}

/** Barras de una sola medida: cada una lleva su nombre y su valor escritos. */
function Bars({ rows, empty }: { rows: { label: string; value: number; text: string }[]; empty: string }) {
  const most = Math.max(1, ...rows.map(row => row.value))
  if (!rows.length) return <p className="panel-note mt-2">{empty}</p>
  return <ol className="stat-bars">{rows.map(row => <li key={row.label}>
    <div><span>{row.label}</span><b>{row.text}</b></div>
    <i aria-hidden style={{ '--share': Math.max(0, row.value) / most * 100 + '%' } as CSSProperties} />
  </li>)}</ol>
}

export default function StatisticsAdmin() {
  const { get, set } = useViewParams()
  const period = (['dia', 'semana', 'mes'].includes(get('periodo')) ? get('periodo') : 'mes') as AdminPeriod
  const date = /^\d{4}-\d{2}-\d{2}$/.test(get('fecha')) ? get('fecha') : bogotaToday()
  const [result, setResult] = useState<Statistics | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [revision, setRevision] = useState(0)
  const { from, until } = periodDates(date, period)

  useEffect(() => {
    let active = true
    const load = async () => {
      if (!supabase) {
        setLoading(false)
        setError('No hay conexión con la base de datos.')
        return
      }
      setLoading(true)
      const { data, error: failed } = await supabase.rpc('la_tuba_statistics', { p_from: from, p_until: until })
      if (!active) return
      setResult(failed ? null : data as Statistics)
      setError(failed ? 'No se pudieron cargar las estadísticas. Comprueba tu sesión y vuelve a intentar.' : '')
      setLoading(false)
    }
    void load()
    const timer = window.setInterval(() => void load(), 30000)
    return () => { active = false; window.clearInterval(timer) }
  }, [from, until, revision])

  return <div className="panel-stack">
    <div className="panel-toolbar">
      <Segmented variant="switch" label="Periodo" value={period} change={value => set({ periodo: value })} options={[{ id: 'dia', label: 'Día' }, { id: 'semana', label: 'Semana' }, { id: 'mes', label: 'Mes' }]} />
      <input type="date" aria-label="Fecha de referencia" value={date} onChange={event => { if (event.target.value) set({ fecha: event.target.value }) }} />
      <button type="button" className="panel-icon" aria-label="Actualizar estadísticas" title="Actualizar" disabled={loading} onClick={() => setRevision(value => value + 1)}><RefreshCw size={19} /></button>
      <p className="panel-note">{rangeLabel(from, until)}</p>
    </div>
    {error && <ErrorState retry={() => setRevision(value => value + 1)}>{error}</ErrorState>}
    {!result && !error && <Skeleton label="Cargando estadísticas" />}
    {result && <div className="panel-stack" aria-busy={loading}>
      <dl className="stat-main">
        <div><dt>Cobro neto</dt><dd>{cop(result.collected - result.refunded)}<small>{cop(result.collected)} cobrados{result.refunded > 0 && `, ${cop(result.refunded)} devueltos`}</small></dd></div>
        <div><dt>Valor de pedidos</dt><dd>{cop(result.order_total)}<small>Sin los cancelados</small></dd></div>
        <div><dt>Saldo pendiente</dt><dd>{cop(result.outstanding)}<small>De los pedidos del periodo</small></dd></div>
        <div><dt>Pedidos registrados</dt><dd>{result.orders}<small>{result.cancelled} cancelados</small></dd></div>
      </dl>
      <div className="stat-columns">
        <section className="panel-card"><h3 className="panel-title">Productos más pedidos</h3><p className="panel-note">Unidades en pedidos no cancelados.</p>
          <Bars rows={result.products.map(item => ({ label: item.name, value: item.quantity, text: String(item.quantity) }))} empty="No hay productos pedidos en este periodo." /></section>
        <div className="panel-stack">
          <section className="panel-card"><h3 className="panel-title">Tipo de servicio</h3>
            <Bars rows={result.services.map(item => ({ label: serviceNames[item.name] || item.name, value: item.count, text: `${item.count} ${item.count === 1 ? 'pedido' : 'pedidos'}` }))} empty="No hay pedidos en este periodo." /></section>
          <section className="panel-card"><h3 className="panel-title">Medios de pago</h3><p className="panel-note">Cobros menos devoluciones.</p>
            <Bars rows={[{ label: 'Efectivo', value: result.cash, text: cop(result.cash) }, { label: 'Transferencia', value: result.transfer, text: cop(result.transfer) }]} empty="" /></section>
          <section className="panel-card"><h3 className="panel-title">Contactos</h3><p className="panel-note">Totales actuales, no del periodo.</p>
            <dl className="panel-figures mt-2"><div><dt>Clientes</dt><dd>{result.customers}</dd></div><div><dt>Prospectos</dt><dd>{result.prospects}</dd></div></dl></section>
        </div>
      </div>
      <p className="panel-note">Los cobros cuentan en la fecha en que se registraron, aunque el pedido sea de otro día. Hora de Colombia. Se actualiza cada 30 segundos.</p>
    </div>}
  </div>
}
