import { useEffect, useRef, useState } from 'react';
import { Bell, Volume2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { sitePath } from '../../lib/sitePath';
import { Segmented } from './ui/controls';
import { supabase } from '../../lib/supabase';
import { cop } from '../../lib/format';
import type { AdminSection } from './AdminLayout';

type Notice = { id: string; created_at: string; label: string; detail: string };
type Tab = 'pedidos' | 'inventario';
type Stock = { id: string; name: string; unit: string; quantity: number; minimum_quantity: number };

export default function AdminNotifications({ onNavigate }: { onNavigate: (section: AdminSection) => void }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('pedidos');
  const [orders, setOrders] = useState<Notice[]>([]);
  const [stock, setStock] = useState<Stock[]>([]);
  const [read, setRead] = useState<{ pedidos: string[] }>({ pedidos: [] });
  const [storageKey, setStorageKey] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const previousOrders = useRef<Set<string> | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const soundBuffer = useRef<Promise<AudioBuffer> | null>(null);
  const readRef = useRef(read);
  readRef.current = read;

  const playSound = async () => {
    const context = audio.current;
    if (!context || context.state !== 'running') throw new Error('Sonido no activado');
    try {
      soundBuffer.current ??= fetch(sitePath('audio/notificacion-pedido.mp3')).then(response => {
        if (!response.ok) throw new Error('No se pudo cargar el sonido.');
        return response.arrayBuffer();
      }).then(buffer => context.decodeAudioData(buffer));
      const buffer = await soundBuffer.current;
      if (context.state !== 'running') throw new Error('Sonido no activado');
      const source = context.createBufferSource(); const gain = context.createGain();
      source.buffer = buffer; gain.gain.value = 2;
      source.connect(gain); gain.connect(context.destination); source.start();
    } catch (error) { soundBuffer.current = null; throw error; }
  };
  const enableSound = async () => {
    try { audio.current ??= new AudioContext(); await audio.current.resume(); if (audio.current.state !== 'running') throw new Error('Sonido bloqueado'); await playSound(); setSoundEnabled(true); }
    catch { setSoundEnabled(false); setError('No se pudo activar el sonido en este navegador.'); }
  };

  useEffect(() => {
    const unlock = () => {
      try {
        audio.current ??= new AudioContext();
        void audio.current.resume().then(() => setSoundEnabled(audio.current?.state === 'running')).catch(() => {});
      } catch { /* El botón permite volver a intentarlo. */ }
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const db = supabase;
    let alive = true;
    let key = '';
    let initialized = false;
    let inFlight = false;
    const load = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        if (!key) {
          const { data: session } = await db.auth.getUser();
          if (!session.user) throw new Error('Sesión no disponible');
          key = `avena-cubana-notifications-${session.user.id}`;
          if (alive) setStorageKey(key);
        }
        const [orderResult, stockResult] = await Promise.all([
          db.from('orders').select('id,order_number,total,created_at').eq('business','la_tuba').order('created_at',{ascending:false}).limit(50),
          db.from('inventory_items').select('id,name,unit,quantity,minimum_quantity').is('deleted_at', null).order('name'),
        ]);
        if (orderResult.error || stockResult.error) throw new Error('No se pudieron cargar las notificaciones.');
        if (!alive) return;
        const nextOrders = (orderResult.data ?? []).map(row => ({ id: row.id, created_at: row.created_at, label: `Pedido ${row.order_number}`, detail: cop(row.total) }));
        if (!initialized) {
          try {
            const saved = JSON.parse(localStorage.getItem(key) || 'null');
            const nextRead = saved && Array.isArray(saved.pedidos) ? { pedidos: saved.pedidos } : { pedidos: nextOrders.map(row => row.id) };
            setRead(nextRead); readRef.current = nextRead; localStorage.setItem(key, JSON.stringify(nextRead));
          } catch { const nextRead = { pedidos: nextOrders.map(row => row.id) }; setRead(nextRead); readRef.current = nextRead; }
          initialized = true;
        } else if (previousOrders.current && nextOrders.some(row => !previousOrders.current!.has(row.id))) void playSound().catch(() => { if (alive) setSoundEnabled(false); });
        previousOrders.current = new Set(nextOrders.map(row => row.id));
        setOrders(nextOrders); setStock((stockResult.data ?? []).filter(item => Number(item.quantity) <= Number(item.minimum_quantity)));
        setError(''); setLoading(false);
      } catch { if (alive) { setError('No se pudieron actualizar las notificaciones.'); setLoading(false); } }
      finally { inFlight = false; }
    };
    void load();
    const timer = window.setInterval(() => void load(), 15000);
    const channel = db.channel(`admin-notifications-${crypto.randomUUID()}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, () => void load()).subscribe();
    return () => { alive = false; window.clearInterval(timer); void db.removeChannel(channel); void audio.current?.close(); audio.current = null; soundBuffer.current = null; previousOrders.current = null; };
  }, []);

  const unreadOrders = orders.filter(row => !read.pedidos.includes(row.id)).length;
  const unread = unreadOrders;
  const markRead = (kind: 'pedidos') => {
    const ids = orders.map(row => row.id);
    const next = { ...readRef.current, [kind]: [...new Set([...ids, ...readRef.current[kind]])].slice(0, 300) };
    readRef.current = next; setRead(next);
    try { if (storageKey) localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* La marca se conserva mientras la pestaña esté abierta. */ }
  };
  const go = (section: AdminSection) => { setOpen(false); onNavigate(section); };
  return <div className="panel-bell"
    onKeyDown={event => { if (event.key === 'Escape' && open) { setOpen(false); event.currentTarget.querySelector('button')?.focus(); } }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <button type="button" className="panel-icon" onClick={() => setOpen(value => !value)} aria-label={`Notificaciones: ${unread} sin leer`} aria-expanded={open}>
      <Bell size={21} />{unread > 0 && <span>{unread > 99 ? '99+' : unread}</span>}
    </button>
    {open && <section aria-label="Notificaciones" className="panel-popover" tabIndex={-1}>
      <header><h2 className="panel-title">Notificaciones</h2>
        <button type="button" className="panel-text" onClick={() => void enableSound()}><Volume2 size={17} aria-hidden />{soundEnabled ? 'Probar sonido' : 'Activar sonido'}</button></header>
      <Segmented variant="tabs" label="Tipo de notificación" value={tab} change={setTab} options={[
        { id: 'pedidos', label: 'Pedidos', count: unreadOrders }, { id: 'inventario', label: 'Inventario', count: stock.length },
      ]} />
      {loading && <p role="status" className="panel-note">Cargando…</p>}
      {error && <p role="alert" className="panel-alert" data-kind="error">{error}</p>}
      {tab === 'pedidos' ? <>
        <ul className="panel-list">{orders.slice(0, 12).map(row => <li key={row.id}>
          <button type="button" onClick={() => { markRead('pedidos'); setOpen(false); navigate('/admin/pedido/' + row.id); }}>
            <strong>{row.label}</strong>{!read.pedidos.includes(row.id) && <span className="panel-badge" data-tone="accent">Nuevo</span>}
            <small>{row.detail} · {new Date(row.created_at).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'short', timeStyle: 'short' })}</small>
          </button>
        </li>)}</ul>
        {!loading && !orders.length && <p className="panel-note">No hay pedidos recientes.</p>}
        <div className="panel-toolbar">
          {unread > 0 && <button type="button" className="panel-text" onClick={() => markRead('pedidos')}>Marcar como vistas</button>}
          <button type="button" className="panel-text panel-push" onClick={() => go('pedidos')}>Ver pedidos</button>
        </div>
      </> : <>
        <ul className="panel-list">{stock.slice(0, 12).map(item => <li key={item.id}><span>{item.name}<small>Mínimo {Number(item.minimum_quantity)} {item.unit}</small></span><strong>{Number(item.quantity)}</strong></li>)}</ul>
        {!loading && !stock.length && <p className="panel-note">No hay productos por debajo del mínimo.</p>}
        <button type="button" className="panel-text" onClick={() => go('inventario')}>Ver inventario</button>
      </>}
    </section>}
  </div>;
}
