import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Check, Minus, Package, Plus, Printer, ShoppingCart, Trash2, X } from 'lucide-react'
import { paymentMethodLabel } from '../../data/constants'
import { useMedia } from '../../hooks/useMedia'
import { useServerQuote } from '../../hooks/useServerQuote'
import { useTableLayout } from '../../hooks/useTableLayout'
import { catalogProductImage } from '../../lib/catalogFamilies'
import { cop } from '../../lib/format'
import { getBasePrice } from '../../lib/pricing'
import { completeSubmission } from '../../lib/submission'
import { supabase } from '../../lib/supabase'
import { placeLabel, placesFor } from '../../lib/tablePlaces'
import type { OrderItem, Service } from '../../lib/whatsapp'
import { ClientService, normalizePhone, type ContactLookup } from '../../services/clientService'
import { OrderService } from '../../services/orderService'
import AdminDialog from './AdminDialog'
import { EmptyState, ErrorState, Skeleton } from './AdminState'
import SaleTicket, { type Ticket } from './SaleTicket'
import { Field, SearchField, Segmented } from './ui/controls'
import { ask, notify } from './ui/feedback'
import { useUnsavedChanges } from './useUnsavedChanges'
import './CashierSale.css'

type SaleType = "menu_dia" | "carta" | "bebida" | "otro";
type SaleItem = { id: string; name: string; price: number; category: string; qty: number; type: SaleType; dailyMenuId?: string; special?: string; image_url?: string | null; quantity: number; stockTracked: boolean; minimum_quantity: number; unit: string };
type DeliveryZone = { id: string; name: string; price: number | null };

export default function RegisterSale({ staff = false, orderOnly = false }: { staff?: boolean; orderOnly?: boolean }) {
  const [params] = useSearchParams();
  const additionOrderId = params.get('agregar');
  const additionRequest = useRef<{ payload: string; id: string } | null>(null);
  const initialTable = params.get('mesa');
  const tableFromLink = initialTable && /^[1-9]\d{0,2}$/.test(initialTable) ? initialTable : '';
  const { layout, error: layoutError } = useTableLayout();
  const places = layout ? placesFor(layout) : { tables: [], bars: [] };
  const tablePlaces = [...places.tables, ...places.bars];
  const [ticket,setTicket] = useState<Ticket | null>(null);
  const [category, setCategory] = useState("Todas");
  const [loadingCatalog, setLoadingCatalog] = useState(true)
  const [items, setItems] = useState<SaleItem[]>([]);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [productSearch, setProductSearch] = useState("");
  const [generic, setGeneric] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [contactQuery, setContactQuery] = useState("");
  const [contactResults, setContactResults] = useState<ContactLookup[]>([]);
  const [selectedContact, setSelectedContact] = useState<ContactLookup | null>(null);
  const [searchingContacts, setSearchingContacts] = useState(false);
  const [contactSearchError, setContactSearchError] = useState("");
  const [payment, setPayment] = useState<"Efectivo" | "Transferencia">("Efectivo");
  const [service, setService] = useState<Service>(tableFromLink ? "local" : "llevar");
  const [tableNumber, setTableNumber] = useState(tableFromLink);
  const [address, setAddress] = useState("");
  const [reference, setReference] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [zoneError, setZoneError] = useState("");
  const [collectNow, setCollectNow] = useState<boolean | null>(orderOnly ? false : null);
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState("");
  const [loadError, setLoadError] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const desktop = useMedia('(min-width: 1024px)');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const selected = useMemo(() => items.filter(item => item.qty > 0), [items]);
  const saleRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        saleRef.current?.querySelector<HTMLInputElement>('input[type=search]')?.focus();
      }
    };
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);
  const shortcuts = [
    { pattern: /^donitas sencillas$/i, label: 'Donitas' },
    { pattern: /^fresas con crema medianas$/i, label: 'Fresas con crema' },
    { pattern: /^choco bowl$/i, label: 'Choco bowl' },
    { pattern: /^oblea sencilla$/i, label: 'Oblea' },
  ].flatMap(shortcut => {
    const matches = items.filter(item => shortcut.pattern.test(item.name));
    const item = matches.find(item => item.quantity > 0) ?? matches[0];
    return item ? [{ ...shortcut, item }] : [];
  });
  const tabsRef = useRef<HTMLDivElement>(null);
  const groups = useMemo(() => {
    const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const query = fold(productSearch.trim());
    const byCategory = new Map<string, SaleItem[]>();
    for (const item of items) {
      if (!fold(item.name + ' ' + item.category).includes(query)) continue;
      if (!byCategory.has(item.category)) byCategory.set(item.category, []);
      byCategory.get(item.category)!.push(item);
    }
    return [...byCategory].sort(([a], [b]) =>
      Number(fold(a) === 'acompanantes') - Number(fold(b) === 'acompanantes') || a.localeCompare(b, 'es'));
  }, [items, productSearch]);

  useEffect(() => {
    const sale = saleRef.current;
    const tabs = tabsRef.current;
    if (!sale || !tabs) return;
    const sections = Array.from(sale.querySelectorAll<HTMLElement>('[data-sale-category]'));
    let frame = 0;
    const sync = () => {
      const line = tabs.getBoundingClientRect().bottom + 24;
      const atBottom = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      const current = atBottom ? sections.at(-1) : sections.filter(section => section.getBoundingClientRect().top <= line).at(-1);
      setCategory(current?.dataset.saleCategory ?? 'Todas');
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(sync); };
    const resize = new ResizeObserver(schedule);
    for (const element of [tabs, sale]) resize.observe(element);
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    return () => { resize.disconnect(); cancelAnimationFrame(frame); window.removeEventListener('scroll', schedule); };
  }, [groups]);

  useEffect(() => {
    const tabs = tabsRef.current?.querySelector<HTMLElement>('nav');
    const active = tabs?.querySelector<HTMLElement>('[aria-current="location"]');
    if (!tabs || !active) return;
    const rect = active.getBoundingClientRect();
    const strip = tabs.getBoundingClientRect();
    if (rect.left < strip.left || rect.right > strip.right) tabs.scrollLeft += rect.left - strip.left - (strip.width - rect.width) / 2;
  }, [category, groups]);

  function goToCategory(name: string) {
    const sale = saleRef.current;
    const tabs = tabsRef.current;
    if (!sale || !tabs) return;
    const section = Array.from(sale.querySelectorAll<HTMLElement>('[data-sale-category]')).find(el => el.dataset.saleCategory === name);
    const top = (section ?? sale).getBoundingClientRect().top - (parseFloat(getComputedStyle(tabs).top) || 0) - (section ? tabs.offsetHeight + 4 : 16);
    window.scrollTo({ top: Math.max(0, window.scrollY + top), behavior: 'instant' });
  }
  const orderItems: OrderItem[] = useMemo(() => selected.map(item => ({ id: item.id, product: { id: item.dailyMenuId ?? item.id, ...(item.dailyMenuId ? { dailyMenuId: item.dailyMenuId, menuChoices: item.special ? { special: item.special } : {} } : {}), name: item.name, description: item.category, category: "frutafresh", categoryId: item.type === "menu_dia" ? "menu-del-dia" : `${item.type}-${item.category}`, toppingsIncludedMax: 0, prices: { fijo: item.price } }, qty: item.qty, version: null, size: null, toppingIds: [], extrasQty: {}, extraSelections: {} })), [selected]);
  const selectedZone = zones.find(zone => zone.id === zoneId);
  const canQuote = orderItems.length > 0 && (service !== 'domicilio' || (
    selectedZone?.price != null && Boolean(address.trim())
  ));
  const quote = useServerQuote(canQuote ? { items: orderItems, servicio: service, canal: 'admin', cliente: service === 'domicilio' ? { barrioId: zoneId, barrio: selectedZone?.name ?? '', direccion: address.trim() } : {} } : null);
  const total = quote.data?.total ?? selected.reduce((sum, item) => sum + item.price * item.qty, 0);

  useEffect(() => {
    let active = true;
    const query = contactQuery.trim();
    const timer = window.setTimeout(async () => {
      if (query.length < 2) { setContactResults([]); setSearchingContacts(false); setContactSearchError(""); return; }
      setSearchingContacts(true); setContactSearchError("");
      try {
        const results = await ClientService.searchContactsForOrder(query);
        if (active) setContactResults(results);
      } catch (error) {
        if (active) { setContactResults([]); setContactSearchError(error instanceof Error ? error.message : "No se pudo buscar contactos."); }
      } finally { if (active) setSearchingContacts(false); }
    }, query.length < 2 ? 0 : 300);
    return () => { active = false; window.clearTimeout(timer); };
  }, [contactQuery]);

  useEffect(() => {
    if (service !== 'domicilio') return;
    let active = true;
    const load = async () => {
      if (!supabase) { if (active) setZoneError('No se pudo conectar con Supabase.'); return; }
      const { data, error } = await supabase.from('delivery_zones').select('id,name,price').eq('active', true).order('name');
      if (!active) return;
      if (error) { setZones([]); setZoneError('No se pudieron cargar las zonas de domicilio.'); }
      else { setZones(data ?? []); setZoneError(''); }
    };
    void load();
    return () => { active = false; };
  }, [service]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        if (!supabase) throw new Error("No se pudo conectar con Supabase.");
        const result = await supabase.rpc("sale_catalog");
        if (active) setLoadError("");
        if (result.error) throw result.error;
        if (!active) return;
        setItems(((result.data ?? []) as (Omit<SaleItem, "type" | "qty" | "quantity" | "stockTracked"> & { item_type: SaleType; quantity: number | null })[]).map(item => ({ ...item, image_url: catalogProductImage(item.name, item.image_url), type: item.item_type, qty: 0, stockTracked: item.quantity !== null, quantity: item.quantity ?? 100 })));
      } catch (error) { if (active) setLoadError((error as { message?: string } | null)?.message || "No se pudieron cargar los productos."); }
      finally { if (active) setLoadingCatalog(false) }
    };
    void load();
    return () => { active = false; };
  }, [catalogRevision]);

  useUnsavedChanges(selected.length > 0 || busy)
  const changeQty = (id: string, change: number) => setItems(current => current.map(item => item.id === id ? { ...item, qty: Math.min(Number(item.quantity), Math.max(0, item.qty + change)) } : item));
  const finish = (text: string) => {
    setDone(text);
    setCartOpen(false);
    notify(text);
    if (!desktop) window.scrollTo({ top: 0 });
  };
  const save = async () => {
    if (saving.current) return;
    const cleanPhone = normalizePhone(phone);
    const paidNow = !orderOnly && collectNow === true;
    if (!additionOrderId && !orderOnly && collectNow === null) { setMessage("Selecciona cuándo se cobra el pedido."); return; }
    if (!selected.length) { setMessage("Agrega al menos un producto."); return; }
    if (!additionOrderId && (name.trim() || cleanPhone) && (!name.trim() || !/^3\d{9}$/.test(cleanPhone))) { setMessage("Para asociar un cliente, indica su nombre y celular de 10 dígitos."); return; }
    if (!additionOrderId && !generic && !name.trim()) { setMessage("Indica el nombre y celular o selecciona Cliente genérico."); return; }
    if (!additionOrderId && service === 'local' && !tablePlaces.includes(Number(tableNumber))) { setMessage('Selecciona una mesa o barra habilitada.'); return; }
    if (service === 'domicilio' && (!address.trim() || !selectedZone || selectedZone.price === null)) { setMessage('Indica la dirección y un barrio con tarifa de domicilio.'); return; }
    if (!quote.data) { setMessage(quote.error || "Espera mientras se actualizan los precios."); return; }
    const types = new Set(selected.map(item => item.type));
    const saleType = types.size === 1 ? selected[0].type : 'mixto';
    saving.current = true; setBusy(true); setMessage(""); setDone(""); setCreatedOrderId(null);
    try {
      if (additionOrderId) {
        if (!supabase) throw new Error("No se pudo conectar con Supabase.");
        const payload = JSON.stringify(orderItems);
        if (additionRequest.current?.payload !== payload) additionRequest.current = { payload, id: crypto.randomUUID() };
        const { error } = await supabase.rpc('add_table_order_items', { p_order_id: additionOrderId, p_items: orderItems, p_request_id: additionRequest.current.id });
        if (error) throw error;
        additionRequest.current = null;
        setItems(current => current.map(item => ({ ...item, qty: 0 })));
        setCatalogRevision(value => value + 1);
        finish("Productos agregados a la cuenta.");
        return;
      }
      const numeroOrden = OrderService.generateOrderNumber();
      const orderId = await OrderService.createOrder({ numeroOrden, items: orderItems, total: quote.data.total, subtotal: quote.data.subtotal, delivery: quote.data.delivery, cliente: { nombres: name.trim() || "Consumidor final", celular: cleanPhone, direccion: service === 'domicilio' ? address.trim() : '', ...(service === 'local' ? { mesa: Number(tableNumber) } : {}), ...(service === 'domicilio' && selectedZone ? { barrioId: selectedZone.id, barrio: selectedZone.name, ...(reference.trim() ? { referencia: reference.trim() } : {}) } : {}) }, formaPago: payment, servicio: service, estado: paidNow ? "pagado" : "no_pagado", comentarios: "Pedido tomado desde administración", promociones: quote.data.promociones, descuentoTotal: quote.data.descuentoTotal, tipoVenta: saleType, canal: "admin" });
      completeSubmission("order");
      const receipt = JSON.parse(sessionStorage.getItem("avena-cubana-order-receipt") || "null") as { order_number?: string } | null;
      finish(`Pedido ${receipt?.order_number || numeroOrden} ${paidNow ? "registrado y cobrado" : "registrado, pendiente de pago"}.`);
      setCreatedOrderId(orderId);
      setTicket(paidNow ? { number: receipt?.order_number || numeroOrden, date: new Date(), customer: name.trim() || "Consumidor final", payment, paid: true, quote: quote.data } : null);
      setCatalogRevision(value => value + 1); setItems(current => current.map(item => ({ ...item, qty: 0 }))); setGeneric(true); setName(""); setPhone(""); setSelectedContact(null); setContactQuery(""); setService('llevar'); setCollectNow(orderOnly ? false : null); setTableNumber(''); setAddress(''); setReference(''); setZoneId('');
    } catch (error) { setMessage((error as { message?: string } | null)?.message || "No se pudo registrar la venta."); }
    finally { saving.current = false; setBusy(false); }
  };

  const count = selected.reduce((sum, item) => sum + item.qty, 0);
  const clear = async () => {
    if (await ask({ title: '¿Vaciar el pedido?', text: 'Se quitarán todos los productos seleccionados.', action: 'Vaciar', danger: true })) setItems(current => current.map(item => ({ ...item, qty: 0 })));
  };
  const stepper = (item: SaleItem, place: 'catalogo' | 'venta') => <div className="sale-stepper" data-active={item.qty > 0 || undefined}>
    {item.qty > 0 && <>
      <button type="button" aria-label={place === 'catalogo' ? `Quitar una unidad de ${item.name}` : `Restar una unidad de ${item.name}`} onClick={() => changeQty(item.id, -1)}><Minus size={17} /></button>
      <span aria-label={`${item.qty} unidades`}>{item.qty}</span>
    </>}
    <button type="button" aria-label={place === 'catalogo' ? `Agregar una unidad de ${item.name}` : `Sumar una unidad de ${item.name}`} disabled={item.qty >= Number(item.quantity)} onClick={() => changeQty(item.id, 1)}><Plus size={18} /></button>
  </div>;
  const result = done && <div className="sale-done" role="status">
    <p><Check size={19} aria-hidden />{done}</p>
    <div>
      {ticket && <button type="button" className="panel-secondary" onClick={() => window.print()}><Printer size={17} aria-hidden />Reimprimir ticket</button>}
      {!staff && createdOrderId && <Link to={`/admin/pedido/${createdOrderId}`} state={{ volver: '?seccion=registrar-venta' }} className="panel-secondary">{ticket ? 'Abrir pedido' : 'Abrir y cobrar'}</Link>}
      <button type="button" className="panel-icon" aria-label="Cerrar aviso" onClick={() => setDone('')}><X size={18} /></button>
    </div>
  </div>;

  const cartTitle = additionOrderId ? 'Productos por agregar' : orderOnly ? 'Pedido actual' : 'Venta actual';
  const cart = <>
    <header>
      <div><h2>{cartTitle}</h2><p>{count} {count === 1 ? 'producto' : 'productos'}</p></div>
      {count > 0 && <button type="button" className="panel-icon" aria-label="Vaciar el pedido" title="Vaciar" onClick={() => void clear()}><Trash2 size={19} /></button>}
      {!desktop && <button type="button" className="panel-icon" aria-label="Cerrar" onClick={() => setCartOpen(false)}><X size={20} /></button>}
    </header>
    <div className="panel-sheet-body">
      {!selected.length ? <p className="panel-note">Agrega productos desde el catálogo.</p> : <ul className="panel-list sale-lines">{selected.map(item => {
        const line = quote.data?.items.find(row => row.id === item.id);
        const price = line ? getBasePrice(line.product, null, null) : item.price;
        return <li key={item.id}>
          <div>{item.name}<small>{cop(price)} c/u</small></div>
          {stepper(item, 'venta')}
          <strong>{cop(price * item.qty)}</strong>
        </li>;
      })}</ul>}
      {!additionOrderId && <>
        <div className="sale-choice"><p className="panel-label">Tipo de pedido</p>
          <Segmented variant="switch" label="Tipo de pedido" value={service} change={setService} options={[
            ...(tablePlaces.length ? [{ id: 'local' as const, label: 'En el local' }] : []),
            { id: 'llevar' as const, label: 'Para llevar' },
            { id: 'domicilio' as const, label: 'Domicilio' },
          ]} />
        </div>
        {layoutError && <p role="alert" className="panel-alert" data-kind="error">{layoutError}</p>}
        {service === 'local' && <Field label="Mesa o barra"><select required value={tablePlaces.includes(Number(tableNumber)) ? tableNumber : ''} onChange={event => setTableNumber(event.target.value)}>
          <option value="">Seleccionar mesa o barra</option>{tablePlaces.map(number => <option key={number} value={number}>{placeLabel(number)}</option>)}
        </select></Field>}
        {service === 'domicilio' && <div className="panel-fields">
          <Field label="Barrio" wide error={zoneError}><select value={zoneId} onChange={event => setZoneId(event.target.value)}>
            <option value="">Seleccionar barrio</option>{zones.map(zone => <option key={zone.id} value={zone.id} disabled={zone.price === null}>{zone.name} · {zone.price === null ? 'Sin tarifa' : cop(zone.price)}</option>)}
          </select></Field>
          <Field label="Dirección" wide><input autoComplete="off" value={address} onChange={event => setAddress(event.target.value)} /></Field>
          <Field label="Referencia (opcional)" wide><input autoComplete="off" value={reference} onChange={event => setReference(event.target.value)} /></Field>
        </div>}
        <div className="sale-choice"><p className="panel-label">Cliente del pedido</p>
          <Segmented variant="switch" label="Cliente del pedido" value={generic ? 'generico' : 'identificado'} change={value => {
            setGeneric(value === 'generico');
            if (value === 'generico') { setName(""); setPhone(""); setSelectedContact(null); setContactQuery(""); }
          }} options={[{ id: 'generico', label: 'Genérico' }, { id: 'identificado', label: 'Identificar' }]} />
        </div>
        {!generic && <>
          <SearchField label="Buscar cliente o prospecto" autoComplete="off" value={contactQuery} change={value => { setContactQuery(value); setContactResults([]); setSearchingContacts(value.trim().length >= 2); setContactSearchError(""); }} />
          {searchingContacts && <p role="status" className="panel-note">Buscando contactos…</p>}
          {contactSearchError && <p role="alert" className="panel-alert" data-kind="error">{contactSearchError}</p>}
          {contactQuery.trim().length >= 2 && !searchingContacts && !contactSearchError && (contactResults.length
            ? <ul className="sale-contacts" aria-label="Resultados de clientes y prospectos">{contactResults.map(contact => <li key={contact.id}>
              <button type="button" onClick={() => { setSelectedContact(contact); setName(contact.nombres); setPhone(normalizePhone(contact.celular)); setContactQuery(""); setContactResults([]); }}>
                <strong>{contact.nombres}</strong><small>{normalizePhone(contact.celular)} · {contact.totalPedidos > 0 ? "Cliente" : "Prospecto"}</small>
              </button></li>)}</ul>
            : <p role="status" className="panel-note">Sin coincidencias. Puedes escribir los datos de una persona nueva.</p>)}
          {selectedContact && <p className="panel-alert"><span>{selectedContact.totalPedidos > 0 ? "Cliente" : "Prospecto"}: {selectedContact.nombres}</span><button type="button" className="panel-text" onClick={() => setSelectedContact(null)}>Cambiar</button></p>}
          <div className="panel-fields">
            <Field label="Nombre del cliente"><input autoComplete="off" readOnly={!!selectedContact} value={name} onChange={event => setName(event.target.value)} /></Field>
            <Field label="Celular del cliente" error={phone.trim().length >= 10 && !/^3\d{9}$/.test(normalizePhone(phone)) && 'Debe tener 10 dígitos y empezar por 3.'}>
              <input autoComplete="off" type="tel" readOnly={!!selectedContact} inputMode="tel" value={phone} onChange={event => setPhone(event.target.value)} placeholder="3XX XXX XXXX" /></Field>
          </div>
        </>}
        {!orderOnly && <>
          <div className="sale-choice"><p className="panel-label">Cobro</p>
            <Segmented variant="switch" label="Cobro" value={collectNow === null ? '' : collectNow ? 'ahora' : 'despues'} change={value => setCollectNow(value === 'ahora')}
              options={[{ id: 'ahora', label: 'Cobrar ahora' }, { id: 'despues', label: 'Después, en caja' }]} />
            {collectNow !== null && <p className="panel-note">{collectNow ? 'Registra el cobro completo junto con el pedido.' : 'Queda en Pedidos como pendiente. Al cobrar puedes usar otro método.'}</p>}
          </div>
          {collectNow !== null && <div className="sale-choice"><p className="panel-label">{collectNow ? 'Método de pago' : 'Método previsto'}</p>
            <Segmented variant="switch" label="Método de pago" value={payment} change={setPayment} options={[{ id: 'Efectivo', label: 'Efectivo' }, { id: 'Transferencia', label: paymentMethodLabel('Transferencia') }]} />
          </div>}
        </>}
      </>}
    </div>
    <footer>
      {message && <p role="alert">{message}</p>}
      {selected.length > 0 && !quote.data && <p role="status" className="panel-note">{quote.error || (service === 'domicilio' && !canQuote ? 'Completa el barrio y la dirección para calcular el domicilio.' : 'Actualizando precios…')}</p>}
      <dl>
        {quote.data && quote.data.descuentoTotal > 0 && <div><dt>Descuento</dt><dd>−{cop(quote.data.descuentoTotal)}</dd></div>}
        {service === 'domicilio' && quote.data && <div><dt>Domicilio</dt><dd>{cop(quote.data.delivery)}</dd></div>}
        <div data-total><dt>{selected.length && !quote.data ? 'Subtotal provisional' : 'Total'}</dt><dd>{cop(total)}</dd></div>
      </dl>
      <button type="button" className="panel-primary" onClick={() => void save()} disabled={!total || !quote.data || busy || (!additionOrderId && !orderOnly && collectNow === null)}>
        <Check size={18} aria-hidden />{busy ? "Registrando…" : additionOrderId ? "Agregar a la cuenta" : orderOnly ? "Guardar pedido" : collectNow === true ? "Registrar venta" : collectNow === false ? "Guardar pedido pendiente" : "Selecciona cuándo cobrar"}
      </button>
    </footer>
  </>;

  if (loadingCatalog) return <Skeleton label="Cargando catálogo" />;
  if (!items.length) return loadError ? <ErrorState retry={() => setCatalogRevision(n => n + 1)}>{loadError}</ErrorState>
    : <EmptyState action={<button className="panel-secondary" type="button" onClick={() => setCatalogRevision(n => n + 1)}>Actualizar</button>}>No hay productos disponibles para vender.</EmptyState>;
  return <div ref={saleRef} className="sale">
    {ticket && <SaleTicket ticket={ticket}/>}
    <section className="sale-catalog" aria-label="Catálogo">
      {additionOrderId && <p className="panel-alert"><span>Agregas productos a la cuenta de <strong>{placeLabel(tableFromLink)}</strong>.</span>
        <Link className="panel-text" to={staff ? "/admin?seccion=mesas" : "/admin?seccion=pedidos&vista=mesas"}>Volver a mesas</Link></p>}
      {loadError && <p role="alert" className="panel-alert" data-kind="error">{loadError}</p>}
      {!desktop && result}
      <div ref={tabsRef} className="sale-tools">
        <div className="sale-search"><SearchField label="Buscar producto" value={productSearch} change={setProductSearch} />{desktop && !productSearch && <kbd>Ctrl + K</kbd>}</div>
        <nav aria-label="Categorías de productos" className="panel-tabs" data-scroll-x>{["Todas", ...groups.map(([name]) => name)].map(name => {
          const units = items.reduce((sum, item) => name === "Todas" || item.category === name ? sum + item.qty : sum, 0);
          return <button key={name} type="button" aria-current={category === name ? "location" : undefined} onClick={() => goToCategory(name)}>{name}{units > 0 && <span className="sale-count">{units}</span>}</button>;
        })}</nav>
      </div>
      {!!shortcuts.length && !productSearch.trim() && <div className="sale-frequent" role="group" aria-label="Productos frecuentes">
        <span>Frecuentes</span>
        {shortcuts.map(({ label, item }) => <button key={item.id} type="button" title={item.name} aria-label={`Agregar ${item.name}`} disabled={item.qty >= item.quantity} onClick={() => changeQty(item.id, 1)}><Plus size={16} aria-hidden />{label}</button>)}
      </div>}
      {groups.map(([name, products]) => <section key={name} data-sale-category={name}>
        <h2>{name}</h2>
        <ul className="sale-products">{products.map(item => {
          const stock = Number(item.quantity);
          const state = !item.stockTracked ? 'Sin conteo' : stock <= 0 ? 'Agotado' : stock <= Number(item.minimum_quantity) ? `Quedan ${stock}` : `${stock} disponibles`;
          return <li key={item.id} data-selected={item.qty > 0 || undefined} data-empty={stock <= 0 || undefined}>
            {item.image_url ? <img src={item.image_url} alt="" loading="lazy" decoding="async" /> : <span className="panel-thumb"><Package size={20} aria-hidden /></span>}
            <div><strong>{item.name}</strong><span>{cop(item.price)}</span><small data-tone={!item.stockTracked || stock > Number(item.minimum_quantity) ? undefined : stock <= 0 ? 'bad' : 'warn'}>{state}{item.unit && item.unit !== 'unidad' && ' · ' + item.unit}</small></div>
            {stepper(item, 'catalogo')}
          </li>;
        })}</ul>
      </section>)}
      {!groups.length && <EmptyState reset={() => setProductSearch('')}>No encontramos productos con ese nombre.</EmptyState>}
    </section>
    {desktop ? <aside className="sale-cart panel-sheet" aria-label={cartTitle}>{result}{cart}</aside> : <>
      {count > 0 && <button type="button" className="sale-bar" aria-haspopup="dialog" onClick={() => setCartOpen(true)}>
        <span><ShoppingCart size={20} aria-hidden /><b>{count}</b></span>{orderOnly ? 'Ver pedido' : 'Ver y cobrar'}<strong>{cop(total)}</strong>
      </button>}
      {cartOpen && <AdminDialog title={cartTitle} variant="drawer" close={() => setCartOpen(false)} busy={busy}><div className="panel-sheet sale-cart">{cart}</div></AdminDialog>}
    </>}
  </div>;
}
