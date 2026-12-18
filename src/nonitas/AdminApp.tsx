import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AdminAuth from '../components/AdminAuth'
import PageErrorBoundary from '../components/PageErrorBoundary'
import AdminDashboard from '../pages/AdminDashboard'
import OrderDetailPage from '../pages/admin/OrderDetailPage'
import '../index.css'
import './admin.css'

export default function AdminApp() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <div className="nonitas-admin min-h-dvh">
        <PageErrorBoundary>
          <Routes>
            <Route path="/admin" element={<AdminAuth><AdminDashboard /></AdminAuth>} />
            <Route path="/admin/pedido/:id" element={<AdminAuth><OrderDetailPage /></AdminAuth>} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </PageErrorBoundary>
      </div>
    </BrowserRouter>
  )
}
