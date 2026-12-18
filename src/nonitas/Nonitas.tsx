import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Heart,
  LockKeyhole,
  Menu as MenuIcon,
  X,
  House,
  BookOpen,
  MapPin,
  ShoppingBag,
  Star,
  Store,
} from 'lucide-react'
import { FaInstagram, FaTiktok, FaWhatsapp } from 'react-icons/fa'
import Catalog from './Catalog'
import { money, products, type Product } from './menu'
import { cartTotal, loadCart, saveCart, type ItemDetails } from './cart'
import Order from './Order'
import Checkout from './Checkout'
import { emptyCustomer } from './checkoutData'
import { isSupabaseConfigured } from '../lib/supabase'
import { deliveryZones } from './delivery'
import { loadStore } from './store'
import { sitePath } from '../lib/sitePath'

const instagram = 'https://www.instagram.com/nonitas.panda/'
const whatsapp = 'https://wa.me/573178088786'
const tiktok = 'https://www.tiktok.com/@nonitas.panda'
const address = 'Calle 6A #17-70'
const map = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${address}, Popayán, Cauca`)}`
const Reviews = lazy(() => import('../pages/Resenas'))
const screens = {
  inicio: 'Inicio',
  carta: 'Nuestra carta',
  pedido: 'Mi pedido',
  finalizar: 'Datos del pedido',
  ubicacion: 'Ubicación',
  resenas: 'Reseñas',
  redes: 'Redes',
  admin: 'Acceso del equipo',
}
type Screen = keyof typeof screens
function currentScreen(): Screen {
  const hash = location.hash.slice(1)
  return Object.hasOwn(screens, hash) ? (hash as Screen) : 'inicio'
}
function Header({ screen, count }: { screen: Screen; count: number }) {
  const drawer = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  useLayoutEffect(() => {
    if (!open) return
    const el = drawer.current!
    const opener = trigger.current
    const openedAt = location.hash
    const desktop = matchMedia('(min-width: 47.5rem)')
    function close() {
      setOpen(false)
    }
    window.addEventListener('hashchange', close)
    desktop.addEventListener('change', close)
    const oldOverflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    el.showModal()
    return () => {
      el.close()
      document.documentElement.style.overflow = oldOverflow
      if (!desktop.matches && openedAt === location.hash) {
        opener?.focus({ preventScroll: true })
      }
      window.removeEventListener('hashchange', close)
      desktop.removeEventListener('change', close)
    }
  }, [open])
  useLayoutEffect(() => {
    let frame = 0
    function resize() {
      frame = 0
      document.documentElement.style.setProperty(
        '--shrink',
        Math.min(1, Math.max(0, window.scrollY / 110)).toString(),
      )
    }
    function scroll() {
      if (!frame) frame = requestAnimationFrame(resize)
    }
    resize()
    window.addEventListener('scroll', scroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', scroll)
    }
  }, [])
  return (
    <header className="top">
      <div className="wrap bar">
        <button
          className="hamburger"
          ref={trigger}
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-label="Abrir menú"
          aria-expanded={open}
          aria-controls="navigation"
        >
          <MenuIcon size={25} />
        </button>
        <a className="brand" href="#inicio" aria-label="Nonitas Panda, inicio">
          <img className="logo" alt="" src="./nonitas/logo.webp" />
          <span>
            Nonitas <b>Panda</b>
          </span>
        </a>
        <nav aria-label="Principal">
          <a
            href="#inicio"
            aria-current={screen === 'inicio' ? 'page' : undefined}
          >
            Inicio
          </a>
          <a
            href="#carta"
            aria-current={screen === 'carta' ? 'page' : undefined}
          >
            Carta
          </a>
        </nav>
        <a
          className="bag"
          href="#pedido"
          aria-current={screen === 'pedido' ? 'page' : undefined}
          aria-label={`Mi pedido, ${count} productos`}
        >
          <ShoppingBag size={19} />
          <span>Mi pedido</span>
          <b>{count}</b>
        </a>
        <a
          className="mobile-menu-link"
          href="#carta"
          aria-current={screen === 'carta' ? 'page' : undefined}
        >
          Carta
        </a>
      </div>
      <dialog
        id="navigation"
        className="drawer"
        ref={drawer}
        aria-label="Menú principal"
        onCancel={(event) => {
          event.preventDefault()
          setOpen(false)
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false)
        }}
      >
        <div className="drawer-body">
          <div className="drawer-head">
            Nonitas Panda
            <button aria-label="Cerrar menú" onClick={() => setOpen(false)}>
              <X />
            </button>
          </div>
          <nav aria-label="Navegación móvil">
            {([
              ['inicio', House], ['carta', BookOpen], ['pedido', ShoppingBag],
              ['ubicacion', MapPin], ['resenas', Star], ['redes', FaInstagram],
            ] as const).map(([id, Icon]) => {
              return (
                <a
                  key={id}
                  href={'#' + id}
                  aria-current={screen === id ? 'page' : undefined}
                  onClick={() => {
                    setOpen(false)
                    if (id === screen) window.scrollTo(0, 0)
                  }}
                >
                  <Icon />
                  {screens[id]}
                  {id === 'pedido' && <b>{count}</b>}
                </a>
              )
            })}
            <a
              href={whatsapp}
              target="_blank"
              rel="noreferrer"
              onClick={() => setOpen(false)}
            >
              <FaWhatsapp />
              WhatsApp
            </a>
          </nav>
          <a className="staff" href={sitePath('admin/')} onClick={() => setOpen(false)}>
            <LockKeyhole size={18} />
            Acceso del equipo
          </a>
        </div>
      </dialog>
    </header>
  )
}

function Home() {
  return (
    <section className="home wrap">
      <div className="portrait">
        <img
          fetchPriority="high"
          src="./nonitas/portada-600.webp"
          srcSet="./nonitas/portada-600.webp 600w, ./nonitas/portada-1200.webp 1200w"
          sizes="(min-width: 760px) min(46vw, 550px), min(82vw, 400px)"
          width="1200"
          height="960"
          alt="Vaso de fresas con crema, torta y chocolate de Nonitas"
        />
        <svg
          aria-hidden="true"
          className="rays"
          viewBox="0 0 80 80"
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          strokeLinecap="round"
        >
          <path d="M40 40 13 17M53 30 47 5M30 57 5 54" />
        </svg>
        <svg
          aria-hidden="true"
          className="doodle"
          viewBox="0 0 80 80"
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinejoin="round"
        >
          <path d="M29 68C-18 6 27 0 35 34 56-20 105 12 29 68Z" />
        </svg>
      </div>
      <div className="intro">
        <div className="eyebrow">
          <Heart size={16} fill="currentColor" /> Hecho con amor
        </div>
        <h1>
          Un antojito
          <br />
          <em>para sonreír</em>
        </h1>
        <p>
          Donitas, fresas con crema y más postres para compartir o disfrutar a
          tu manera.
        </p>
        <nav className="bubbles" aria-label="Accesos rápidos">
          <a href="#carta" className="bubble bubble-carta">
            <span className="bubble-art" aria-hidden="true">
              <img src={sitePath('nonitas/carta/donitas-256.webp')} alt="" width="256" height="256" />
            </span>
            Carta
          </a>
          <a href="#pedido" className="bubble bubble-pedido">
            <span className="bubble-art" aria-hidden="true">
              <ShoppingBag />
            </span>
            Mi pedido
          </a>
          <a href="#ubicacion" className="bubble bubble-ubicacion">
            <span className="bubble-art" aria-hidden="true"><MapPin /></span>
            Ubicación
          </a>
          <a href="#resenas" className="bubble bubble-resenas">
            <span className="bubble-art" aria-hidden="true"><Star /></span>
            Reseñas
          </a>
          <a href={whatsapp} className="bubble bubble-whatsapp" target="_blank" rel="noreferrer">
            <span className="bubble-art" aria-hidden="true">
              <FaWhatsapp />
            </span>
            WhatsApp
          </a>
          <a href="#redes" className="bubble bubble-redes">
            <span className="bubble-art" aria-hidden="true">
              <FaInstagram />
              <FaTiktok className="bubble-social-mark" />
            </span>
            Redes
          </a>
        </nav>
      </div>
    </section>
  )
}

function Visit({ screen }: { screen: 'ubicacion' | 'redes' }) {
  const locationPage = screen === 'ubicacion'
  return (
    <section className="wrap shop-info">
      <a className="shop-back" href="#inicio"><ArrowRight size={17} aria-hidden="true" /> Inicio</a>
      <div className="shop-info-layout">
        <div className="shop-info-photo">
          <img src={sitePath('nonitas/carta/fresas-medianas.webp')} width="480" height="408" alt="Fresas con crema y toppings de Nonitas Panda" />
        </div>
        <div>
          <h1>{locationPage ? 'Encuéntranos' : 'Nonitas en redes'}</h1>
          {locationPage ? (
            <>
              <address><MapPin size={21} aria-hidden="true" /><span><strong>{address}</strong><br />La Esmeralda, Popayán, Cauca</span></address>
              <div className="shop-actions">
                <a className="primary" href={map} target="_blank" rel="noreferrer">Cómo llegar <ArrowRight size={17} aria-hidden="true" /></a>
                <a className="secondary" href={whatsapp} target="_blank" rel="noreferrer"><FaWhatsapp aria-hidden="true" /> Consultar horario</a>
              </div>
            </>
          ) : (
            <div className="shop-social">
              <a href={instagram} target="_blank" rel="noreferrer"><FaInstagram aria-hidden="true" /><span><strong>Instagram</strong><small>@nonitas.panda</small></span><ArrowRight size={18} aria-hidden="true" /></a>
              <a href={tiktok} target="_blank" rel="noreferrer"><FaTiktok aria-hidden="true" /><span><strong>TikTok</strong><small>@nonitas.panda</small></span><ArrowRight size={18} aria-hidden="true" /></a>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

export default function Nonitas() {
  const [screen, setScreen] = useState(currentScreen)
  const menuPosition = useRef(0)
  const [initial, setInitial] = useState(() => isSupabaseConfigured ? loadCart([]) : loadCart())
  const [store, setStore] = useState<{ products: Product[]; zones: typeof deliveryZones } | null>(
    isSupabaseConfigured ? null : { products, zones: deliveryZones },
  )
  const [storeError, setStoreError] = useState(false)
  const [cart, setCart] = useState(initial.items)
  const [notes, setNotes] = useState(initial.notes)
  const [customer, setCustomer] = useState(emptyCustomer)
  const main = useRef<HTMLElement>(null)
  const count = cart.reduce((n, x) => n + x.qty, 0)
  useEffect(() => {
    if (!isSupabaseConfigured) return
    let active = true
    loadStore().then((data) => {
      if (!active) return
      const saved = loadCart(data.products)
      setInitial(saved)
      setCart(saved.items)
      setNotes(saved.notes)
      setStore(data)
    }).catch(() => { if (active) setStoreError(true) })
    return () => { active = false }
  }, [])
  useEffect(() => {
    function sync() {
      setScreen(currentScreen())
    }
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  useLayoutEffect(() => {
    document.title = screens[screen] + ' | Nonitas Panda'
    if (screen !== 'carta') window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [screen])
  useEffect(() => {
    if (store) saveCart(cart, notes)
  }, [cart, notes, store])
  const subtotal = cartTotal(cart)
  const hasBar = screen === 'carta' || screen === 'inicio'
  function add(product: Product, units: ItemDetails[]) {
    const lines = units.map((details) => ({
      id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
      product,
      ...details,
    }))
    setCart((items) => [...items, ...lines])
  }
  return (
    <>
      <a
        className="skip"
        href="#contenido"
        onClick={(e) => {
          e.preventDefault()
          main.current?.focus()
        }}
      >
        Saltar al contenido
      </a>
      <Header screen={screen} count={count} />
      <main ref={main} id="contenido" data-screen={screen} tabIndex={-1}>
        {screen === 'inicio' && <Home />}
        {!store && (screen === 'carta' || screen === 'pedido' || screen === 'finalizar') && (
          <section className="empty wrap" role="status">
            <h1>{storeError ? 'La carta no está disponible' : 'Cargando la carta…'}</h1>
            {storeError && <button className="primary" onClick={() => location.reload()}>Volver a intentar</button>}
          </section>
        )}
        {store && screen === 'carta' && (
          <Catalog onAdd={add} position={menuPosition} subtotal={subtotal} products={store.products} />
        )}
        {store && screen === 'pedido' && (
          <Order
            {...{ cart, setCart, notes, setNotes, subtotal }}
            onAdd={add}
            revision={initial.notice}
          />
        )}
        {store && screen === 'finalizar' && (
          <Checkout {...{ cart, notes, whatsapp, customer, setCustomer }} zones={store.zones} />
        )}
        {screen === 'resenas' && <Suspense fallback={<p className="wrap" role="status">Cargando reseñas…</p>}><Reviews /></Suspense>}
        {(screen === 'ubicacion' || screen === 'redes') && <Visit screen={screen} />}
        {screen === 'admin' && (
          <section className="empty wrap">
            <LockKeyhole />
            <h1>Acceso del equipo</h1>
            <a className="primary" href={sitePath('admin/')}>
              Ir a administración <ArrowRight />
            </a>
          </section>
        )}
      </main>
      {hasBar && (
        <aside className="order-dock" aria-label="Resumen del pedido">
          <div className="wrap dock-inner">
            <span key={count} className="dock-icon">
              <ShoppingBag size={21} />
            </span>
            <div className="dock-copy" aria-live="polite">
              <b>Mi pedido</b>
              <span>
                {count
                  ? `${count} ${count === 1 ? 'producto' : 'productos'} · ${money(subtotal)}`
                  : 'Vacío · $0'}
              </span>
            </div>
            <a className="primary" href="#pedido">
              Ver pedido <ArrowRight size={16} />
            </a>
          </div>
        </aside>
      )}
      <footer>
        <div className="wrap foot">
          <a href="#ubicacion"><MapPin /> Ubicación</a>
          <a href="#redes"><FaInstagram /> Redes</a>
          <a href={whatsapp} target="_blank" rel="noreferrer">
            <FaWhatsapp /> 317 808 8786
          </a>
          <a href="#resenas">Reseñas</a>
          <a href={sitePath('admin/')}>
            <Store /> Acceso del equipo
          </a>
        </div>
      </footer>
    </>
  )
}
