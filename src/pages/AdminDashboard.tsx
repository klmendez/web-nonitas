import { lazy, Suspense, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import AdminHome from '../components/admin/AdminHome'
import AdminLayout from '../components/admin/AdminLayout'
import { Skeleton } from '../components/admin/AdminState'
import { sidebarSection } from '../components/admin/sidebar'
import { notify } from '../components/admin/ui/feedback'
import type { PedidoFirestore } from '../types/order'

const StaffOrders = lazy(() => import('../components/admin/StaffOrders'))
const OrderEditModal = lazy(() => import('../components/admin/OrderEditModal'))
const RegisterSale = lazy(() => import('../components/admin/RegisterSale'))
const CatalogAdmin = lazy(() => import('../components/admin/CatalogAdmin'))
const InventoryAdmin = lazy(() => import('../components/admin/InventoryAdmin'))
const PromotionsAdmin = lazy(() => import('../components/admin/PromotionsAdmin'))
const ClientsAdmin = lazy(() => import('../components/admin/ClientsAdmin'))
const BirthdaysAdmin = lazy(() => import('../components/admin/ClientsAdmin').then(module => ({ default: module.BirthdaysAdmin })))
const ReviewsAdmin = lazy(() => import('../components/admin/ReviewsAdmin'))
const StatisticsAdmin = lazy(() => import('../components/admin/StatisticsAdmin'))
const StaffInvite = lazy(() => import('../components/admin/StaffInvite'))

export default function AdminDashboard() {
  const [params] = useSearchParams()
  const section = sidebarSection(params.get('seccion'))
  const [editing, setEditing] = useState<(PedidoFirestore & { id: string }) | null>(null)
  // Cada mesa o cuenta empieza una venta nueva.
  const saleKey = [section, params.get('mesa'), params.get('agregar')].join('|')
  return <AdminLayout accountLabel="Administrador" activeSection={section}>
    <Suspense fallback={<Skeleton />}>
      {section === 'inicio' && <AdminHome summary />}
      {(section === 'pedidos' || section === 'mesas') && <StaffOrders key="pedidos" tablesFirst={section === 'mesas'} admin={{ edit: setEditing }} />}
      {section === 'registrar-venta' && <RegisterSale key={saleKey} />}
      {section === 'tomar-pedido' && <RegisterSale orderOnly key={saleKey} />}
      {section === 'productos' && <CatalogAdmin />}
      {section === 'inventario' && <InventoryAdmin />}
      {section === 'promociones' && <PromotionsAdmin />}
      {section === 'clientes' && <ClientsAdmin />}
      {section === 'cumpleanos' && <BirthdaysAdmin />}
      {section === 'resenas' && <ReviewsAdmin />}
      {section === 'estadisticas' && <StatisticsAdmin />}
      {section === 'usuarios' && <StaffInvite />}
      {editing && <OrderEditModal key={editing.id} order={editing} onClose={() => setEditing(null)} onSave={() => notify('Pedido actualizado.')} />}
    </Suspense>
  </AdminLayout>
}
