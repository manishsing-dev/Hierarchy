-- Private schema for internal trigger helpers (not exposed to Data API)
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- 1. Editors allowlist (controls who can mutate tree data and upload portraits)
create table if not exists public.family_editors (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null check (char_length(trim(email)) > 0),
  role text not null default 'editor' check (role in ('owner', 'editor')),
  created_at timestamptz not null default now()
);

alter table public.family_editors enable row level security;

drop policy if exists "Editors can view own membership" on public.family_editors;
create policy "Editors can view own membership"
  on public.family_editors
  for select
  to authenticated
  using (user_id = (select auth.uid()));

-- 2. Family members table
create table if not exists public.family_members (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  name text not null check (char_length(trim(name)) between 1 and 80),
  role text not null default 'Family member' check (char_length(role) <= 80),
  gen integer not null check (gen between 0 and 19),
  birth text not null default '' check (char_length(birth) <= 12),
  death text not null default '' check (char_length(death) <= 12),
  terms text not null default '' check (terms in ('', 'm', 'f', 'n')),
  location text not null default '' check (char_length(location) <= 100),
  bio text not null default '' check (char_length(bio) <= 500),
  photo_url text check (photo_url is null or photo_url ~ '^https://'),
  photo_path text check (photo_path is null or char_length(photo_path) <= 200),
  crop jsonb,
  connection_color text check (connection_color is null or connection_color ~ '^#[0-9a-fA-F]{6}$'),
  spouse_id text references public.family_members(id) on delete set null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  constraint family_members_no_self_spouse check (spouse_id is null or spouse_id <> id)
);

create index if not exists idx_family_members_gen_sort on public.family_members (gen, sort_order, created_at);
create index if not exists idx_family_members_spouse_id on public.family_members (spouse_id);
create index if not exists idx_family_members_updated_by on public.family_members (updated_by);

alter table public.family_members enable row level security;

drop policy if exists "Anyone can view family members" on public.family_members;
create policy "Anyone can view family members"
  on public.family_members
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Editors can insert family members" on public.family_members;
create policy "Editors can insert family members"
  on public.family_members
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.family_editors e
      where e.user_id = (select auth.uid())
    )
  );

drop policy if exists "Editors can update family members" on public.family_members;
create policy "Editors can update family members"
  on public.family_members
  for update
  to authenticated
  using (
    exists (
      select 1 from public.family_editors e
      where e.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.family_editors e
      where e.user_id = (select auth.uid())
    )
  );

drop policy if exists "Editors can delete family members" on public.family_members;
create policy "Editors can delete family members"
  on public.family_members
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.family_editors e
      where e.user_id = (select auth.uid())
    )
  );

-- 3. Parent -> child relationship edges (referential integrity + cascade)
create table if not exists public.family_relationships (
  parent_id text not null references public.family_members(id) on delete cascade,
  child_id text not null references public.family_members(id) on delete cascade,
  relationship_type text not null default 'parent_child' check (relationship_type in ('parent_child')),
  created_at timestamptz not null default now(),
  primary key (parent_id, child_id),
  constraint family_relationships_no_self_loop check (parent_id <> child_id)
);

create index if not exists idx_family_relationships_child_id on public.family_relationships (child_id);

alter table public.family_relationships enable row level security;

drop policy if exists "Anyone can view family relationships" on public.family_relationships;
create policy "Anyone can view family relationships"
  on public.family_relationships
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Editors can insert family relationships" on public.family_relationships;
create policy "Editors can insert family relationships"
  on public.family_relationships
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.family_editors e
      where e.user_id = (select auth.uid())
    )
  );

drop policy if exists "Editors can delete family relationships" on public.family_relationships;
create policy "Editors can delete family relationships"
  on public.family_relationships
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.family_editors e
      where e.user_id = (select auth.uid())
    )
  );

-- 4. Shared live tree settings (singleton row)
create table if not exists public.tree_settings (
  id integer primary key check (id = 1),
  family_title text not null default 'The Tiwari Family' check (char_length(trim(family_title)) between 1 and 80),
  default_theme text not null default 'dark' check (default_theme in ('dark', 'light', 'system')),
  default_palette text not null default 'rainbow' check (default_palette in ('rainbow', 'members', 'ocean', 'sunset', 'forest')),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create index if not exists idx_tree_settings_updated_by on public.tree_settings (updated_by);

alter table public.tree_settings enable row level security;

drop policy if exists "Anyone can view tree settings" on public.tree_settings;
create policy "Anyone can view tree settings"
  on public.tree_settings
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Editors can update tree settings" on public.tree_settings;
create policy "Editors can update tree settings"
  on public.tree_settings
  for update
  to authenticated
  using (
    exists (
      select 1 from public.family_editors e
      where e.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.family_editors e
      where e.user_id = (select auth.uid())
    )
  );

-- 5. Updated timestamp & actor trigger (SECURITY INVOKER)
create or replace function public.set_updated_metadata()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$$;

drop trigger if exists trg_family_members_updated on public.family_members;
create trigger trg_family_members_updated
  before update on public.family_members
  for each row execute function public.set_updated_metadata();

drop trigger if exists trg_tree_settings_updated on public.tree_settings;
create trigger trg_tree_settings_updated
  before update on public.tree_settings
  for each row execute function public.set_updated_metadata();

-- 6. Atomic generation shift helper for adding a parent above generation 0 (SECURITY INVOKER -> respects RLS)
create or replace function public.shift_generations_up()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.family_editors e
    where e.user_id = (select auth.uid())
  ) then
    raise exception 'Only signed-in family editors can shift generations.'
      using errcode = '42501';
  end if;

  if exists (select 1 from public.family_members where gen >= 19) then
    raise exception 'Cannot add another generation beyond 20.'
      using errcode = '22000';
  end if;

  update public.family_members set gen = gen + 1;
end;
$$;

revoke execute on function public.shift_generations_up() from public, anon;
grant execute on function public.shift_generations_up() to authenticated;

-- 7. Automatic owner bootstrap strictly for the confirmed project owner email
create or replace function private.bootstrap_owner_editor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email_confirmed_at is not null
     and lower(new.email) = 'niteshtiwari198810@gmail.com'
     and not exists (select 1 from public.family_editors where role = 'owner') then
    insert into public.family_editors (user_id, email, role)
    values (new.id, lower(new.email), 'owner')
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;

revoke execute on function private.bootstrap_owner_editor() from public, anon, authenticated;

drop trigger if exists trg_bootstrap_owner_editor on auth.users;
create trigger trg_bootstrap_owner_editor
  after insert or update of email_confirmed_at on auth.users
  for each row execute function private.bootstrap_owner_editor();

-- 8. Explicit Data API grants (never rely on implicit defaults)
grant usage on schema public to anon, authenticated;

revoke all on public.family_editors from public, anon;
grant select on public.family_editors to authenticated;

revoke all on public.family_members from public;
grant select on public.family_members to anon, authenticated;
grant insert, update, delete on public.family_members to authenticated;

revoke all on public.family_relationships from public;
grant select on public.family_relationships to anon, authenticated;
grant insert, delete on public.family_relationships to authenticated;

revoke all on public.tree_settings from public;
grant select on public.tree_settings to anon, authenticated;
grant update on public.tree_settings to authenticated;

-- 9. Storage bucket for member portraits (public read by URL; editor-only manage)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'portraits',
  'portraits',
  true,
  716800,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Editors can view portraits metadata" on storage.objects;
create policy "Editors can view portraits metadata"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'portraits'
    and exists (
      select 1 from public.family_editors e
      where e.user_id = (select auth.uid())
    )
  );

drop policy if exists "Editors can upload portraits" on storage.objects;
create policy "Editors can upload portraits"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'portraits'
    and exists (
      select 1 from public.family_editors e
      where e.user_id = (select auth.uid())
    )
  );

drop policy if exists "Editors can update portraits" on storage.objects;
create policy "Editors can update portraits"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'portraits'
    and exists (
      select 1 from public.family_editors e
      where e.user_id = (select auth.uid())
    )
  )
  with check (
    bucket_id = 'portraits'
    and exists (
      select 1 from public.family_editors e
      where e.user_id = (select auth.uid())
    )
  );

drop policy if exists "Editors can delete portraits" on storage.objects;
create policy "Editors can delete portraits"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'portraits'
    and exists (
      select 1 from public.family_editors e
      where e.user_id = (select auth.uid())
    )
  );

-- 10. Enable Realtime live sync across clients
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'family_members'
  ) then
    alter publication supabase_realtime add table public.family_members;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'family_relationships'
  ) then
    alter publication supabase_realtime add table public.family_relationships;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tree_settings'
  ) then
    alter publication supabase_realtime add table public.tree_settings;
  end if;
end $$;
