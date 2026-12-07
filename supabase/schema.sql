-- Manan: Supabase schema with row-level security.
-- Safe to run more than once in Supabase → SQL Editor. Then create the first admin (see README).

create extension if not exists pgcrypto;

-- ---------- profiles (one per auth user) ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  email text not null,
  name text not null default '',
  phone text default '',
  role text not null default 'client' check (role in ('client','therapist','admin')),
  photo text default '',
  source text default 'Direct',
  last_seen timestamptz default now(),
  notify jsonb not null default '{"push":false,"email":true}',
  client_status text default 'New'
);

create or replace function public.is_staff() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from profiles where id = auth.uid() and role in ('admin','therapist')) $$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from profiles where id = auth.uid() and role = 'admin') $$;

-- create the profile automatically on sign-up; approved therapist applicants get the therapist role
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, name, phone, source, role)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data->>'name',''), coalesce(new.raw_user_meta_data->>'phone',''),
          coalesce(new.raw_user_meta_data->>'source','Direct'),
          case when exists (select 1 from applications a where lower(a.email) = lower(new.email) and a.status = 'approved') then 'therapist' else 'client' end);
  return new;
end $$;

-- non-admins can never change their own role
create or replace function public.protect_role() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then new.role := old.role; new.email := old.email; end if;
  return new;
end $$;

-- ---------- other tables ----------
create table if not exists public.queries (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
  user_id uuid references profiles on delete set null, type text not null, status text not null default 'New',
  name text, email text, phone text, priority boolean default false, data jsonb default '{}'
);
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
  user_id uuid references profiles on delete cascade, name text, date text not null, time text not null,
  mode text, kind text, note text default '', status text not null default 'pending', meet_link text default ''
);
create unique index if not exists bookings_no_double on public.bookings (date, time) where status <> 'cancelled';
create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
  user_id uuid references profiles on delete cascade, name text, unread_admin boolean default false,
  unread_client boolean default false, updated_at timestamptz default now(), last text default ''
);
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
  chat_id uuid references chats on delete cascade, sender text not null check (sender in ('client','admin')), body text not null
);
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
  slug text unique not null, title text not null, cat text, excerpt text, body text, img text, published boolean default false, author text
);
create table if not exists public.settings (
  id text primary key, created_at timestamptz default now(),
  images jsonb default '{}', contact jsonb default '{}', calendly_url text default '',
  free_call_mins int default 15, availability jsonb default '{}'
);
create table if not exists public.activity (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
  user_id uuid references profiles on delete cascade, event text
);
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
  name text, email text, phone text, degree text, rci text, experience text, languages text, about text, status text default 'pending'
);
create table if not exists public.staff_notes (
  id uuid primary key references profiles on delete cascade, created_at timestamptz default now(), body text default ''
);
create table if not exists public.push_subs (
  id uuid primary key default gen_random_uuid(), created_at timestamptz default now(),
  user_id uuid references profiles on delete cascade, role text, endpoint text unique, subscription jsonb
);

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
drop trigger if exists profiles_protect on public.profiles;
create trigger profiles_protect before update on public.profiles for each row execute function public.protect_role();

-- clients may only cancel their own bookings; staff may change anything
create or replace function public.protect_booking() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then
    if new.status <> 'cancelled' then raise exception 'Only cancellation is allowed'; end if;
    new.date := old.date; new.time := old.time; new.meet_link := old.meet_link;
  end if;
  return new;
end $$;
drop trigger if exists bookings_protect on public.bookings;
create trigger bookings_protect before update on public.bookings for each row execute function public.protect_booking();

-- taken slots for the public calendar, without names
create or replace function public.busy_slots() returns table(date text, "time" text) language sql stable security definer set search_path = public as
$$ select b.date, b.time from bookings b where b.status <> 'cancelled' and b.date >= to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD') $$;
grant execute on function public.busy_slots() to anon, authenticated;

-- ---------- row-level security ----------
alter table profiles enable row level security;
alter table queries enable row level security;
alter table bookings enable row level security;
alter table chats enable row level security;
alter table messages enable row level security;
alter table posts enable row level security;
alter table settings enable row level security;
alter table activity enable row level security;
alter table applications enable row level security;
alter table staff_notes enable row level security;
alter table push_subs enable row level security;

drop policy if exists "own or staff read profile" on profiles;
create policy "own or staff read profile" on profiles for select using (id = auth.uid() or is_staff());
drop policy if exists "own or admin update profile" on profiles;
create policy "own or admin update profile" on profiles for update using (id = auth.uid() or is_admin());

drop policy if exists "anyone can send a query" on queries;
create policy "anyone can send a query" on queries for insert with check (user_id is null or user_id = auth.uid());
drop policy if exists "own or staff read queries" on queries;
create policy "own or staff read queries" on queries for select using (user_id = auth.uid() or is_staff());
drop policy if exists "staff update queries" on queries;
create policy "staff update queries" on queries for update using (is_staff());

drop policy if exists "book for yourself" on bookings;
create policy "book for yourself" on bookings for insert with check ((user_id = auth.uid() and status = 'pending') or is_staff());
drop policy if exists "own or staff read bookings" on bookings;
create policy "own or staff read bookings" on bookings for select using (user_id = auth.uid() or is_staff());
drop policy if exists "own or staff update bookings" on bookings;
create policy "own or staff update bookings" on bookings for update using (user_id = auth.uid() or is_staff());

drop policy if exists "own chat create" on chats;
create policy "own chat create" on chats for insert with check (user_id = auth.uid() or is_staff());
drop policy if exists "own or staff read chats" on chats;
create policy "own or staff read chats" on chats for select using (user_id = auth.uid() or is_staff());
drop policy if exists "own or staff update chats" on chats;
create policy "own or staff update chats" on chats for update using (user_id = auth.uid() or is_staff());

drop policy if exists "read messages in own chat" on messages;
create policy "read messages in own chat" on messages for select using (is_staff() or exists (select 1 from chats c where c.id = chat_id and c.user_id = auth.uid()));
drop policy if exists "client writes in own chat" on messages;
create policy "client writes in own chat" on messages for insert with check (
  (sender = 'client' and exists (select 1 from chats c where c.id = chat_id and c.user_id = auth.uid())) or (sender = 'admin' and is_staff()));

drop policy if exists "public reads published posts" on posts;
create policy "public reads published posts" on posts for select using (published or is_staff());
drop policy if exists "admin writes posts" on posts;
create policy "admin writes posts" on posts for all using (is_admin()) with check (is_admin());

drop policy if exists "public reads settings" on settings;
create policy "public reads settings" on settings for select using (true);
drop policy if exists "admin writes settings" on settings;
create policy "admin writes settings" on settings for all using (is_admin()) with check (is_admin());

drop policy if exists "log own activity" on activity;
create policy "log own activity" on activity for insert with check (user_id = auth.uid() or is_staff());
drop policy if exists "staff read activity" on activity;
create policy "staff read activity" on activity for select using (is_staff());

drop policy if exists "anyone can apply" on applications;
create policy "anyone can apply" on applications for insert with check (status = 'pending');
drop policy if exists "staff read applications" on applications;
create policy "staff read applications" on applications for select using (is_staff());
drop policy if exists "admin update applications" on applications;
create policy "admin update applications" on applications for update using (is_admin());

drop policy if exists "staff notes" on staff_notes;
create policy "staff notes" on staff_notes for all using (is_staff()) with check (is_staff());
-- push_subs: no policies; only the server (service role key) reads and writes it.

-- ---------- realtime + storage ----------
do $$ declare t text; begin
  foreach t in array array['queries','bookings','chats','messages','applications','profiles'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

insert into storage.buckets (id, name, public) values ('media', 'media', true) on conflict (id) do nothing;
drop policy if exists "signed-in users upload" on storage.objects;
create policy "signed-in users upload" on storage.objects for insert to authenticated with check (bucket_id = 'media');
drop policy if exists "public read media" on storage.objects;
create policy "public read media" on storage.objects for select using (bucket_id = 'media');

-- ---------- table permissions (new Supabase projects don't grant these automatically; RLS above still limits rows) ----------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant execute on all functions in schema public to anon, authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;

-- ---------- default site settings ----------
insert into settings (id, images, contact, calendly_url, free_call_mins, availability) values ('site',
  '{"about":"assets/img/therapist.jpg","approach":"assets/img/room.jpg","connect":"assets/img/session.jpg","guidance":"assets/img/session.jpg","login":"assets/img/room.jpg"}',
  '{"phone":"+91 62902 33048","whatsapp":"916290233048","email":"das.nanigopal08@gmail.com","address":"BHIVE Premium HSR Sector 6, L-148, 5th Main Road, near Rajesh Jewellers, Sector 6, HSR Layout, Bengaluru, Karnataka 560102"}',
  '', 15, '{"days":[1,2,3,4,5,6],"start":"10:00","end":"19:00","slot":60,"blocked":[]}')
on conflict (id) do nothing;
