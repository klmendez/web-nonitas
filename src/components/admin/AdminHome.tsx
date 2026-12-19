import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { sitePath } from '../../lib/sitePath'
import { supabase } from '../../lib/supabase'
import { OrderService } from '../../services/orderService'
import type { AdminSection } from './AdminLayout'
import { visibleGroups } from './sidebar'
import './AdminHome.css'

const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' })
const dateLabel = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', weekday: 'long', day: 'numeric', month: 'long' })
const details: Partial<Record<AdminSection, string>> = {
  'registrar-venta': 'Agrega postres y registra el cobro.',
  pedidos: 'Web, para llevar y en el local.',
  mesas: 'Elige una mesa para tomar el pedido.',
  inventario: 'Consulta existencias y registra entradas.',
}

function useSummary(enabled: boolean) {
  const [counts, setCounts] = useState<{ sales: number; pending: number; alerts: number }>()
  const [error, setError] = useState(false)
  useEffect(() => {
    if (!enabled) return
    let active = true
    let loading = false
    async function stockAlerts() {
      let alerts = 0
      for (let start = 0; ; start += 500) {
        const result = await supabase!.from('inventory_items').select('quantity,minimum_quantity').eq('stock_tracked', true).is('deleted_at', null).order('id').range(start, start + 499)
        if (result.error) throw result.error
        alerts += result.data.filter(item => Number(item.quantity) <= Number(item.minimum_quantity)).length
        if (result.data.length < 500) return alerts
      }
    }
    async function refresh() {
      if (!supabase || loading) return
      loading = true
      try {
        const [orders, alerts] = await Promise.all([OrderService.getOrders(), stockAlerts()])
        if (!active) return
        const today = dayKey.format(new Date())
        const open = orders.filter(order => order.estado !== 'cancelado')
        setCounts({
          sales: open.filter(order => dayKey.format(order.createdAt.toDate()) === today && (order.paidTotal ?? 0) >= order.total).length,
          pending: open.filter(order => (order.paidTotal ?? 0) < order.total).length,
          alerts,
        })
        setError(false)
      } catch {
        if (active) setError(true)
      } finally { loading = false }
    }
    void refresh()
    const timer = window.setInterval(refresh, 60000)
    return () => { active = false; window.clearInterval(timer) }
  }, [enabled])
  return { counts, error }
}

/** Inicio común: acciones frecuentes, resumen del día y accesos según el rol. */
export default function AdminHome({ allowed, summary = false, message }: { allowed?: AdminSection[]; summary?: boolean; message?: string }) {
  const { counts, error } = useSummary(summary)
  const links = visibleGroups(allowed).flatMap(group => [...group.items]).filter(item => item.id !== 'inicio')
  const daily = links.filter(item => details[item.id])
  const others = links.filter(item => !details[item.id])
  const stats: [label: string, value: number | undefined, to: string][] = [
    ['Ventas pagadas hoy', counts?.sales, '/admin?seccion=pedidos&periodo=dia&filtro=Pagados'],
    ['Pedidos por cobrar', counts?.pending, '/admin?seccion=pedidos&periodo=todos&filtro=Pendientes'],
    ['Alertas de inventario', counts?.alerts, '/admin?seccion=inventario&estado=Por+reponer'],
  ]
  return <div className="home">
    <section className="home-welcome">
      <div><h2>Nonitas Panda</h2><p>{message ?? dateLabel.format(new Date())}</p></div>
      <img src={sitePath('nonitas/carta/fresas-medianas.webp')} alt="" />
    </section>
    <nav className="home-actions" aria-label="Operación diaria">{daily.map(({ id, label, icon: Icon }) => <Link key={id} to={'/admin?seccion=' + id}>
      <Icon size={24} aria-hidden /><span><strong>{label}</strong><small>{details[id]}</small></span><ChevronRight size={19} aria-hidden />
    </Link>)}</nav>
    {summary && <section aria-label="Resumen del día">
      <div className="home-stats">{stats.map(([label, value, to]) => <Link key={label} to={to}><span>{label}</span><strong>{value ?? '—'}</strong></Link>)}</div>
      {error && <p role="status" className="panel-note">No se pudo actualizar el resumen. Se reintentará en un minuto.</p>}
    </section>}
    {others.length > 0 && <section>
      <h3 className="panel-title">Más secciones</h3>
      <nav className="home-links" aria-label="Más secciones">{others.map(({ id, label, icon: Icon }) => <Link key={id} to={'/admin?seccion=' + id}><Icon size={20} aria-hidden />{label}</Link>)}</nav>
    </section>}
  </div>
}
