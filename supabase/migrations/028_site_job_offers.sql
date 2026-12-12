-- Offres d'emploi publiables avec image et document PDF facultatifs.
-- Prérequis : 001_site_content.sql (public.is_app_admin / set_updated_at).

create table if not exists public.site_job_offers (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  locale text not null default 'fr' check (locale in ('fr', 'en')),
  title text not null,
  summary text,
  description text not null default '',
  location text,
  employment_type text,
  closes_on date,
  image_url text,
  attachment_url text,
  published boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (slug, locale),
  constraint site_job_offers_title_len check (char_length(trim(title)) between 2 and 200),
  constraint site_job_offers_slug_len check (char_length(trim(slug)) between 2 and 120),
  constraint site_job_offers_location_len check (location is null or char_length(trim(location)) <= 200),
  constraint site_job_offers_type_len check (employment_type is null or char_length(trim(employment_type)) <= 100),
  constraint site_job_offers_image_url_len check (image_url is null or char_length(trim(image_url)) between 8 and 2000),
  constraint site_job_offers_attachment_url_len check (
    attachment_url is null or char_length(trim(attachment_url)) between 8 and 2000
  )
);

create index if not exists site_job_offers_pub_locale_idx
  on public.site_job_offers (published, locale, sort_order, created_at desc);

alter table public.site_job_offers enable row level security;

drop policy if exists "site_job_offers_public_read" on public.site_job_offers;
create policy "site_job_offers_public_read"
  on public.site_job_offers for select
  to anon, authenticated
  using (published = true);

drop policy if exists "site_job_offers_admin_all" on public.site_job_offers;
create policy "site_job_offers_admin_all"
  on public.site_job_offers for all
  to authenticated
  using (public.is_app_admin())
  with check (public.is_app_admin());

drop trigger if exists tr_site_job_offers_updated on public.site_job_offers;
create trigger tr_site_job_offers_updated
  before update on public.site_job_offers
  for each row execute procedure public.set_updated_at();

grant select on public.site_job_offers to anon, authenticated;
grant all on public.site_job_offers to authenticated;
