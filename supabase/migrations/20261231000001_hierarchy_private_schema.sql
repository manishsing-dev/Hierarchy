-- Hierarchy: Single-owner private workspace with revocable invite links,
-- pending approval queues (change_requests & access_requests), private Storage, and Realtime.
-- Zero dummy/seed member data — starts completely empty for fresh real records only.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

-- 1. Shareable invite links (token stored strictly as SHA-256 hex digest; owner manages all)
create table if not exists public.invite_links (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(trim(label)) between 1 and 80),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  active boolean not null default true,
  max_uses integer check (max_uses is null or max_uses > 0),
  uses_count integer not null default 0 check (uses_count >= 0),
  expires_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_invite_links_created_by on public.invite_links (created_by);

alter table public.invite_links enable row level security;

-- 2. Workspace membership allowlist (exactly ONE owner; approved contributors submit requests only)
create table if not exists public.workspace_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null check (char_length(trim(email)) > 0),
  role text not null default 'contributor' check (role in ('owner', 'contributor')),
  invite_id uuid references public.invite_links(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_workspace_single_owner
  on public.workspace_members (role)
  where role = 'owner';

create index if not exists idx_workspace_members_invite_id on public.workspace_members (invite_id);

alter table public.workspace_members enable row level security;

-- Helper predicates in non-exposed private schema (avoid RLS recursion when owner reads workspace_members)
create or replace function private.is_workspace_owner()
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members w
    where w.user_id = (select auth.uid())
      and w.role = 'owner'
  );
$$;

create or replace function private.is_workspace_member()
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members w
    where w.user_id = (select auth.uid())
  );
$$;

revoke execute on function private.is_workspace_owner() from public, anon;
grant execute on function private.is_workspace_owner() to authenticated;
revoke execute on function private.is_workspace_member() from public, anon;
grant execute on function private.is_workspace_member() to authenticated;

drop policy if exists "Members can view own row or owner views all" on public.workspace_members;
create policy "Members can view own row or owner views all"
  on public.workspace_members
  for select
  to authenticated
  using (user_id = (select auth.uid()) or (select private.is_workspace_owner()));

drop policy if exists "Owner can add contributors" on public.workspace_members;
create policy "Owner can add contributors"
  on public.workspace_members
  for insert
  to authenticated
  with check ((select private.is_workspace_owner()) and role = 'contributor');

drop policy if exists "Owner can remove contributors" on public.workspace_members;
create policy "Owner can remove contributors"
  on public.workspace_members
  for delete
  to authenticated
  using ((select private.is_workspace_owner()) and role = 'contributor');

drop policy if exists "Owner manages invite links" on public.invite_links;
create policy "Owner manages invite links"
  on public.invite_links
  for all
  to authenticated
  using ((select private.is_workspace_owner()))
  with check ((select private.is_workspace_owner()));

-- 3. Access requests for signed-in users without an invite link (owner approves/rejects)
create table if not exists public.access_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null check (char_length(trim(email)) > 0),
  note text not null default '' check (char_length(note) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

alter table public.access_requests enable row level security;

drop policy if exists "Users read own access request or owner reads all" on public.access_requests;
create policy "Users read own access request or owner reads all"
  on public.access_requests
  for select
  to authenticated
  using (user_id = (select auth.uid()) or (select private.is_workspace_owner()));

drop policy if exists "Users can create own pending access request" on public.access_requests;
create policy "Users can create own pending access request"
  on public.access_requests
  for insert
  to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending');

drop policy if exists "Owner manages access requests" on public.access_requests;
create policy "Owner manages access requests"
  on public.access_requests
  for update
  to authenticated
  using ((select private.is_workspace_owner()))
  with check ((select private.is_workspace_owner()));

drop policy if exists "Owner deletes access requests" on public.access_requests;
create policy "Owner deletes access requests"
  on public.access_requests
  for delete
  to authenticated
  using ((select private.is_workspace_owner()));

-- 4. Approved Hierarchy members table (empty by default; owner-only writes)
create table if not exists public.family_members (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  name text not null check (char_length(trim(name)) between 1 and 80),
  role text not null default 'Member' check (char_length(role) <= 80),
  gen integer not null check (gen between 0 and 19),
  birth text not null default '' check (char_length(birth) <= 12),
  death text not null default '' check (char_length(death) <= 12),
  terms text not null default '' check (terms in ('', 'm', 'f', 'n')),
  location text not null default '' check (char_length(location) <= 100),
  bio text not null default '' check (char_length(bio) <= 500),
  photo_path text check (photo_path is null or (photo_path ~ '^members/[A-Za-z0-9._-]+$' and photo_path !~ '\.\.')),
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

drop policy if exists "Workspace members can view members" on public.family_members;
create policy "Workspace members can view members"
  on public.family_members
  for select
  to authenticated
  using ((select private.is_workspace_member()));

drop policy if exists "Owner can insert members" on public.family_members;
create policy "Owner can insert members"
  on public.family_members
  for insert
  to authenticated
  with check ((select private.is_workspace_owner()));

drop policy if exists "Owner can update members" on public.family_members;
create policy "Owner can update members"
  on public.family_members
  for update
  to authenticated
  using ((select private.is_workspace_owner()))
  with check ((select private.is_workspace_owner()));

drop policy if exists "Owner can delete members" on public.family_members;
create policy "Owner can delete members"
  on public.family_members
  for delete
  to authenticated
  using ((select private.is_workspace_owner()));

-- 5. Approved parent -> child relationships (owner-only writes)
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

drop policy if exists "Workspace members can view relationships" on public.family_relationships;
create policy "Workspace members can view relationships"
  on public.family_relationships
  for select
  to authenticated
  using ((select private.is_workspace_member()));

drop policy if exists "Owner can insert relationships" on public.family_relationships;
create policy "Owner can insert relationships"
  on public.family_relationships
  for insert
  to authenticated
  with check ((select private.is_workspace_owner()));

drop policy if exists "Owner can delete relationships" on public.family_relationships;
create policy "Owner can delete relationships"
  on public.family_relationships
  for delete
  to authenticated
  using ((select private.is_workspace_owner()));

-- 6. Pending change requests queue (contributors submit; ONLY owner approves into live tree)
create table if not exists public.change_requests (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid not null references auth.users(id) on delete cascade,
  submitted_email text not null check (char_length(trim(submitted_email)) > 0),
  action text not null check (action in ('add_member', 'edit_member', 'link_relation', 'delete_member')),
  target_member_id text references public.family_members(id) on delete set null,
  payload jsonb not null,
  submitter_note text not null default '' check (char_length(submitter_note) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewer_note text not null default '' check (char_length(reviewer_note) <= 300),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_change_requests_status_created on public.change_requests (status, created_at desc);
create index if not exists idx_change_requests_submitted_by on public.change_requests (submitted_by);
create index if not exists idx_change_requests_target_member_id on public.change_requests (target_member_id);
create index if not exists idx_change_requests_reviewed_by on public.change_requests (reviewed_by);

alter table public.change_requests enable row level security;

drop policy if exists "Contributors read own requests or owner reads all" on public.change_requests;
create policy "Contributors read own requests or owner reads all"
  on public.change_requests
  for select
  to authenticated
  using (submitted_by = (select auth.uid()) or (select private.is_workspace_owner()));

drop policy if exists "Workspace members can submit pending requests" on public.change_requests;
create policy "Workspace members can submit pending requests"
  on public.change_requests
  for insert
  to authenticated
  with check (
    (select private.is_workspace_member())
    and submitted_by = (select auth.uid())
    and status = 'pending'
    and reviewed_by is null
    and reviewed_at is null
  );

drop policy if exists "Owner can review requests" on public.change_requests;
create policy "Owner can review requests"
  on public.change_requests
  for update
  to authenticated
  using ((select private.is_workspace_owner()))
  with check ((select private.is_workspace_owner()));

drop policy if exists "Owner or submitter withdraws pending request" on public.change_requests;
create policy "Owner or submitter withdraws pending request"
  on public.change_requests
  for delete
  to authenticated
  using (
    (select private.is_workspace_owner())
    or (submitted_by = (select auth.uid()) and status = 'pending')
  );

-- 7. Workspace settings (private singleton row; owner updates)
create table if not exists public.tree_settings (
  id integer primary key check (id = 1),
  family_title text not null default 'Hierarchy' check (char_length(trim(family_title)) between 1 and 80),
  default_theme text not null default 'dark' check (default_theme in ('dark', 'light', 'system')),
  default_palette text not null default 'rainbow' check (default_palette in ('rainbow', 'members', 'ocean', 'sunset', 'forest')),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create index if not exists idx_tree_settings_updated_by on public.tree_settings (updated_by);

alter table public.tree_settings enable row level security;

drop policy if exists "Workspace members can view settings" on public.tree_settings;
create policy "Workspace members can view settings"
  on public.tree_settings
  for select
  to authenticated
  using ((select private.is_workspace_member()));

drop policy if exists "Owner can update settings" on public.tree_settings;
create policy "Owner can update settings"
  on public.tree_settings
  for update
  to authenticated
  using ((select private.is_workspace_owner()))
  with check ((select private.is_workspace_owner()));

insert into public.tree_settings (id, family_title, default_theme, default_palette)
values (1, 'Hierarchy', 'dark', 'rainbow')
on conflict (id) do nothing;

-- 8. Updated metadata trigger (SECURITY INVOKER)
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

-- 9. Atomic generation shift helper (owner-only, SECURITY INVOKER -> respects RLS)
create or replace function public.shift_generations_up()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not (select private.is_workspace_owner()) then
    raise exception 'Only the Hierarchy owner can shift generations.'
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

-- 10. Redeem shareable invite link RPC (SECURITY DEFINER, strictly validates auth.uid() & token hash)
create or replace function public.redeem_invite(invite_token text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_existing_role text;
  v_hash text;
  v_invite record;
begin
  if v_uid is null then
    raise exception 'Sign in first to use this invite link.'
      using errcode = '42501';
  end if;

  select role into v_existing_role from public.workspace_members where user_id = v_uid;
  if v_existing_role is not null then
    return v_existing_role;
  end if;

  if invite_token is null or char_length(trim(invite_token)) < 16 then
    raise exception 'This invite link is invalid.'
      using errcode = '22023';
  end if;

  v_hash := encode(sha256(convert_to(trim(invite_token), 'utf8')), 'hex');

  select * into v_invite
  from public.invite_links
  where token_hash = v_hash
    and active = true
    and (expires_at is null or expires_at > now())
    and (max_uses is null or uses_count < max_uses)
  for update;

  if not found then
    raise exception 'This invite link is invalid, paused, or expired.'
      using errcode = '42501';
  end if;

  select lower(email) into v_email from auth.users where id = v_uid;

  insert into public.workspace_members (user_id, email, role, invite_id)
  values (v_uid, coalesce(v_email, 'contributor'), 'contributor', v_invite.id)
  on conflict (user_id) do nothing;

  update public.invite_links set uses_count = uses_count + 1 where id = v_invite.id;
  update public.access_requests set status = 'approved' where user_id = v_uid;

  return 'contributor';
end;
$$;

revoke execute on function public.redeem_invite(text) from public, anon;
grant execute on function public.redeem_invite(text) to authenticated;

-- 11. Automatic single-owner bootstrap strictly for confirmed msms5476m@gmail.com account
create or replace function private.bootstrap_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email_confirmed_at is not null
     and lower(new.email) = 'msms5476m@gmail.com'
     and not exists (select 1 from public.workspace_members where role = 'owner') then
    insert into public.workspace_members (user_id, email, role)
    values (new.id, lower(new.email), 'owner')
    on conflict (user_id) do update set role = 'owner';
  end if;
  return new;
end;
$$;

revoke execute on function private.bootstrap_owner() from public, anon, authenticated;

drop trigger if exists trg_bootstrap_owner on auth.users;
create trigger trg_bootstrap_owner
  after insert or update of email_confirmed_at on auth.users
  for each row execute function private.bootstrap_owner();

-- 12. Explicit Data API grants (ZERO anonymous access to ANY table)
grant usage on schema public to authenticated;
revoke usage on schema public from anon;

revoke all on public.invite_links from public, anon;
grant select, insert, update, delete on public.invite_links to authenticated;

revoke all on public.workspace_members from public, anon;
grant select, insert, delete on public.workspace_members to authenticated;

revoke all on public.access_requests from public, anon;
grant select, insert, update, delete on public.access_requests to authenticated;

revoke all on public.family_members from public, anon;
grant select, insert, update, delete on public.family_members to authenticated;

revoke all on public.family_relationships from public, anon;
grant select, insert, delete on public.family_relationships to authenticated;

revoke all on public.change_requests from public, anon;
grant select, insert, update, delete on public.change_requests to authenticated;

revoke all on public.tree_settings from public, anon;
grant select, update on public.tree_settings to authenticated;

-- 13. PRIVATE Storage bucket for portraits (signed URLs only; quarantined requests/<uid>/ folder)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'portraits',
  'portraits',
  false,
  716800,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Workspace members download live portraits or own requests" on storage.objects;
create policy "Workspace members download live portraits or own requests"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'portraits'
    and (
      (select private.is_workspace_owner())
      or (
        (select private.is_workspace_member())
        and (
          (storage.foldername(name))[1] = 'members'
          or (
            (storage.foldername(name))[1] = 'requests'
            and (storage.foldername(name))[2] = (select auth.uid())::text
          )
        )
      )
    )
  );

drop policy if exists "Owner uploads live portraits or contributor uploads request photo" on storage.objects;
create policy "Owner uploads live portraits or contributor uploads request photo"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'portraits'
    and name !~ '\.\.'
    and (
      (
        (select private.is_workspace_owner())
        and name ~ '^(members|requests)/[A-Za-z0-9._/-]+$'
      )
      or (
        (select private.is_workspace_member())
        and (storage.foldername(name))[1] = 'requests'
        and (storage.foldername(name))[2] = (select auth.uid())::text
      )
    )
  );

drop policy if exists "Owner updates portraits" on storage.objects;
create policy "Owner updates portraits"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'portraits' and (select private.is_workspace_owner()))
  with check (bucket_id = 'portraits' and name !~ '\.\.' and (select private.is_workspace_owner()));

drop policy if exists "Owner deletes any portrait or contributor deletes own pending photo" on storage.objects;
create policy "Owner deletes any portrait or contributor deletes own pending photo"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'portraits'
    and (
      (select private.is_workspace_owner())
      or (
        (storage.foldername(name))[1] = 'requests'
        and (storage.foldername(name))[2] = (select auth.uid())::text
      )
    )
  );

-- 14. Realtime live sync (RLS-enforced)
do $$
declare
  t text;
begin
  foreach t in array array['family_members','family_relationships','tree_settings','change_requests','access_requests'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
