import { lazy, Suspense, useEffect, useState } from 'react'
import { useLocation, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import AdminHome from './AdminHome'
import AdminLayout, { type AdminSection } from './AdminLayout'
import { Skeleton } from './AdminState'

const StaffOrders = lazy(() => import('./StaffOrders'))
const OrderDetail = lazy(() => import('./OrderDetail'))
const RegisterSale = lazy(() => import('./RegisterSale'))
const InventoryAdmin = lazy(() => import('./InventoryAdmin'))

const cashierSections: AdminSection[] = ['inicio', 'registrar-venta', 'pedidos', 'breb', 'inventario']
const shiftSections: AdminSection[] = ['inicio', 'tomar-pedido', 'mesas', 'inventario']

export default function StaffDashboard({ cashier }: { cashier: boolean }) {
  const [identity, setIdentity] = useState<{ role: string; number: number } | null>(null)
  useEffect(() => { void supabase?.rpc('staff_greeting').then(({ data }) => setIdentity(data?.[0] ?? null)) }, [])
  const [params] = useSearchParams()
  const { id } = useParams()
  const back = useLocation().state as { volver?: string } | null
  const available = cashier ? cashierSections : shiftSections
  const requested = (id ? 'pedidos' : params.get('seccion')) as AdminSection
  const section = available.includes(requested) ? requested : 'inicio'
  const detail = cashier && id
  const allowed = available.filter(item => item !== 'tomar-pedido')
  return <AdminLayout accountLabel={cashier ? 'Usuario en caja' : 'Sistema de pedidos'} activeSection={section} allowedSections={allowed} notifications={cashier}
    pageTitle={detail ? 'Detalle del pedido' : undefined} pageDescription={detail ? 'Consulta el pedido y registra su cobro' : undefined}
    back={detail ? '/admin' + (back?.volver || '?seccion=pedidos') : undefined}>
    <Suspense fallback={<Skeleton />}>
      {section === 'inicio' && <AdminHome allowed={allowed} summary={cashier} message={cashier || !identity ? undefined
        : `Usuario ${identity.number} · turno ${identity.role === 'manana' ? 'mañana' : 'tarde'}`} />}
      {section === 'pedidos' && (id ? <OrderDetail key={id} id={id} /> : <StaffOrders />)}
      {section === 'mesas' && <StaffOrders takingOrders />}
      {section === 'inventario' && <InventoryAdmin staff />}
      {(section === 'registrar-venta' || section === 'tomar-pedido') && <RegisterSale key={params.get('mesa') ?? 'general'} staff={!cashier} orderOnly={!cashier} />}
    </Suspense>
  </AdminLayout>
}
