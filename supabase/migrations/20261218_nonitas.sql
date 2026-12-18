create table public.nonitas_catalog_keys (
  product_id uuid primary key references public.catalog_items(id),
  sku text not null unique,
  position integer not null
);
alter table public.nonitas_catalog_keys enable row level security;
revoke all on public.nonitas_catalog_keys from public, anon, authenticated;

create function public.nonitas_catalog()
returns table(id uuid, sku text, name text, description text, category text, price integer, image_url text)
language sql stable security definer set search_path = '' as $$
  select c.id, coalesce(k.sku, c.id::text), c.name, c.description, c.category, c.price, c.image_url
  from public.public_catalog_items() c
  left join public.nonitas_catalog_keys k on k.product_id = c.id
  where c.available and c.price > 0
  order by k.position nulls last, c.category, c.name, c.id;
$$;
revoke all on function public.nonitas_catalog() from public;
grant execute on function public.nonitas_catalog() to anon, authenticated;

-- The Supabase dashboard account and the site's verified Auth account are distinct.
create or replace function public.is_la_tuba_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u join public.admin_emails a on a.email = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
  );
$$;

-- The public checkout never looks up a customer's stored information by phone.
revoke execute on function public.get_contact_by_phone(text) from public, anon, authenticated;
revoke execute on function public.create_reservation_request(jsonb) from public, anon;
revoke insert on public.orders from anon;

-- Auditable note for manually quoted delivery. The charge remains pending.
create function public.flag_nonitas_pending_delivery()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.channel = 'web' and new.service = 'domicilio' and new.delivery = 0
    and not exists (select 1 from public.delivery_zones z where z.active and z.price = 0
      and (z.id = new.customer->>'barrioId' or z.name = new.customer->>'barrio')) then
    new.admin_note := 'Tarifa de domicilio pendiente por confirmar. El total solo incluye los productos.';
  end if;
  return new;
end $$;
create trigger nonitas_pending_delivery before insert on public.orders
for each row execute function public.flag_nonitas_pending_delivery();

create function public.submit_nonitas_order(payload jsonb)
returns table(order_number text, subtotal integer, delivery integer, total integer, discount integer, delivery_pending boolean)
language plpgsql security definer set search_path = '' as $$
declare
  request_key uuid := (payload->>'requestId')::uuid;
  customer jsonb := payload->'cliente';
  clean_payload jsonb;
  quote jsonb;
  order_id uuid;
begin
  if request_key is null or coalesce(customer->>'celular', '') !~ '^3[0-9]{9}$'
    or length(trim(coalesce(customer->>'nombres', ''))) not between 1 and 120
    or coalesce(payload->>'servicio', '') not in ('llevar', 'domicilio')
    or coalesce(payload->>'formaPago', '') not in ('Efectivo', 'Transferencia') then
    raise exception 'Revisa los datos del pedido';
  end if;
  clean_payload := jsonb_build_object(
    'requestId', request_key, 'canal', 'web', 'tipoVenta', 'carta',
    'servicio', payload->>'servicio', 'formaPago', payload->>'formaPago',
    'deliveryPending', coalesce((payload->>'deliveryPending')::boolean, false),
    'comentarios', left(coalesce(payload->>'comentarios', ''), 300), 'items', payload->'items',
    'cliente', jsonb_strip_nulls(jsonb_build_object(
      'celular', customer->>'celular', 'nombres', trim(customer->>'nombres'),
      'direccion', left(customer->>'direccion', 250), 'referencia', left(customer->>'referencia', 180),
      'barrio', left(customer->>'barrio', 120), 'barrioId', left(customer->>'barrioId', 120)
    ))
  );
  perform pg_advisory_xact_lock(hashtext(request_key::text));
  select jsonb_build_object('subtotal', o.subtotal, 'delivery', o.delivery, 'total', o.total)
    into quote from public.submission_requests r join public.orders o on o.id = r.result_id
    where r.request_id = request_key and r.kind = 'order';
  if not found then
    perform pg_advisory_xact_lock(hashtext('la_tuba_promotions'));
    quote := public.quote_order(clean_payload);
    if (payload->>'expectedSubtotal')::integer is distinct from (quote->>'subtotal')::integer then
      raise exception 'Los precios cambiaron. Actualiza la página y revisa tu pedido.';
    end if;
    quote := jsonb_build_object('subtotal', quote->'subtotal', 'delivery', quote->'delivery', 'total', quote->'total');
  end if;
  select created.id into order_id from public.create_public_order(clean_payload || quote) created;
  return query select o.order_number, o.subtotal, o.delivery, o.total, o.discount_total,
    coalesce(o.admin_note = 'Tarifa de domicilio pendiente por confirmar. El total solo incluye los productos.', false)
    from public.orders o where o.id = order_id;
end $$;
revoke all on function public.submit_nonitas_order(jsonb) from public;
grant execute on function public.submit_nonitas_order(jsonb) to anon, authenticated;
revoke execute on function public.create_public_order(jsonb) from anon;
