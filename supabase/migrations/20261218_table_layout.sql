create or replace function public.nonitas_table_layout()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select value from public.app_settings where key = 'nonitas_table_layout'),
    '{"tables":5,"bars":4}'::jsonb
  );
$$;
revoke all on function public.nonitas_table_layout() from public, anon;
grant execute on function public.nonitas_table_layout() to authenticated;

create or replace function public.save_nonitas_table_layout(p_tables integer, p_bars integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare layout jsonb;
begin
  if not public.is_la_tuba_admin() then raise exception 'Acceso denegado'; end if;
  if p_tables is null or p_bars is null or p_tables not between 0 and 99 or p_bars not between 0 and 99 then
    raise exception 'Ingresa cantidades enteras entre 0 y 99';
  end if;
  layout := jsonb_build_object('tables', p_tables, 'bars', p_bars);
  insert into public.app_settings(key, value) values ('nonitas_table_layout', layout)
    on conflict (key) do update set value = excluded.value, updated_at = now();
  return layout;
end;
$$;
revoke all on function public.save_nonitas_table_layout(integer, integer) from public, anon;
grant execute on function public.save_nonitas_table_layout(integer, integer) to authenticated;

create or replace function public.validate_avena_table()
returns trigger language plpgsql set search_path = '' as $$
declare
  place integer;
  layout jsonb;
begin
  if new.service <> 'local' then return new; end if;
  if tg_op = 'UPDATE' and old.service = 'local' and new.customer->>'mesa' is not distinct from old.customer->>'mesa' then
    return new;
  end if;
  if coalesce(new.customer->>'mesa', '') !~ '^[1-9][0-9]{0,2}$' then
    raise exception 'Selecciona una mesa o barra válida';
  end if;
  place := (new.customer->>'mesa')::integer;
  layout := public.nonitas_table_layout();
  if (place between 1 and 5 and place <= (layout->>'tables')::integer)
    or (place between 106 and 199 and place - 100 <= (layout->>'tables')::integer)
    or (place between 6 and 9 and place - 5 <= (layout->>'bars')::integer)
    or (place between 205 and 299 and place - 200 <= (layout->>'bars')::integer) then
    return new;
  end if;
  raise exception 'La mesa o barra ya no está habilitada. Actualiza la configuración.';
end;
$$;
