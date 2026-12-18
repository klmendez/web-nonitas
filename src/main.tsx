import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import Nonitas from './nonitas/Nonitas'
import './nonitas/nonitas.css'
import './nonitas/catalog.css'
import './nonitas/purchase.css'
import './nonitas/checkout.css'

const root = document.getElementById('root')!
const AdminApp = lazy(() => import('./nonitas/AdminApp'))
const base = import.meta.env.BASE_URL
const appPath = location.pathname.startsWith(base) ? location.pathname.slice(base.length) : ''
const isAdmin = /^admin(?:\/|$)/.test(appPath)
createRoot(root).render(
  <StrictMode>
    {isAdmin ? (
      <Suspense fallback={<p role="status">Cargando administración…</p>}>
        <AdminApp />
      </Suspense>
    ) : <Nonitas />}
  </StrictMode>,
)

// Render and load the first screen during the two-second welcome.
window.setTimeout(
  () => {
    document.getElementById('welcome')?.remove()
    root.removeAttribute('inert')
    root.removeAttribute('aria-hidden')
  },
  Math.max(0, 2000 - performance.now()),
)
