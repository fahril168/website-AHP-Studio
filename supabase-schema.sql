-- AHP Form Studio — Supabase PostgreSQL Schema & Row Level Security (RLS)
-- Jalankan seluruh script ini di Supabase Dashboard -> SQL Editor -> New Query

-- 1. Tabel Profiles (menyimpan nama & role admin/user)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text,
  role text not null default 'user' check (role in ('admin', 'user')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Helper function untuk cek role admin tanpa infinite recursion pada RLS
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Trigger otomatis membuat profile saat user baru mendaftar
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1)),
    new.email,
    'user'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id);

-- 2. Tabel Forms (kuesioner milik masing-masing user)
create table if not exists public.forms (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  form_json jsonb not null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.forms enable row level security;

-- Responden publik boleh membaca form by id; pembuat/admin melihat miliknya
drop policy if exists "forms_select_public" on public.forms;
create policy "forms_select_public"
  on public.forms for select
  using (true);

drop policy if exists "forms_insert_owner" on public.forms;
create policy "forms_insert_owner"
  on public.forms for insert
  with check (auth.uid() = owner_id);

drop policy if exists "forms_update_owner_or_admin" on public.forms;
create policy "forms_update_owner_or_admin"
  on public.forms for update
  using (auth.uid() = owner_id or public.is_admin());

drop policy if exists "forms_delete_owner_or_admin" on public.forms;
create policy "forms_delete_owner_or_admin"
  on public.forms for delete
  using (auth.uid() = owner_id or public.is_admin());

-- 3. Tabel Responses (jawaban mentah responden)
create table if not exists public.responses (
  id bigserial primary key,
  form_id text not null references public.forms(id) on delete cascade,
  respondent_name text,
  response_json jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.responses enable row level security;

-- Siapa pun (termasuk responden tanpa login) dapat mengirim jawaban ke form yang ada
drop policy if exists "responses_insert_public" on public.responses;
create policy "responses_insert_public"
  on public.responses for insert
  with check (
    exists (select 1 from public.forms f where f.id = form_id)
  );

-- Hanya pemilik form atau admin yang dapat membaca & menghapus jawaban
drop policy if exists "responses_select_owner_or_admin" on public.responses;
create policy "responses_select_owner_or_admin"
  on public.responses for select
  using (
    exists (
      select 1 from public.forms f
      where f.id = form_id and (f.owner_id = auth.uid() or public.is_admin())
    )
  );

drop policy if exists "responses_delete_owner_or_admin" on public.responses;
create policy "responses_delete_owner_or_admin"
  on public.responses for delete
  using (
    exists (
      select 1 from public.forms f
      where f.id = form_id and (f.owner_id = auth.uid() or public.is_admin())
    )
  );

-- Untuk menjadikan akun tertentu sebagai admin, jalankan query ini setelah user tersebut daftar:
-- update public.profiles set role = 'admin' where email = 'email-anda@domain.com';
