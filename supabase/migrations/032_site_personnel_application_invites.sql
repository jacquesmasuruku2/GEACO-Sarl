-- Un lien d’invitation administrateur contrôle l’accès au formulaire de candidature carte.
-- Prérequis : 001_site_content.sql, 024_site_personnel_applications.sql, 025_personnel_blood_group_phone.sql.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.site_personnel_application_links (
  id boolean primary key default true check (id),
  token text not null check (token ~ '^[0-9a-f]{64}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.site_personnel_application_links enable row level security;
revoke all on table public.site_personnel_application_links from anon, authenticated, public;
grant select, insert, update on table public.site_personnel_application_links to authenticated;

drop policy if exists "site_personnel_application_links_admin_select"
  on public.site_personnel_application_links;
create policy "site_personnel_application_links_admin_select"
  on public.site_personnel_application_links for select
  to authenticated
  using (public.is_app_admin());

drop policy if exists "site_personnel_application_links_admin_insert"
  on public.site_personnel_application_links;
create policy "site_personnel_application_links_admin_insert"
  on public.site_personnel_application_links for insert
  to authenticated
  with check (public.is_app_admin());

drop policy if exists "site_personnel_application_links_admin_update"
  on public.site_personnel_application_links;
create policy "site_personnel_application_links_admin_update"
  on public.site_personnel_application_links for update
  to authenticated
  using (public.is_app_admin())
  with check (public.is_app_admin());

create or replace function public.is_personnel_application_link_valid(p_token text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.site_personnel_application_links
    where id = true
      and is_active
      and token = p_token
  );
$$;

revoke all on function public.is_personnel_application_link_valid(text) from public;
grant execute on function public.is_personnel_application_link_valid(text) to anon, authenticated;

create or replace function public.is_personnel_application_upload_key_valid(p_key text)
returns boolean
language sql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
  select exists (
    select 1
    from public.site_personnel_application_links
    where id = true
      and is_active
      and encode(digest(token, 'sha256'), 'hex') = p_key
  );
$$;

revoke all on function public.is_personnel_application_upload_key_valid(text) from public;
grant execute on function public.is_personnel_application_upload_key_valid(text) to anon, authenticated;

create or replace function public.submit_site_personnel_application(p_token text, p_application jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  application_id uuid;
begin
  if not public.is_personnel_application_link_valid(p_token) then
    raise exception 'Lien de candidature invalide ou révoqué'
      using errcode = '42501';
  end if;

  insert into public.site_personnel_applications (
    locale,
    status,
    last_name,
    post_name,
    first_name,
    sex,
    birth_place,
    birth_date,
    role,
    department,
    address,
    email,
    phone,
    photo_url,
    blood_group,
    notes
  )
  values (
    case when p_application->>'locale' = 'en' then 'en' else 'fr' end,
    'pending',
    p_application->>'last_name',
    nullif(trim(p_application->>'post_name'), ''),
    p_application->>'first_name',
    nullif(trim(p_application->>'sex'), ''),
    nullif(trim(p_application->>'birth_place'), ''),
    nullif(trim(p_application->>'birth_date'), '')::date,
    p_application->>'role',
    nullif(trim(p_application->>'department'), ''),
    nullif(trim(p_application->>'address'), ''),
    p_application->>'email',
    nullif(trim(p_application->>'phone'), ''),
    nullif(trim(p_application->>'photo_url'), ''),
    nullif(trim(p_application->>'blood_group'), ''),
    nullif(trim(p_application->>'notes'), '')
  )
  returning id into application_id;

  return application_id;
end;
$$;

revoke all on function public.submit_site_personnel_application(text, jsonb) from public;
grant execute on function public.submit_site_personnel_application(text, jsonb) to anon, authenticated;

drop policy if exists "site_personnel_applications_public_insert"
  on public.site_personnel_applications;
drop policy if exists "site_personnel_applications_admin_insert"
  on public.site_personnel_applications;
create policy "site_personnel_applications_admin_insert"
  on public.site_personnel_applications for insert
  to authenticated
  with check (public.is_app_admin());

revoke insert on table public.site_personnel_applications from anon, public;
grant insert on table public.site_personnel_applications to authenticated;

drop policy if exists "site_media_anon_insert_applications" on storage.objects;
create policy "site_media_anon_insert_applications"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'site-media'
    and (storage.foldername(name))[1] = 'applications'
    and public.is_personnel_application_upload_key_valid((storage.foldername(name))[2])
  );
