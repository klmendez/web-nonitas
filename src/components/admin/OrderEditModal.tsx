import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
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
import { Field, FormSheet, SearchField, Segmented } from './ui/controls';
import { discardChanges } from './useUnsavedChanges';
import './CashierSale.css';
import './OrderDetail.css';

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

  const addCatalogItem = (selected: CatalogItem) => {
    if (selected.price <= 0) { setError('Este producto no tiene precio.'); return; }
    setItems(current => [...current, newLine({
      id: selected.id, name: selected.name, description: selected.description || '', category: 'frutafresh',
      categoryId: `${selected.item_type}-${selected.category}`, prices: { fijo: selected.price },
      toppingsIncludedMax: 0, image: selected.image_url || undefined,
    })]);
    setCatalogQuery(''); setError('');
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

  const dirty = items !== order.items || service !== order.servicio || place !== String(order.cliente.mesa ?? '') ||
    address !== (order.cliente.direccion || '') || adminNote !== (order.notaAdmin || '') ||
    barrio?.name !== BARRIOS.find(item => item.name === order.cliente.barrio)?.name
  const cancel = async () => { if (!saving && (!dirty || await discardChanges())) onClose() }
  return <FormSheet wide title="Editar pedido" description={[order.numeroOrden, order.cliente.nombres, order.cliente.celular].filter(Boolean).join(' · ')} close={() => void cancel()} dirty={dirty} busy={saving} error={error}
    submit={() => void save()} submitLabel={`Guardar · ${cop(total)}`}>
    <section>
      <h3 className="panel-title mb-2">Productos y adicionales</h3>
      {items.map(item => <div key={item.id} className="order-line">
        <div><strong>{item.product.name}</strong><small>{item.product.categoryId === 'ajuste-manual' ? 'Adicional fuera de carta · ' : item.product.categoryId === 'menu-del-dia' ? 'Menú del día · ' : ''}{cop(unitPrice(item))} c/u</small></div>
        <div className="sale-stepper" data-active>
          <button type="button" aria-label={`Restar ${item.product.name}`} disabled={item.qty <= 1} onClick={() => changeQuantity(item.id, -1)}><Minus size={17} /></button>
          <span>{item.qty}</span>
          <button type="button" aria-label={`Sumar ${item.product.name}`} onClick={() => changeQuantity(item.id, 1)}><Plus size={17} /></button>
        </div>
        <b>{cop(lineTotal(item))}</b>
        <button type="button" className="panel-icon" onClick={() => removeItem(item.id)} aria-label={`Quitar ${item.product.name}`}><Trash2 size={18} /></button>
        <input aria-label={'Indicación para ' + item.product.name} value={item.note || ''} maxLength={2000} placeholder="Indicación, ej. salsa aparte" onChange={event => setItems(current => current.map(line => line.id === item.id ? { ...line, note: event.target.value } : line))} />
      </div>)}
      {!items.length && <p className="panel-note">El pedido no tiene productos. Añade al menos uno.</p>}
    </section>
    <section className="panel-fieldset">
      <h3>Añadir de la carta</h3>
      <SearchField label="Buscar producto" value={catalogQuery} change={setCatalogQuery} />
      {loadingProducts && <p role="status" className="panel-note">Cargando productos…</p>}
      {catalogQuery.trim() && !loadingProducts && (filteredCatalog.length ? <ul className="sale-contacts">{filteredCatalog.slice(0, 30).map(product => <li key={product.id}>
        <button type="button" aria-label={`Añadir ${product.name}`} disabled={product.price <= 0} onClick={() => addCatalogItem(product)}><strong>{product.name}</strong><small>{product.price > 0 ? cop(product.price) : 'Sin precio'}</small></button>
      </li>)}</ul> : <p role="status" className="panel-note">No hay productos que coincidan.</p>)}
    </section>
    <section className="panel-fieldset">
      <h3>Servicio</h3>
      <Segmented variant="switch" label="Servicio" value={service} change={setService} options={[{ id: 'local', label: 'En el local' }, { id: 'llevar', label: 'Para llevar' }, { id: 'domicilio', label: 'Domicilio' }]} />
      {service === 'domicilio' && <div className="panel-fields">
        <Field label="Dirección"><input autoComplete="off" value={address} onChange={event => setAddress(event.target.value)} /></Field>
        <Field label="Barrio"><select value={barrio?.id || ''} onChange={event => setBarrio(BARRIOS.find(item => item.id === event.target.value) || null)}><option value="">Seleccionar barrio</option>{BARRIOS.map(item => <option key={item.id} value={item.id}>{item.name} · {item.price === null ? 'Sin tarifa' : cop(item.price)}</option>)}</select></Field>
      </div>}
      {service === 'local' && <Field label="Mesa o barra" error={layoutError}><select value={place} onChange={event => setPlace(event.target.value)}>
        <option value="">Seleccionar mesa o barra</option>
        {choices.map(id => <option key={id} value={id}>{placeLabel(id)}{layout && !enabledPlaces.includes(id) ? ' · Fuera de servicio' : ''}</option>)}
      </select></Field>}
      <Field label="Nota interna"><textarea value={adminNote} onChange={event => setAdminNote(event.target.value)} rows={2} /></Field>
    </section>
    <section className="panel-fieldset">
      <dl className="od-totals border-0 p-0">
        <div><dt>Subtotal</dt><dd>{cop(subtotal)}</dd></div>
        {delivery > 0 && <div><dt>Domicilio</dt><dd>{cop(delivery)}</dd></div>}
        {discountTotal > 0 && <div><dt>Descuento</dt><dd>−{cop(discountTotal)}</dd></div>}
        <div data-total><dt>Total</dt><dd>{cop(total)}</dd></div>
      </dl>
      <p className="panel-note">Cobrado: {cop(paidTotal)} · Saldo después de editar: {cop(Math.max(0, total - paidTotal))}. Los pagos se registran en el detalle del pedido.</p>
    </section>
  </FormSheet>;
}
