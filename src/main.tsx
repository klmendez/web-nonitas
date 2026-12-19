import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './nonitas/base.css'

const root = document.getElementById('root')!
const base = import.meta.env.BASE_URL
const appPath = location.pathname.startsWith(base) ? location.pathname.slice(base.length) : ''
const isAdmin = /^admin(?:\/|$)/.test(appPath)
// Una carga por aplicación: con ambas en la misma función, Vite solo enlaza los estilos de una al compilar.
const App = isAdmin ? lazy(() => import('./nonitas/AdminApp')) : lazy(() => import('./nonitas/Tienda'))
createRoot(root).render(
  <StrictMode>
    <Suspense fallback={isAdmin ? <p role="status">Cargando administración…</p> : null}>
      <App />
    </Suspense>
  </StrictMode>,
)

// Render and load the first screen during the two-second welcome.
window.setTimeout(
  () => {
    document.getElementById('welcome')?.remove()
    root.removeAttribute('inert')
    root.removeAttribute('aria-hidden')
  },
  isAdmin ? 0 : Math.max(0, 2000 - performance.now()),
)
