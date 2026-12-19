-- Correcciones de operación de Nonitas Panda. No borra ni modifica datos. Se puede repetir.
begin;

-- 1. Alta de personal con enlace por correo: el panel la usa y faltaba en la base.
create or replace function public.authorize_staff_email(p_email text,p_role text)
returns void language plpgsql security definer set search_path='' as $$
declare address text := lower(trim(p_email));
begin
  if not coalesce(public.is_la_tuba_admin(),false) then raise exception 'Acceso denegado'; end if;
  if address is null or address !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    or p_role is null or p_role not in ('caja','manana','tarde') then raise exception 'Revisa el correo y el turno'; end if;
  if exists(select 1 from public.admin_emails where email=address) then raise exception 'Ese correo ya es de administración'; end if;
  insert into public.staff_accounts(email,role,active) values(address,p_role,true)
    on conflict(email) do update set role=excluded.role,active=true;
end $$;
revoke all on function public.authorize_staff_email(text,text) from public,anon;
grant execute on function public.authorize_staff_email(text,text) to authenticated;

-- 2. Caja y turnos exigen correo confirmado, igual que ya lo exige la administración.
create or replace function public.avena_staff_role()
returns text language sql stable security definer set search_path='' as $$
  select s.role from public.staff_accounts s join auth.users u on lower(u.email)=s.email
  where u.id=auth.uid() and u.email_confirmed_at is not null and s.active
$$;
create or replace function public.is_avena_staff()
returns boolean language sql stable security definer set search_path='' as $$
  select public.is_la_tuba_admin() or public.avena_staff_role() is not null
$$;

-- 3. Un pedido web, o una venta sin nombre, no cambia el nombre de un cliente ya guardado.
create or replace function public.keep_contact_name()
returns trigger language plpgsql set search_path='' as $$
begin
  if not coalesce(public.is_avena_staff(),false) or new.name='Cliente' then new.name:=old.name; end if;
  return new;
end $$;
revoke all on function public.keep_contact_name() from public,anon,authenticated;
drop trigger if exists keep_contact_name on public.contacts;
create trigger keep_contact_name before update of name on public.contacts for each row
  when (new.name is distinct from old.name and current_setting('request.jwt.claims',true) is not null)
  execute function public.keep_contact_name();

-- 4. Índices para que listas, historial y estadísticas sigan rápidos al crecer.
create index if not exists orders_created_idx on public.orders(created_at desc,id desc);
create index if not exists orders_customer_idx on public.orders(customer_id,created_at desc);
create index if not exists order_payments_order_idx on public.order_payments(order_id,created_at);
create index if not exists order_payments_created_idx on public.order_payments(created_at);
create index if not exists inventory_movements_created_idx on public.inventory_movements(created_at desc);
create index if not exists inventory_movements_item_idx on public.inventory_movements(inventory_item_id,created_at desc);
create index if not exists inventory_movements_order_idx on public.inventory_movements(order_id);
create index if not exists breb_notices_received_idx on public.breb_notices(received_at desc,id desc);

-- 5. Permiso sobrante: la tienda no inserta contactos directamente.
revoke insert on public.contacts from anon;

commit;
