-- Fotos públicas del catálogo; solo administradores de Nonitas Panda pueden modificarlas.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nonitas-catalog-images', 'nonitas-catalog-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "Nonitas Panda admins list catalog images" on storage.objects;
create policy "Nonitas Panda admins list catalog images" on storage.objects
for select to authenticated using (bucket_id = 'nonitas-catalog-images' and public.is_la_tuba_admin());

drop policy if exists "Nonitas Panda admins upload catalog images" on storage.objects;
create policy "Nonitas Panda admins upload catalog images" on storage.objects
for insert to authenticated with check (bucket_id = 'nonitas-catalog-images' and public.is_la_tuba_admin());
drop policy if exists "Nonitas Panda admins remove catalog images" on storage.objects;
create policy "Nonitas Panda admins remove catalog images" on storage.objects
for delete to authenticated using (bucket_id = 'nonitas-catalog-images' and public.is_la_tuba_admin());
