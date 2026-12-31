-- Atomic owner-only edits, exact graph generations and least-privilege grants.
begin;

-- Existing explicit policies remain intact. TRUNCATE bypasses row-level security.
revoke truncate, references, trigger on public.invite_links, public.workspace_members,
  public.access_requests, public.family_members, public.family_relationships,
  public.change_requests, public.tree_settings from authenticated;
revoke update on public.workspace_members, public.family_relationships from authenticated;
revoke insert, delete on public.tree_settings from authenticated;

create or replace function private.normalize_hierarchy_generations()
returns integer
language plpgsql security invoker set search_path = ''
as $$
declare
  seen jsonb := '{}'::jsonb;
  component text[];
  queue text[];
  seed record;
  edge record;
  curr text;
  level_now integer;
  proposed integer;
  low integer;
  high integer;
  idx integer;
  changed integer := 0;
  n integer;
begin
  if current_user <> 'postgres' and not (select private.is_workspace_owner()) then
    raise exception 'Owner access required.' using errcode='42501';
  end if;
  -- Serialize structural mutations; reject rather than silently truncate large trees.
  lock table public.family_members, public.family_relationships in share row exclusive mode;
  select count(*) into n from public.family_members;
  if n > 1000 then raise exception 'Hierarchy exceeds the 1,000-member safety limit.'; end if;
  if exists (select 1 from public.family_relationships group by child_id having count(*)>2) then
    raise exception 'A member may have at most two parents.';
  end if;
  if exists (select 1 from public.family_members a join public.family_members b on b.id=a.spouse_id
             where b.spouse_id is distinct from a.id) then
    raise exception 'Partner connections must be reciprocal.';
  end if;
  for seed in select id,gen from public.family_members order by gen,id loop
    if seen ? seed.id then continue; end if;
    queue := array[seed.id];
    component := array[seed.id];
    seen := jsonb_set(seen,array[seed.id],to_jsonb(0));
    idx := 1; low := 0; high := 0;
    while idx <= cardinality(queue) loop
      curr := queue[idx]; idx := idx+1;
      level_now := (seen->>curr)::integer;
      for edge in
        select child_id as target,1 as delta from public.family_relationships where parent_id=curr
        union
        select parent_id,-1 from public.family_relationships where child_id=curr
        union
        select spouse_id,0 from public.family_members where id=curr and spouse_id is not null
      loop
        proposed := level_now + edge.delta;
        if seen ? edge.target then
          if (seen->>edge.target)::integer <> proposed then
            raise exception 'These connections give incompatible generations. Check the parent and partner links.';
          end if;
        else
          seen := jsonb_set(seen,array[edge.target],to_jsonb(proposed));
          queue := array_append(queue,edge.target);
          component := array_append(component,edge.target);
          low := least(low,proposed); high := greatest(high,proposed);
        end if;
      end loop;
    end loop;
    if high-low > 19 then raise exception 'A connected family can contain at most 20 generations.'; end if;
    -- An unconnected record retains its selected generation; connected family starts at Gen 1.
    if cardinality(component)>1 then
      update public.family_members m set gen=(seen->>m.id)::integer-low
        where m.id=any(component) and m.gen is distinct from (seen->>m.id)::integer-low;
      get diagnostics n = row_count; changed := changed+n;
    end if;
  end loop;
  return changed;
end;
$$;
revoke all on function private.normalize_hierarchy_generations() from public, anon, authenticated;
grant execute on function private.normalize_hierarchy_generations() to authenticated;

create or replace function private.hierarchy_set_partner(p_id text,p_partner text)
returns void language plpgsql security invoker set search_path=''
as $$
begin
  if not (select private.is_workspace_owner()) then raise exception 'Owner access required.' using errcode='42501'; end if;
  if p_partner=p_id then raise exception 'A member cannot be their own partner.'; end if;
  if p_partner is not null and not exists(select 1 from public.family_members where id=p_partner and (spouse_id is null or spouse_id=p_id)) then
    raise exception 'The partner is missing or already has a different partner.';
  end if;
  update public.family_members set spouse_id=null where spouse_id=p_id and id is distinct from p_partner;
  update public.family_members set spouse_id=p_partner where id=p_id and spouse_id is distinct from p_partner;
  if p_partner is not null then
    update public.family_members set spouse_id=p_id where id=p_partner and spouse_id is distinct from p_id;
  end if;
end;
$$;
revoke all on function private.hierarchy_set_partner(text,text) from public, anon, authenticated;
grant execute on function private.hierarchy_set_partner(text,text) to authenticated;

create or replace function private.hierarchy_apply_link(p_anchor text,p_target text,p_type text,p_include_partner boolean)
returns void language plpgsql security invoker set search_path=''
as $$
declare other_partner text;
begin
  if not (select private.is_workspace_owner()) then raise exception 'Owner access required.' using errcode='42501'; end if;
  if p_anchor is null or p_target is null or p_anchor=p_target or
     not exists(select 1 from public.family_members where id=p_anchor) or
     not exists(select 1 from public.family_members where id=p_target) then
    raise exception 'Select two different existing members.';
  end if;
  case p_type
  when 'partner' then
    if exists(select 1 from public.family_members where id=p_anchor and spouse_id is not null and spouse_id<>p_target) then
      raise exception 'This member already has a partner.';
    end if;
    perform private.hierarchy_set_partner(p_anchor,p_target);
  when 'parent' then
    insert into public.family_relationships(parent_id,child_id) values(p_target,p_anchor) on conflict do nothing;
  when 'child' then
    insert into public.family_relationships(parent_id,child_id) values(p_anchor,p_target) on conflict do nothing;
    if p_include_partner then
      select spouse_id into other_partner from public.family_members where id=p_anchor;
      if other_partner is not null then
        insert into public.family_relationships(parent_id,child_id) values(other_partner,p_target) on conflict do nothing;
      end if;
    end if;
  else raise exception 'Invalid relationship type.';
  end case;
end;
$$;
revoke all on function private.hierarchy_apply_link(text,text,text,boolean) from public, anon, authenticated;
grant execute on function private.hierarchy_apply_link(text,text,text,boolean) to authenticated;

-- Single read snapshot for the tree, excluding private account/approval information.
create or replace function public.hierarchy_snapshot()
returns jsonb language plpgsql stable security invoker set search_path=''
as $$
begin
  if not (select private.is_workspace_member()) then raise exception 'Member access required.' using errcode='42501'; end if;
  return jsonb_build_object(
    'members',coalesce((select jsonb_agg(jsonb_build_object(
      'id',m.id,'name',m.name,'role',m.role,'gen',m.gen,'birth',m.birth,'death',m.death,
      'terms',m.terms,'location',m.location,'bio',m.bio,'photo_path',m.photo_path,
      'connection_color',m.connection_color,'spouse_id',m.spouse_id,'sort_order',m.sort_order,
      'created_at',m.created_at) order by m.gen,m.sort_order,m.created_at,m.id)
      from public.family_members m),'[]'::jsonb),
    'relationships',coalesce((select jsonb_agg(jsonb_build_object('parent_id',r.parent_id,'child_id',r.child_id) order by r.parent_id,r.child_id)
      from public.family_relationships r),'[]'::jsonb),
    'settings',(select jsonb_build_object('id',t.id,'family_title',t.family_title,'default_theme',t.default_theme,
      'default_palette',t.default_palette,'updated_at',t.updated_at) from public.tree_settings t where id=1)
  );
end;
$$;
revoke all on function public.hierarchy_snapshot() from public,anon,authenticated;
grant execute on function public.hierarchy_snapshot() to authenticated;

create or replace function public.hierarchy_save_member(
 p_member jsonb,p_parents text[],p_is_new boolean,
 p_anchor text default null,p_type text default null,p_include_partner boolean default false)
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare m public.family_members; pid text;
begin
  if not (select private.is_workspace_owner()) then raise exception 'Owner access required.' using errcode='42501'; end if;
  lock table public.family_members,public.family_relationships in share row exclusive mode;
  if (p_anchor is null)<>(p_type is null) or (p_type is not null and not p_is_new) then
    raise exception 'Invalid save operation.';
  end if;
  m := jsonb_populate_record(null::public.family_members,p_member);
  if m.id is null or m.name is null or m.gen is null then raise exception 'Name and generation are required.'; end if;
  if cardinality(coalesce(p_parents,array[]::text[]))>2 then raise exception 'Choose at most two parents.'; end if;
  if p_is_new then
    insert into public.family_members(id,name,role,gen,birth,death,terms,location,bio,photo_path,connection_color,sort_order)
    values(m.id,m.name,m.role,m.gen,m.birth,m.death,m.terms,m.location,m.bio,m.photo_path,m.connection_color,m.sort_order);
  else
    update public.family_members set name=m.name,role=m.role,gen=m.gen,birth=m.birth,death=m.death,
       terms=m.terms,location=m.location,bio=m.bio,photo_path=m.photo_path,connection_color=m.connection_color
       where id=m.id;
    if not found then raise exception 'This member no longer exists. Refresh the tree.'; end if;
  end if;
  if p_type is null then
    perform private.hierarchy_set_partner(m.id,m.spouse_id);
    -- Only replace this person's parent edges, never unrelated family records.
    delete from public.family_relationships where child_id=m.id and not(parent_id=any(coalesce(p_parents,array[]::text[])));
    foreach pid in array coalesce(p_parents,array[]::text[]) loop
      insert into public.family_relationships(parent_id,child_id) values(pid,m.id) on conflict do nothing;
    end loop;
  else
    perform private.hierarchy_apply_link(p_anchor,m.id,p_type,p_include_partner);
  end if;
  perform private.normalize_hierarchy_generations();
  return public.hierarchy_snapshot();
end;
$$;
revoke all on function public.hierarchy_save_member(jsonb,text[],boolean,text,text,boolean) from public,anon,authenticated;
grant execute on function public.hierarchy_save_member(jsonb,text[],boolean,text,text,boolean) to authenticated;

create or replace function public.hierarchy_link_members(
 p_anchor text,p_target text,p_type text,p_include_partner boolean default false,
 p_target_terms text default null,p_target_role text default null)
returns jsonb language plpgsql security invoker set search_path=''
as $$
begin
  if not (select private.is_workspace_owner()) then raise exception 'Owner access required.' using errcode='42501'; end if;
  lock table public.family_members,public.family_relationships in share row exclusive mode;
  perform private.hierarchy_apply_link(p_anchor,p_target,p_type,p_include_partner);
  if p_target_terms is not null or p_target_role is not null then
    update public.family_members set terms=coalesce(p_target_terms,terms),role=coalesce(p_target_role,role) where id=p_target;
  end if;
  perform private.normalize_hierarchy_generations();
  return public.hierarchy_snapshot();
end;
$$;
revoke all on function public.hierarchy_link_members(text,text,text,boolean,text,text) from public,anon,authenticated;
grant execute on function public.hierarchy_link_members(text,text,text,boolean,text,text) to authenticated;

create or replace function public.hierarchy_remove_member(p_id text)
returns jsonb language plpgsql security invoker set search_path=''
as $$
begin
  if not (select private.is_workspace_owner()) then raise exception 'Owner access required.' using errcode='42501'; end if;
  lock table public.family_members,public.family_relationships in share row exclusive mode;
  delete from public.family_members where id=p_id;
  if not found then raise exception 'This member no longer exists. Refresh the tree.'; end if;
  perform private.normalize_hierarchy_generations();
  return public.hierarchy_snapshot();
end;
$$;
revoke all on function public.hierarchy_remove_member(text) from public,anon,authenticated;
grant execute on function public.hierarchy_remove_member(text) to authenticated;

-- The existing confirmed backup restore now has a single atomic database transaction.
create or replace function public.hierarchy_restore_members(p_entries jsonb)
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare e jsonb; m public.family_members; pid text; ids text[] := array[]::text[];
begin
  if not (select private.is_workspace_owner()) then raise exception 'Owner access required.' using errcode='42501'; end if;
  if jsonb_typeof(p_entries) is distinct from 'array' or jsonb_array_length(p_entries) not between 1 and 1000 then raise exception 'Invalid backup size.'; end if;
  lock table public.family_members,public.family_relationships in share row exclusive mode;
  -- Keep all original rows until validation and the transaction succeed.
  for e in select value from jsonb_array_elements(p_entries) loop
    m := jsonb_populate_record(null::public.family_members,e->'member');
    if m.id is null or m.id=any(ids) or jsonb_typeof(e->'parents') is distinct from 'array' or jsonb_array_length(e->'parents')>2 then raise exception 'Invalid or duplicate backup member.'; end if;
    ids := array_append(ids,m.id);
    insert into public.family_members(id,name,role,gen,birth,death,terms,location,bio,photo_path,connection_color,sort_order)
    values(m.id,m.name,m.role,m.gen,m.birth,m.death,m.terms,m.location,m.bio,m.photo_path,m.connection_color,m.sort_order)
    on conflict(id) do update set name=excluded.name,role=excluded.role,gen=excluded.gen,birth=excluded.birth,
      death=excluded.death,terms=excluded.terms,location=excluded.location,bio=excluded.bio,
      photo_path=excluded.photo_path,connection_color=excluded.connection_color,sort_order=excluded.sort_order,spouse_id=null;
  end loop;
  delete from public.family_relationships;
  for e in select value from jsonb_array_elements(p_entries) loop
    m := jsonb_populate_record(null::public.family_members,e->'member');
    if m.spouse_id is not null then
      if not m.spouse_id=any(ids) or not exists(select 1 from jsonb_array_elements(p_entries) t where t->'member'->>'id'=m.spouse_id and t->'member'->>'spouse_id'=m.id) then
        raise exception 'Backup partner connections must be reciprocal.';
      end if;
      update public.family_members set spouse_id=m.spouse_id where id=m.id;
    end if;
    for pid in select jsonb_array_elements_text(e->'parents') loop
      if not pid=any(ids) then raise exception 'Backup contains an unknown parent.'; end if;
      insert into public.family_relationships(parent_id,child_id) values(pid,m.id) on conflict do nothing;
    end loop;
  end loop;
  delete from public.family_members where not(id=any(ids));
  perform private.normalize_hierarchy_generations();
  return public.hierarchy_snapshot();
end;
$$;
revoke all on function public.hierarchy_restore_members(jsonb) from public,anon,authenticated;
grant execute on function public.hierarchy_restore_members(jsonb) to authenticated;

-- Existing graph was audited as consistent apart from stored generation values.
-- Repair derived values in the same transaction; no names, portraits, or edges changed.
select private.normalize_hierarchy_generations();
notify pgrst, 'reload schema';
commit;
