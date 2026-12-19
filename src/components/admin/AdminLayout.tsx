import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronLeft, ChevronRight, CircleUserRound, KeyRound, LogOut, Maximize, Menu, Minimize, Store, WifiOff } from 'lucide-react'
import { useMedia } from '../../hooks/useMedia'
import { sitePath } from '../../lib/sitePath'
import { supabase } from '../../lib/supabase'
import PageErrorBoundary from '../PageErrorBoundary'
import AdminDialog from './AdminDialog'
import AdminNotifications from './AdminNotifications'
import AkoraCredit, { AkoraBar } from '../AkoraCredit'
import BrebNotices from './BrebNotices'
import ChangePassword from './ChangePassword'
import { SectionFailed } from './AdminState'
import { dock, visibleGroups } from './sidebar'
import { notify } from './ui/feedback'
import { canLeave } from './useUnsavedChanges'

export type AdminSection = 'inicio' | 'mesas' | 'tomar-pedido' | 'inventario' | 'registrar-venta' | 'pedidos' | 'clientes'
  | 'cumpleanos' | 'estadisticas' | 'productos' | 'promociones' | 'resenas' | 'usuarios' | 'breb'

type Props = {
  accountLabel: string
  activeSection: AdminSection
  /** Secciones permitidas al personal; sin valor, acceso de administración. */
  allowedSections?: AdminSection[]
  notifications?: boolean
  pageTitle?: string
  pageDescription?: string
  back?: string
  children: ReactNode
}

type FullscreenDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void }
type FullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }

const pages: Record<AdminSection, [title: string, description: string]> = {
  inicio: ['Inicio', 'Accesos y resumen del día'],
  'registrar-venta': ['Registrar venta', 'Elige los productos y registra el cobro'],
  'tomar-pedido': ['Tomar pedido', 'Deja el pedido listo para cobrar en caja'],
  pedidos: ['Pedidos', 'Pedidos de la web, para llevar y en el local'],
  mesas: ['Pedidos por mesas', 'Elige una mesa para tomar o ampliar un pedido'],
  breb: ['Avisos Bre-B', 'Transferencias recibidas por correo'],
  productos: ['Productos', 'Carta, precios, fotos y presentaciones'],
  inventario: ['Inventario', 'Existencias, entradas y salidas'],
  promociones: ['Promociones', 'Descuentos automáticos y cupones'],
  clientes: ['Clientes', 'Contactos, compras y notas'],
  cumpleanos: ['Cumpleaños', 'Fechas especiales de tus clientes'],
  resenas: ['Reseñas', 'Opiniones por aprobar y publicadas'],
  estadisticas: ['Estadísticas', 'Ventas, cobros y productos por periodo'],
  usuarios: ['Usuarios', 'Accesos del personal de caja y turnos'],
}

function useFullscreen() {
  const [fullscreen, setFullscreen] = useState(false)
  useEffect(() => {
    const doc = document as FullscreenDocument
    const sync = () => setFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement))
    sync()
    doc.addEventListener('fullscreenchange', sync)
    doc.addEventListener('webkitfullscreenchange', sync)
    return () => {
      doc.removeEventListener('fullscreenchange', sync)
      doc.removeEventListener('webkitfullscreenchange', sync)
    }
  }, [])
  const toggle = async () => {
    const doc = document as FullscreenDocument
    const root = doc.documentElement as FullscreenElement
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) await (doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.())
      else if (root.requestFullscreen) await root.requestFullscreen()
      else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen()
      else notify('Tu navegador no permite la pantalla completa en esta página.', 'error')
    } catch {
      notify('No se pudo cambiar a pantalla completa.', 'error')
    }
  }
  return [fullscreen, toggle] as const
}

function useOffline() {
  const [offline, setOffline] = useState(!navigator.onLine)
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return offline
}

export default function AdminLayout({ accountLabel, activeSection, allowedSections, notifications = !allowedSections, pageTitle, pageDescription, back, children }: Props) {
  const navigate = useNavigate()
  const desktop = useMedia('(min-width: 1024px)')
  const offline = useOffline()
  const [fullscreen, toggleFullscreen] = useFullscreen()
  const [menu, setMenu] = useState<'cuenta' | 'mas' | 'clave' | null>(null)
  const [email, setEmail] = useState('')
  const [compact, setCompact] = useState(() => {
    try { return localStorage.getItem('avena-sidebar-compact') === 'true' } catch { return false }
  })
  const header = useRef<HTMLElement>(null)
  const groups = visibleGroups(allowedSections)
  const links = groups.flatMap(group => [...group.items])
  const shortcuts = links.filter(item => dock.includes(item.id))
  const has = (section: AdminSection) => links.some(item => item.id === section)
  // «Mesas» y «Tomar pedido» pertenecen a Pedidos cuando esa sección está disponible.
  const current = (activeSection === 'mesas' || activeSection === 'tomar-pedido') ? (has('pedidos') ? 'pedidos' : 'mesas') : activeSection
  const [title, description] = pages[activeSection]

  useEffect(() => { void supabase?.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? '')) }, [])
  useEffect(() => {
    const element = header.current
    if (!element) return
    const observer = new ResizeObserver(() => element.parentElement?.style.setProperty('--admin-header-height', element.offsetHeight + 'px'))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    document.title = (pageTitle ?? title) + ' · Nonitas Panda'
    window.scrollTo({ top: 0, behavior: 'instant' })
    document.getElementById('admin-content')?.focus({ preventScroll: true })
  }, [activeSection, pageTitle, title])

  const go = (section: AdminSection) => {
    setMenu(null)
    navigate('/admin?seccion=' + section)
  }
  const toggleSidebar = () => {
    setCompact(!compact)
    try { localStorage.setItem('avena-sidebar-compact', String(!compact)) } catch { /* La preferencia sigue activa en esta vista. */ }
  }
  const signOut = async () => {
    setMenu(null)
    if (await canLeave()) void supabase?.auth.signOut()
  }
  const account = <>
    <button type="button" onClick={() => { setMenu(null); void toggleFullscreen() }}>
      {fullscreen ? <Minimize size={19} aria-hidden /> : <Maximize size={19} aria-hidden />}{fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
    </button>
    {!allowedSections && <button type="button" onClick={() => setMenu('clave')}><KeyRound size={19} aria-hidden />Cambiar contraseña</button>}
    <button type="button" onClick={() => void signOut()}><LogOut size={19} aria-hidden />Cerrar sesión</button>
  </>

  return <div className="panel-shell" data-collapsed={desktop && compact ? true : undefined}>
    <a href="#admin-content" className="panel-skip">Saltar al contenido</a>
    {desktop && <aside className="panel-sidebar" aria-label="Menú de administración">
      <div className="panel-brand">
        <Link reloadDocument to="/" title="Ver el sitio"><img src={sitePath('nonitas/logo.webp')} alt="Nonitas Panda" />{!compact && <span><b>Nonitas Panda</b><small>Administración</small></span>}</Link>
        <button type="button" className="panel-icon" onClick={toggleSidebar} aria-expanded={!compact} aria-label={compact ? 'Expandir menú' : 'Comprimir menú'} title={compact ? 'Expandir menú' : 'Comprimir menú'}>
          {compact ? <ChevronRight size={19} /> : <ChevronLeft size={19} />}
        </button>
      </div>
      <nav className="panel-nav" aria-label="Secciones">
        {groups.map(group => <div key={group.label}>
          <h2>{group.label}</h2>
          {group.items.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-current={current === id ? 'page' : undefined}
            aria-label={label} title={compact ? label : undefined} onClick={() => go(id)}><Icon size={19} aria-hidden />{!compact && label}</button>)}
        </div>)}
      </nav>
      <div className="panel-side-foot">
        <Link reloadDocument to="/" aria-label="Ver sitio" title={compact ? 'Ver sitio' : undefined}><Store size={18} aria-hidden />{!compact && 'Ver sitio'}</Link>
        <AkoraCredit compact={compact} />
      </div>
    </aside>}
    <div className="panel-main admin-main">
      <header ref={header} className="admin-page-header">
        <div>
          {back && <Link className="panel-icon panel-back" to={back} aria-label="Volver"><ArrowLeft size={21} /></Link>}
          <div><h1>{pageTitle ?? title}</h1><p>{pageDescription ?? description}</p></div>
        </div>
        <div>
          {notifications && <AdminNotifications onNavigate={go} />}
          {desktop && <div className="panel-bell" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setMenu(null) }}
            onKeyDown={event => { if (event.key === 'Escape') setMenu(null) }}>
            <button type="button" className="panel-icon" aria-label={'Cuenta: ' + accountLabel} aria-expanded={menu === 'cuenta'} onClick={() => setMenu(menu === 'cuenta' ? null : 'cuenta')}><CircleUserRound size={23} /></button>
            {menu === 'cuenta' && <div className="panel-popover panel-account" tabIndex={-1}><p><strong>{accountLabel}</strong>{email}</p>{account}</div>}
          </div>}
        </div>
      </header>
      {offline && <p role="alert" className="panel-offline"><WifiOff size={18} aria-hidden />Sin conexión. Los cambios no se guardarán hasta recuperarla.</p>}
      <main tabIndex={-1} id="admin-content" className="admin-content">
        {(!allowedSections || allowedSections.includes('breb')) && <BrebNotices showHistory={activeSection === 'breb'} />}
        <PageErrorBoundary key={activeSection + (pageTitle ?? '')} fallback={<SectionFailed />}>{children}</PageErrorBoundary>
      </main>
      {!desktop && <nav className="panel-dock" aria-label="Accesos rápidos">
        {shortcuts.map(({ id, short, icon: Icon }) => <button type="button" key={id} aria-current={current === id ? 'page' : undefined} onClick={() => go(id)}>
          <span><Icon size={21} aria-hidden /></span>{short}
        </button>)}
        <button type="button" aria-haspopup="dialog" aria-expanded={menu === 'mas'} aria-current={shortcuts.some(item => item.id === current) ? undefined : 'true'} onClick={() => setMenu('mas')}>
          <span><Menu size={21} aria-hidden /></span>Más
        </button>
      </nav>}
    </div>
    {menu === 'mas' && <AdminDialog title="Más opciones" variant="center" close={() => setMenu(null)}>
      <div className="panel-more">
        {groups.map(group => ({ ...group, items: group.items.filter(item => !dock.includes(item.id)) })).filter(group => group.items.length).map(group => [
          <h2 key={group.label}>{group.label}</h2>,
          ...group.items.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-current={current === id ? 'page' : undefined} onClick={() => go(id)}><Icon size={20} aria-hidden />{label}</button>),
        ])}
        <h2>{accountLabel}{email && ' · ' + email}</h2>
        <Link reloadDocument to="/"><Store size={19} aria-hidden />Ver sitio</Link>
        {account}
      </div>
    </AdminDialog>}
    {menu === 'clave' && <ChangePassword close={() => setMenu(null)} />}
    {!desktop && <AkoraBar />}
  </div>
}
