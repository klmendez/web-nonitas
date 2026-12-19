import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, Save, Trash2, X } from 'lucide-react';
import { OrderService } from '../../services/orderService';
import { supabase } from '../../lib/supabase';
import { cop } from '../../lib/format';
import { placeLabel, placesFor } from '../../lib/tablePlaces';
import { useTableLayout } from '../../hooks/useTableLayout';
import { getBasePrice, extrasTotal, deliveryCost } from '../../lib/pricing';
import { EXTRAS } from '../../data/extras';
import { BARRIOS, type Barrio } from '../../data/barrios';
import type { Product } from '../../data/products';
import type { OrderItem, Service } from '../../lib/whatsapp';
import type { PedidoFirestore, OrderUpdate } from '../../types/order';

type CatalogItem = { id: string; name: string; description: string | null; category: string; item_type: string; price: number; image_url: string | null };
type Props = { order: PedidoFirestore & { id: string }; onClose: () => void; onSave: () => void };

const newLine = (product: Product): OrderItem => ({
  id: crypto.randomUUID(), product, qty: 1, version: null, size: null,
  toppingIds: [], extrasQty: {}, extraSelections: {}, note: '',
});

const unitPrice = (item: OrderItem) => getBasePrice(item.product, item.version, item.size) + extrasTotal(item.extrasQty ?? {}, EXTRAS);
const lineTotal = (item: OrderItem) => unitPrice(item) * item.qty;

export default function OrderEditModal({ order, onClose, onSave }: Props) {
  const [items, setItems] = useState<OrderItem[]>(order.items);
  const [service, setService] = useState<Service>(order.servicio);
  const [place, setPlace] = useState(String(order.cliente.mesa ?? ''));
  const { layout, error: layoutError } = useTableLayout();
  const groups = layout ? placesFor(layout) : { tables: [], bars: [] };
  const enabledPlaces = [...groups.tables, ...groups.bars];
  const previousPlace = order.servicio === 'local' ? order.cliente.mesa : undefined;
  const choices = previousPlace && !enabledPlaces.includes(Number(previousPlace))
    ? [...enabledPlaces, Number(previousPlace)] : enabledPlaces;
  const [address, setAddress] = useState(order.cliente.direccion || '');
  const [barrio, setBarrio] = useState<Barrio | null>(BARRIOS.find(item => item.name === order.cliente.barrio) || null);
  const [adminNote, setAdminNote] = useState(order.notaAdmin || '');
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogId, setCatalogId] = useState('');
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        if (!supabase) throw new Error('Supabase no está configurado.');
        const result = await supabase.from('catalog_items')
          .select('id,name,description,category,item_type,price,image_url')
          .eq('available', true).is('deleted_at', null).order('name');
        if (result.error) throw result.error;
        if (active) setCatalog(result.data ?? []);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'No se pudo cargar la carta.');
      } finally { if (active) setLoadingProducts(false); }
    };
    void load();
    return () => { active = false; };
  }, []);

  const subtotal = useMemo(() => items.reduce((sum, item) => sum + lineTotal(item), 0), [items]);
  const promotions = order.promociones ?? [];
  const discountTotal = Math.min(subtotal, order.descuentoTotal ?? promotions.reduce((sum, promo) => sum + promo.descuento, 0));
  const delivery = service !== 'domicilio' ? 0 : service === order.servicio && barrio?.name === order.cliente.barrio ? order.delivery : deliveryCost(service, barrio);
  const total = Math.max(0, subtotal + delivery - discountTotal);
  const paidTotal = order.paidTotal ?? 0;
  const filteredCatalog = catalog.filter(product => `${product.name} ${product.category}`.toLocaleLowerCase('es').includes(catalogQuery.toLocaleLowerCase('es')));

  const addCatalogItem = () => {
    const selected = catalog.find(product => product.id === catalogId);
    if (!selected || selected.price <= 0) { setError('Selecciona un producto disponible con precio.'); return; }
    setItems(current => [...current, newLine({
      id: selected.id, name: selected.name, description: selected.description || '', category: 'frutafresh',
      categoryId: `${selected.item_type}-${selected.category}`, prices: { fijo: selected.price },
      toppingsIncludedMax: 0, image: selected.image_url || undefined,
    })]);
    setCatalogId(''); setError('');
  };

  const changeQuantity = (id: string, delta: number) => setItems(current => current.flatMap(item => item.id !== id ? [item] : item.qty + delta > 0 ? [{ ...item, qty: item.qty + delta }] : []));
  const removeItem = (id: string) => setItems(current => current.filter(item => item.id !== id));

  const save = async () => {
    if (saving) return;
    setSaving(true); setError('');
    try {
      if (!items.length) throw new Error('El pedido debe tener al menos un producto o adicional.');
      if (service === 'local' && !choices.includes(Number(place))) throw new Error('Selecciona una mesa o barra.');
      if (items.some(item => !Number.isSafeInteger(item.qty) || item.qty < 1 || !Number.isSafeInteger(unitPrice(item)) || unitPrice(item) <= 0)) throw new Error('Revisa las cantidades y los precios del pedido.');
      if (service === 'domicilio' && (!address.trim() || !barrio || barrio.price === null)) throw new Error('Indica dirección y barrio con tarifa de domicilio.');
      const latest = await OrderService.getOrder(order.id);
      if (!latest) throw new Error('El pedido ya no existe.');
      if (total < (latest.paidTotal ?? 0)) throw new Error('El nuevo total sería menor que lo cobrado. Registra primero la devolución en el detalle del pedido.');
      const update: OrderUpdate = {
        items, servicio: service, subtotal, delivery, total, descuentoTotal: discountTotal,
        promociones: promotions, notaAdmin: adminNote,
        cliente: { direccion: address.trim(), barrio: barrio?.name || '', barrioId: barrio?.id, ...(service === 'local' ? { mesa: Number(place) } : {}) },
      };
      if (latest.estado === 'pagado' && total > (latest.paidTotal ?? 0)) update.estado = 'no_pagado';
      await OrderService.updateOrder(order.id, update);
      onSave(); onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo actualizar el pedido.');
    } finally { setSaving(false); }
  };

  return <div className="fixed inset-0 z-50 overflow-hidden" role="dialog" aria-modal="true" aria-label={`Editar pedido ${order.numeroOrden}`}>
    <div className="absolute inset-0 bg-black/50" onClick={onClose} />
    <div className="absolute right-0 top-0 h-full w-full max-w-3xl bg-white shadow-xl">
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between border-b p-5"><div><h2 className="text-xl font-semibold">Editar pedido</h2><p className="text-sm text-gray-500">{order.numeroOrden} · {order.cliente.nombres} · {order.cliente.celular}</p></div><button type="button" onClick={onClose} aria-label="Cerrar editor" className="rounded p-2 hover:bg-gray-100"><X size={22} /></button></header>
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {error && <p role="alert" className="border border-red-300 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <section><h3 className="mb-3 font-semibold">Productos y adicionales</h3><div className="space-y-2">
            {items.map(item => <div key={item.id} className="rounded border p-3"><div className="flex flex-wrap items-center gap-2"><div className="min-w-40 flex-1"><b className="block">{item.product.name}</b><span className="text-xs text-gray-500">{item.product.categoryId === 'ajuste-manual' ? 'Adicional fuera de carta' : item.product.categoryId === 'menu-del-dia' ? 'Menú del día' : 'Producto'} · {cop(unitPrice(item))} c/u</span></div><div className="flex items-center gap-2"><button type="button" onClick={() => changeQuantity(item.id, -1)} aria-label={`Restar ${item.product.name}`} className="rounded border p-1"><Minus size={16} /></button><span className="w-5 text-center">{item.qty}</span><button type="button" onClick={() => changeQuantity(item.id, 1)} aria-label={`Sumar ${item.product.name}`} className="rounded border p-1"><Plus size={16} /></button></div><b className="min-w-20 text-right">{cop(lineTotal(item))}</b><button type="button" onClick={() => removeItem(item.id)} aria-label={`Quitar ${item.product.name}`} className="rounded p-1 text-red-600 hover:bg-red-50"><Trash2 size={17} /></button></div><label className="mt-2 block text-xs text-gray-600">Indicación para este producto<input value={item.note || ''} onChange={event => setItems(current => current.map(line => line.id === item.id ? { ...line, note: event.target.value } : line))} maxLength={2000} placeholder="Ej. salsa de chocolate aparte" className="mt-1 w-full rounded border px-2 py-1 text-sm" /></label></div>)}
          </div></section>
          <section className="space-y-3 border-t pt-4"><h3 className="font-semibold">Añadir producto de la carta</h3><input value={catalogQuery} onChange={event => { setCatalogQuery(event.target.value); setCatalogId(''); }} placeholder="Buscar donitas, obleas o fresas" className="w-full rounded border p-2 text-sm" /><div className="flex flex-wrap gap-2"><select value={catalogId} onChange={event => setCatalogId(event.target.value)} className="min-w-48 flex-1 rounded border p-2"><option value="">Seleccionar producto</option>{filteredCatalog.map(product => <option key={product.id} value={product.id}>{product.name} · {cop(product.price)}</option>)}</select><button type="button" onClick={addCatalogItem} disabled={!catalogId} className="inline-flex items-center gap-1 rounded bg-[#a62454] px-3 py-2 text-white disabled:opacity-40"><Plus size={16} /> Añadir</button></div>{loadingProducts && <p className="text-xs text-gray-500">Cargando productos…</p>}{!loadingProducts && !filteredCatalog.length && <p className="text-xs text-gray-500">No hay productos que coincidan.</p>}</section>
          <section className="space-y-3 border-t pt-4"><h3 className="font-semibold">Servicio</h3><select value={service} onChange={event => setService(event.target.value as Service)} className="w-full rounded border p-2"><option value="local">En el local</option><option value="llevar">Para llevar</option><option value="domicilio">Domicilio</option></select>{service === 'domicilio' && <div className="grid gap-2 sm:grid-cols-2"><label className="text-sm">Dirección<input value={address} onChange={event => setAddress(event.target.value)} className="mt-1 w-full rounded border p-2" /></label><label className="text-sm">Barrio<select value={barrio?.id || ''} onChange={event => setBarrio(BARRIOS.find(item => item.id === event.target.value) || null)} className="mt-1 w-full rounded border p-2"><option value="">Seleccionar barrio</option>{BARRIOS.map(item => <option key={item.id} value={item.id}>{item.name} · {item.price === null ? 'Sin tarifa' : cop(item.price)}</option>)}</select></label></div>}</section>
          {service === 'local' && <label className="block text-sm font-semibold">
            Mesa o barra
            <select value={place} onChange={event => setPlace(event.target.value)} className="mt-1 block w-full rounded border p-2 font-normal">
              <option value="">Seleccionar mesa o barra</option>
              {choices.map(id => <option key={id} value={id}>{placeLabel(id)}{layout && !enabledPlaces.includes(id) ? ' · Fuera de servicio' : ''}</option>)}
            </select>
            {layoutError && <span className="mt-1 block font-normal">{layoutError}</span>}
          </label>}
          <section className="space-y-2 border-t pt-4"><h3 className="font-semibold">Total del pedido</h3><p className="flex justify-between text-sm"><span>Subtotal</span><span>{cop(subtotal)}</span></p><p className="flex justify-between text-sm"><span>Domicilio</span><span>{cop(delivery)}</span></p>{discountTotal > 0 && <p className="flex justify-between text-sm"><span>Descuento</span><span>-{cop(discountTotal)}</span></p>}<p className="flex justify-between border-t pt-2 font-semibold"><span>Total</span><span>{cop(total)}</span></p><p className="text-xs text-gray-500">Cobrado: {cop(paidTotal)} · Saldo después de editar: {cop(Math.max(0, total - paidTotal))}. Los pagos se registran en el detalle del pedido.</p></section>
          <section className="border-t pt-4"><label className="block text-sm font-semibold">Nota interna<textarea value={adminNote} onChange={event => setAdminNote(event.target.value)} rows={3} className="mt-2 w-full rounded border p-2 font-normal" /></label></section>
        </div>
        <footer className="flex gap-3 border-t p-5"><button type="button" onClick={onClose} className="flex-1 rounded border py-2">Cancelar</button><button type="button" onClick={() => void save()} disabled={saving} className="flex flex-1 items-center justify-center gap-2 rounded bg-[#a62454] py-2 font-semibold text-white disabled:opacity-50"><Save size={16} /> {saving ? 'Guardando…' : 'Guardar cambios'}</button></footer>
      </div>
    </div>
  </div>;
}
