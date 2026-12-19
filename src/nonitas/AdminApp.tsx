import { lazy, Suspense, useEffect } from 'react'
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useBlocker } from 'react-router-dom'
import AdminAuth from '../components/AdminAuth'
import PageErrorBoundary from '../components/PageErrorBoundary'
import { SectionFailed, Skeleton } from '../components/admin/AdminState'
import AdminFeedback from '../components/admin/ui/AdminFeedback'
import { discardChanges, hasUnsavedChanges } from '../components/admin/useUnsavedChanges'
import AdminDashboard from '../pages/AdminDashboard'
import '../index.css'
import './admin.css'

const OrderDetailPage = lazy(() => import('../pages/admin/OrderDetailPage'))

const place = ['seccion', 'mesa', 'agregar']
const placeOf = ({ pathname, search }: { pathname: string; search: string }) => {
  const params = new URLSearchParams(search)
  return [pathname, ...place.map(name => params.get(name))].join('|')
}

function AdminRoot() {
  // Cambiar filtros no cierra ningún formulario; solo se protege el cambio de sección.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => placeOf(currentLocation) !== placeOf(nextLocation) && hasUnsavedChanges())
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    void discardChanges().then(accepted => accepted ? blocker.proceed() : blocker.reset())
  }, [blocker])
  return <div className="nonitas-admin">
    <PageErrorBoundary fallback={<SectionFailed />}><AdminAuth><Suspense fallback={<Skeleton />}><Outlet /></Suspense></AdminAuth></PageErrorBoundary>
    <AdminFeedback />
  </div>
}

const router = createBrowserRouter([{
  element: <AdminRoot />,
  children: [
    { path: '/admin', element: <AdminDashboard /> },
    { path: '/admin/pedido/:id', element: <OrderDetailPage /> },
    { path: '*', element: <Navigate to="/admin" replace /> },
  ],
}], { basename: import.meta.env.BASE_URL })

export default function AdminApp() {
  return <RouterProvider router={router} />
}
