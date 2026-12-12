-- Applicant accounts, job applications, member support, newsletters and chatbot limits.
-- Prerequisites: 001_site_content.sql, 012_blog_comments_reactions.sql,
-- 013_blog_public_engagement.sql, 021_site_formations.sql, 028_site_job_offers.sql.

alter table public.site_formation_registrations
  add column if not exists user_id uuid references auth.users (id) on delete set null,
  add column if not exists status text not null default 'pending',
  add column if not exists reviewed_at timestamptz,
  add column if not exists review_note text;

alter table public.site_formation_registrations
  drop constraint if exists site_formation_registrations_status_check;

alter table public.site_formation_registrations
  add constraint site_formation_registrations_status_check
  check (status in ('pending', 'approved', 'rejected'));

create index if not exists site_formation_registrations_user_idx
  on public.site_formation_registrations (user_id, created_at desc)
  where user_id is not null;

drop policy if exists "site_formation_registrations_public_insert"
  on public.site_formation_registrations;
create policy "site_formation_registrations_public_insert"
  on public.site_formation_registrations for insert
  to anon, authenticated
  with check (
    (user_id is null or user_id = auth.uid())
    and char_length(trim(email)) between 3 and 254
    and char_length(trim(full_name)) between 1 and 200
    and char_length(trim(formation_title)) between 2 and 200
    and char_length(trim(motivation)) between 10 and 4000
    and (phone is null or char_length(phone) <= 60)
    and (organization is null or char_length(trim(organization)) <= 300)
  );

drop policy if exists "site_formation_registrations_member_select"
  on public.site_formation_registrations;
create policy "site_formation_registrations_member_select"
  on public.site_formation_registrations for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "site_formation_registrations_admin_update"
  on public.site_formation_registrations;
create policy "site_formation_registrations_admin_update"
  on public.site_formation_registrations for update
  to authenticated
  using (public.is_app_admin())
  with check (public.is_app_admin());

grant update on public.site_formation_registrations to authenticated;

drop policy if exists "site_blog_post_comments_public_insert" on public.site_blog_post_comments;
create policy "site_blog_post_comments_public_insert"
  on public.site_blog_post_comments for insert
  to anon, authenticated
  with check (
    (user_id is null or user_id = auth.uid())
    and char_length(trim(coalesce(user_display_name, ''))) between 2 and 120
    and char_length(trim(coalesce(user_email, ''))) between 3 and 254
    and char_length(trim(coalesce(comment, ''))) between 2 and 3000
  );

drop policy if exists "site_blog_post_comments_public_update" on public.site_blog_post_comments;
drop policy if exists "site_blog_post_comments_public_delete" on public.site_blog_post_comments;
drop policy if exists "site_blog_post_comments_member_update" on public.site_blog_post_comments;
drop policy if exists "site_blog_post_comments_member_delete" on public.site_blog_post_comments;
create policy "site_blog_post_comments_member_update"
  on public.site_blog_post_comments for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "site_blog_post_comments_member_delete"
  on public.site_blog_post_comments for delete
  to authenticated
  using (auth.uid() = user_id);

create table if not exists public.site_job_applications (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid references public.site_job_offers (id) on delete set null,
  offer_title text not null,
  offer_slug text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null,
  phone text not null,
  full_name text not null,
  city text not null,
  address text not null,
  birth_date date,
  cv_path text not null,
  letter_path text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint site_job_applications_offer_user_key unique (offer_id, user_id),
  constraint site_job_applications_email_len check (char_length(trim(email)) between 3 and 254),
  constraint site_job_applications_phone_len check (char_length(trim(phone)) between 5 and 60),
  constraint site_job_applications_name_len check (char_length(trim(full_name)) between 2 and 200),
  constraint site_job_applications_city_len check (char_length(trim(city)) between 2 and 160),
  constraint site_job_applications_address_len check (char_length(trim(address)) between 2 and 400)
);

create index if not exists site_job_applications_user_idx
  on public.site_job_applications (user_id, created_at desc);
create index if not exists site_job_applications_offer_idx
  on public.site_job_applications (offer_id, created_at desc);

alter table public.site_job_applications enable row level security;

drop policy if exists "site_job_applications_member_select" on public.site_job_applications;
create policy "site_job_applications_member_select"
  on public.site_job_applications for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "site_job_applications_member_insert" on public.site_job_applications;
create policy "site_job_applications_member_insert"
  on public.site_job_applications for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and status = 'pending'
    and reviewed_at is null
    and cv_path = auth.uid()::text || '/' || id::text || '/cv.pdf'
    and letter_path = auth.uid()::text || '/' || id::text || '/letter.pdf'
    and exists (
      select 1
      from public.site_job_offers offer
      where offer.id = offer_id and offer.published = true
    )
  );

drop policy if exists "site_job_applications_admin_all" on public.site_job_applications;
create policy "site_job_applications_admin_all"
  on public.site_job_applications for all
  to authenticated
  using (public.is_app_admin())
  with check (public.is_app_admin());

grant select, insert on public.site_job_applications to authenticated;
grant update, delete on public.site_job_applications to authenticated;

drop trigger if exists tr_site_job_applications_updated on public.site_job_applications;
create trigger tr_site_job_applications_updated
  before update on public.site_job_applications
  for each row execute procedure public.set_updated_at();

insert into storage.buckets (id, name, public)
values ('job-applications', 'job-applications', false)
on conflict (id) do update set public = false;

drop policy if exists "job_applications_member_upload" on storage.objects;
create policy "job_applications_member_upload"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'job-applications'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "job_applications_member_read" on storage.objects;
create policy "job_applications_member_read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'job-applications'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_app_admin()
    )
  );

drop policy if exists "job_applications_member_delete" on storage.objects;
create policy "job_applications_member_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'job-applications'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create table if not exists public.site_support_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  user_email text not null,
  contact_name text not null default '',
  subject text not null default 'Assistance GEACO',
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint site_support_conversations_email_len check (char_length(trim(user_email)) between 3 and 254),
  constraint site_support_conversations_name_len check (char_length(trim(contact_name)) <= 200)
);

create index if not exists site_support_conversations_user_idx
  on public.site_support_conversations (user_id, updated_at desc);

alter table public.site_support_conversations enable row level security;

drop policy if exists "site_support_conversations_member_select" on public.site_support_conversations;
create policy "site_support_conversations_member_select"
  on public.site_support_conversations for select
  to authenticated
  using (user_id = auth.uid() or public.is_app_admin());

drop policy if exists "site_support_conversations_member_insert" on public.site_support_conversations;
create policy "site_support_conversations_member_insert"
  on public.site_support_conversations for insert
  to authenticated
  with check (
    public.is_app_admin()
    or (
      user_id = auth.uid()
      and lower(user_email) = lower(auth.jwt() ->> 'email')
      and char_length(trim(user_email)) between 3 and 254
      and char_length(trim(contact_name)) <= 200
    )
  );

drop policy if exists "site_support_conversations_admin_update" on public.site_support_conversations;
create policy "site_support_conversations_admin_update"
  on public.site_support_conversations for update
  to authenticated
  using (public.is_app_admin())
  with check (public.is_app_admin());

grant select, insert, update on public.site_support_conversations to authenticated;

create table if not exists public.site_support_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.site_support_conversations (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index if not exists site_support_messages_conversation_idx
  on public.site_support_messages (conversation_id, created_at);

alter table public.site_support_messages enable row level security;

drop policy if exists "site_support_messages_member_select" on public.site_support_messages;
create policy "site_support_messages_member_select"
  on public.site_support_messages for select
  to authenticated
  using (
    public.is_app_admin()
    or exists (
      select 1
      from public.site_support_conversations conversation
      where conversation.id = conversation_id
        and conversation.user_id = auth.uid()
    )
  );

drop policy if exists "site_support_messages_member_insert" on public.site_support_messages;
create policy "site_support_messages_member_insert"
  on public.site_support_messages for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and char_length(trim(body)) between 1 and 4000
    and (
      public.is_app_admin()
      or exists (
        select 1
        from public.site_support_conversations conversation
        where conversation.id = conversation_id
          and conversation.user_id = auth.uid()
          and conversation.status = 'open'
      )
    )
  );

grant select, insert on public.site_support_messages to authenticated;

create or replace function public.touch_site_support_conversation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.site_support_conversations
  set updated_at = now()
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists tr_site_support_message_touch on public.site_support_messages;
create trigger tr_site_support_message_touch
  after insert on public.site_support_messages
  for each row execute procedure public.touch_site_support_conversation();

create table if not exists public.site_newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  locale text not null default 'fr' check (locale in ('fr', 'en')),
  consented_at timestamptz not null default now(),
  confirmed_at timestamptz,
  confirmation_token_hash text,
  unsubscribed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.site_newsletter_subscribers enable row level security;
revoke all on public.site_newsletter_subscribers from anon, authenticated;
grant all on public.site_newsletter_subscribers to service_role;

create table if not exists public.site_chatbot_rate_limits (
  client_hash text primary key,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0
);

alter table public.site_chatbot_rate_limits enable row level security;
revoke all on public.site_chatbot_rate_limits from anon, authenticated;
grant all on public.site_chatbot_rate_limits to service_role;

create or replace function public.consume_geaco_chatbot_limit(p_client_hash text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_count integer;
begin
  insert into public.site_chatbot_rate_limits (client_hash, window_started_at, request_count)
  values (p_client_hash, now(), 1)
  on conflict (client_hash) do update
  set window_started_at = case
        when site_chatbot_rate_limits.window_started_at < now() - interval '10 minutes' then now()
        else site_chatbot_rate_limits.window_started_at
      end,
      request_count = case
        when site_chatbot_rate_limits.window_started_at < now() - interval '10 minutes' then 1
        else site_chatbot_rate_limits.request_count + 1
      end
  returning request_count into current_count;

  return current_count <= 12;
end;
$$;

revoke all on function public.consume_geaco_chatbot_limit(text) from public, anon, authenticated;
grant execute on function public.consume_geaco_chatbot_limit(text) to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'site_support_messages'
    ) then
      execute 'alter publication supabase_realtime add table public.site_support_messages';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'site_support_conversations'
    ) then
      execute 'alter publication supabase_realtime add table public.site_support_conversations';
    end if;
  end if;
end $$;
