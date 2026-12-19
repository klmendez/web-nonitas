import { useLocation, useNavigate, useParams } from 'react-router-dom'
import AdminLayout from '../../components/admin/AdminLayout'
import OrderDetail from '../../components/admin/OrderDetail'

export default function OrderDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  // La lista envía sus filtros para recuperarlos al volver.
  const state = useLocation().state as { volver?: string } | null
  const back = '/admin' + (state?.volver || '?seccion=pedidos')
  return <AdminLayout accountLabel="Administrador" activeSection="pedidos" pageTitle="Detalle del pedido" pageDescription="Cobros, productos y entrega" back={back}>
    <OrderDetail key={id} id={id} admin onRemoved={() => navigate(back, { replace: true })} />
  </AdminLayout>
}
