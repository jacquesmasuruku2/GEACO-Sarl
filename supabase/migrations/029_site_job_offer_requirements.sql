-- Champs requis pour une offre d'emploi publiée.
-- Prérequis : 028_site_job_offers.sql.

alter table public.site_job_offers
  add column if not exists competency_domain text,
  add column if not exists required_experience text;
