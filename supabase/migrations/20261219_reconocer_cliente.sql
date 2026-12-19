-- Reconoce al cliente por su celular en cualquier dispositivo sin revelar su nombre ni su
-- dirección: el público recibe una pista y el servidor completa los datos al guardar el pedido.
begin;

create table if not exists public.customer_lookups (
  origin text not null,
  looked_at timestamptz not null default now()
);
create index if not exists customer_lookups_origin_idx on public.customer_lookups(origin, looked_at);
alter table public.customer_lookups enable row level security;
revoke all on public.customer_lookups from public, anon, authenticated;

-- «Cra 5 # 10-20» → «Cra 5 # ••». Si solo hay dos palabras muestra la primera.
create or replace function public.address_hint(p_address text)
returns text language plpgsql immutable set search_path = '' as $$
declare
  full_text text := trim(regexp_replace(coalesce(p_address, ''), '\s+', ' ', 'g'));
  visible text := trim(regexp_replace(full_text, '[#,;-].*$', ''));
  words text[] := string_to_array(visible, ' ');
begin
  if visible = '' or (visible = full_text and cardinality(words) = 1) then return '••'; end if;
  if words[1] ~ '[0-9]' or (visible = full_text and cardinality(words) = 2) then visible := words[1];
  else visible := array_to_string(words[1:2], ' '); end if;
  return left(visible, 24) || case when position('#' in full_text) > 0 then ' # ••' else ' ••' end;
end $$;

-- Identificador opaco: incluye el id interno del contacto, que nunca se publica.
create or replace function public.saved_address_id(p_contact uuid, p_address jsonb)
returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(concat_ws('|', p_contact, lower(trim(p_address->>'direccion')),
    coalesce(p_address->>'barrio', ''), coalesce(p_address->>'referencia', '')), 'UTF8')), 'hex')
$$;
revoke all on function public.address_hint(text), public.saved_address_id(uuid, jsonb) from public, anon, authenticated;

create or replace function public.find_nonitas_customer(p_phone text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  headers jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  source text := md5(coalesce(headers->>'cf-connecting-ip', split_part(headers->>'x-forwarded-for', ',', 1), ''));
  missing constant jsonb := '{"found": false, "addresses": []}';
  contact public.contacts%rowtype;
begin
  if coalesce(p_phone, '') !~ '^3[0-9]{9}$' then return missing; end if;
  -- Evita que alguien recorra números: 30 por hora desde una conexión y 300 en total.
  delete from public.customer_lookups where looked_at < now() - interval '1 hour';
  if (select count(*) from public.customer_lookups where origin = source) >= 30
    or (select count(*) from public.customer_lookups) >= 300 then return missing; end if;
  insert into public.customer_lookups(origin) values (source);

  begin
    select c.* into strict contact from public.contacts c where public.normalized_contact_phone(c.phone) = p_phone;
  exception when no_data_found or too_many_rows then return missing;
  end;
  if coalesce(trim(contact.name), '') in ('', 'Cliente') then return missing; end if;
  return jsonb_build_object('found', true, 'addresses', coalesce((
    select jsonb_agg(jsonb_build_object('id', public.saved_address_id(contact.id, a.value),
      'barrio', nullif(trim(a.value->>'barrio'), ''), 'hint', public.address_hint(a.value->>'direccion')) order by a.value->>'lastUsed' desc nulls last)
    from (select s.value from jsonb_array_elements(contact.addresses) s
      where nullif(trim(s.value->>'direccion'), '') is not null
      order by s.value->>'lastUsed' desc nulls last limit 5) a
  ), '[]'::jsonb));
end $$;
revoke all on function public.find_nonitas_customer(text) from public;
grant execute on function public.find_nonitas_customer(text) to anon, authenticated;

create or replace function public.submit_nonitas_order(payload jsonb)
returns table(order_number text, subtotal integer, delivery integer, total integer, discount integer, delivery_pending boolean)
language plpgsql security definer set search_path = '' as $$
declare
  request_key uuid := (payload->>'requestId')::uuid;
  customer jsonb := payload->'cliente';
  birthday_key text := customer->>'fechaNacimiento';
  contact public.contacts%rowtype;
  saved jsonb;
  clean_payload jsonb;
  quote jsonb;
  order_id uuid;
begin
  if request_key is null or coalesce(customer->>'celular', '') !~ '^3[0-9]{9}$'
    or length(trim(coalesce(customer->>'nombres', ''))) > 120
    or coalesce(payload->>'servicio', '') not in ('llevar', 'domicilio')
    or coalesce(payload->>'formaPago', '') not in ('Efectivo', 'Transferencia') then
    raise exception 'Revisa los datos del pedido';
  end if;
  select c.* into contact from public.contacts c where c.phone = public.existing_contact_phone(customer->>'celular');
  if nullif(trim(customer->>'nombres'), '') is null then
    if coalesce(trim(contact.name), '') in ('', 'Cliente') then raise exception 'Escribe tu nombre y apellido'; end if;
    customer := customer || jsonb_build_object('nombres', contact.name);
  end if;
  if payload->>'servicio' = 'domicilio' and nullif(customer->>'direccionGuardada', '') is not null then
    select s.value into saved from jsonb_array_elements(contact.addresses) s
      where public.saved_address_id(contact.id, s.value) = customer->>'direccionGuardada' limit 1;
    if saved is null then raise exception 'Vuelve a elegir tu dirección o escribe otra'; end if;
    customer := (customer - 'barrioId') || jsonb_build_object('direccion', saved->>'direccion', 'barrio', saved->>'barrio', 'referencia', saved->>'referencia');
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
  -- Desde la tienda el cumpleaños solo se registra si todavía no existe.
  if birthday_key ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' then
    update public.contacts c set birthday = birthday_key
      from public.orders o where o.id = order_id and c.id = o.customer_id and c.birthday is null;
  end if;
  return query select o.order_number, o.subtotal, o.delivery, o.total, o.discount_total,
    coalesce(o.admin_note = 'Tarifa de domicilio pendiente por confirmar. El total solo incluye los productos.', false)
    from public.orders o where o.id = order_id;
end $$;

commit;
