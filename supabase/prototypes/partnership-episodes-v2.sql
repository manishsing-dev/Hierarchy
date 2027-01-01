-- ISOLATED QA PROTOTYPE ONLY. Not a deployable migration. Never apply to production.
begin;
do $$
begin
 if current_setting('hierarchy.qa_only',true) is distinct from 'isolated-fictional-fixture' then
  raise exception 'This draft requires an isolated fictional QA session.';
 end if;
end $$;
lock table public.family_members,public.family_relationships,public.family_former_partnerships in share row exclusive mode;
do $$
begin
 if exists(select 1 from public.family_members a left join public.family_members b on b.id=a.spouse_id
  where a.spouse_id is not null and (b.id is null or b.spouse_id is distinct from a.id)) then
  raise exception 'Legacy partner pointers disagree. Review before migration.';
 end if;
end $$;

-- Preserve unknown, year-only, and exact dates. Invalid input fails before mutation.
create function private.hierarchy_v2_date_range(p_value text)
returns daterange language plpgsql immutable security invoker set search_path='' as $$
declare y integer; d date;
begin
 if p_value='' then return null; end if;
 if p_value !~ '^[0-9]{4}(-[0-9]{2}-[0-9]{2})?$' then raise exception 'Invalid partnership date.'; end if;
 y:=substring(p_value from 1 for 4)::integer;
 if y not between 1000 and 2100 then raise exception 'Partnership date outside supported range.'; end if;
 if length(p_value)=4 then return daterange(make_date(y,1,1),make_date(y+1,1,1),'[)'); end if;
 begin
  d:=p_value::date;
 exception when datetime_field_overflow or invalid_datetime_format then
  raise exception 'Invalid partnership calendar date.';
 end;
 return daterange(d,d+1,'[)');
end $$;
revoke all on function private.hierarchy_v2_date_range(text) from public,anon,authenticated;

create table private.hierarchy_partnership_episodes_v2 (
 id uuid primary key default gen_random_uuid(),
 member_a text not null references public.family_members(id) on delete restrict,
 member_b text not null references public.family_members(id) on delete restrict,
 state text not null check(state in ('active','separated','divorced','ended_by_death','ended')),
 started_on text not null default '',
 ended_on text not null default '',
 source text not null check(source in ('legacy_current','legacy_former','v2')),
 legacy_former_id uuid unique references public.family_former_partnerships(id) on delete restrict,
 revision integer not null default 1 check(revision>0),
 recorded_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 updated_by uuid references auth.users(id) on delete set null,
 check(member_a<member_b),
 check(state<>'active' or ended_on=''),
 check((source='legacy_former')=(legacy_former_id is not null)),
 check(private.hierarchy_v2_date_range(started_on) is null
    or private.hierarchy_v2_date_range(ended_on) is null
    or lower(private.hierarchy_v2_date_range(started_on)) < upper(private.hierarchy_v2_date_range(ended_on)))
);
create unique index hierarchy_v2_active_pair on private.hierarchy_partnership_episodes_v2(member_a,member_b) where state='active';
create index hierarchy_v2_member_a on private.hierarchy_partnership_episodes_v2(member_a);
create index hierarchy_v2_member_b on private.hierarchy_partnership_episodes_v2(member_b);
alter table private.hierarchy_partnership_episodes_v2 enable row level security;
create policy "Workspace reads partnership episodes" on private.hierarchy_partnership_episodes_v2 for select to authenticated using ((select private.is_workspace_member()));
revoke all on table private.hierarchy_partnership_episodes_v2 from public,anon,authenticated;
grant select on table private.hierarchy_partnership_episodes_v2 to authenticated;

create table private.hierarchy_partnership_audit_v2(
 id bigint generated always as identity primary key,
 episode_id uuid not null references private.hierarchy_partnership_episodes_v2(id) on delete restrict,
 action text not null check(action in ('create','end')),
 actor_id uuid references auth.users(id) on delete set null,
 prior_state text,
 next_state text not null,
 revision integer not null,
 recorded_at timestamptz not null default now()
);
alter table private.hierarchy_partnership_audit_v2 enable row level security;
create policy "Owner reads partnership audit" on private.hierarchy_partnership_audit_v2 for select to authenticated using ((select private.is_workspace_owner()));
revoke all on table private.hierarchy_partnership_audit_v2 from public,anon,authenticated;
grant select on table private.hierarchy_partnership_audit_v2 to authenticated;

-- One active episode per reciprocal old pair. Do not infer when it began or ended.
insert into private.hierarchy_partnership_episodes_v2(member_a,member_b,state,source)
select a.id,b.id,'active','legacy_current' from public.family_members a join public.family_members b on b.id=a.spouse_id where a.id<b.id;
-- Each historical record is separate; its identity, recorded time and precise end date survive.
insert into private.hierarchy_partnership_episodes_v2(id,member_a,member_b,state,ended_on,source,legacy_former_id,recorded_at,updated_at)
select id,member_a,member_b,status,coalesce(to_char(ended_on,'YYYY-MM-DD'),''),'legacy_former',id,recorded_at,recorded_at from public.family_former_partnerships;

-- Freeze old graph writes/read RPC during this isolated versioned contract test.
-- This is intentionally NOT a production cutover plan: v2 member/parent/restore
-- operations and every client must be ported before activation.
revoke insert,update,delete,truncate,references,trigger on public.family_members,public.family_relationships,public.family_former_partnerships from public,anon,authenticated;
revoke execute on function public.hierarchy_snapshot(),public.hierarchy_save_member(jsonb,text[],boolean,text,text,boolean),public.hierarchy_link_members(text,text,text,boolean,text,text),public.hierarchy_remove_member(text),public.hierarchy_restore_members(jsonb),public.hierarchy_history_undo(bigint),public.hierarchy_merge_duplicates(text,text),public.hierarchy_end_partnership(text,text,text,date),public.shift_generations_up() from public,anon,authenticated;
revoke execute on function private.normalize_hierarchy_generations(),private.hierarchy_set_partner(text,text),private.hierarchy_apply_link(text,text,text,boolean) from public,anon,authenticated;

-- Explicit scoped read only. No old single-spouse pointer returned to v2.
create function public.hierarchy_snapshot_v2()
returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
 if not (select private.is_workspace_member()) then raise exception 'Member access required.' using errcode='42501'; end if;
 return jsonb_build_object(
  'schema_version',2,
  'members',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'role',m.role,'gen',m.gen,'birth',m.birth,'death',m.death,'terms',m.terms,'location',m.location,'bio',m.bio,'photo_path',m.photo_path,'connection_color',m.connection_color,'sort_order',m.sort_order) order by m.gen,m.sort_order,m.created_at,m.id) from public.family_members m),'[]'::jsonb),
  'relationships',coalesce((select jsonb_agg(jsonb_build_object('parent_id',r.parent_id,'child_id',r.child_id) order by r.parent_id,r.child_id) from public.family_relationships r),'[]'::jsonb),
  'partnerships',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'a',e.member_a,'b',e.member_b,'state',e.state,'startedOn',e.started_on,'endedOn',e.ended_on,'revision',e.revision,'source',e.source) order by e.recorded_at,e.id) from private.hierarchy_partnership_episodes_v2 e),'[]'::jsonb),
  'settings',(select jsonb_build_object('id',t.id,'family_title',t.family_title,'default_theme',t.default_theme,'default_palette',t.default_palette) from public.tree_settings t where id=1)
 );
end $$;
revoke all on function public.hierarchy_snapshot_v2() from public,anon,authenticated;
grant execute on function public.hierarchy_snapshot_v2() to authenticated;

create or replace function private.normalize_hierarchy_generations_v2()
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
  if not (select private.is_workspace_owner()) then
    raise exception 'Owner access required.' using errcode='42501';
  end if;
  -- Serialize structural mutations; reject rather than silently truncate large trees.
  lock table public.family_members, public.family_relationships, private.hierarchy_partnership_episodes_v2 in share row exclusive mode;
  select count(*) into n from public.family_members;
  if n > 1000 then raise exception 'Hierarchy exceeds the 1,000-member safety limit.'; end if;
  if exists (select 1 from public.family_relationships group by child_id having count(*)>2) then
    raise exception 'A member may have at most two parents.';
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
        select member_b,0 from private.hierarchy_partnership_episodes_v2 where member_a=curr and state='active'
        union
        select member_a,0 from private.hierarchy_partnership_episodes_v2 where member_b=curr and state='active'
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
revoke all on function private.normalize_hierarchy_generations_v2() from public, anon, authenticated;


-- Private definer functions are intentionally narrow and check the caller's
-- existing owner membership explicitly before reading, locking or writing.
create function private.hierarchy_create_episode_v2(p_a text,p_b text,p_state text,p_started text,p_ended text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare e private.hierarchy_partnership_episodes_v2;
begin
 if not (select private.is_workspace_owner()) then raise exception 'Owner access required.' using errcode='42501'; end if;
 lock table public.family_members,public.family_relationships,private.hierarchy_partnership_episodes_v2 in share row exclusive mode;
 if p_a is null or p_b is null or p_a=p_b then raise exception 'Choose two different recorded people.'; end if;
 if not exists(select 1 from public.family_members where id=p_a) or not exists(select 1 from public.family_members where id=p_b) then raise exception 'A selected person no longer exists.'; end if;
 if p_state not in ('active','separated','divorced','ended_by_death','ended') or p_state is null then raise exception 'Invalid partnership status.'; end if;
 perform private.hierarchy_v2_date_range(coalesce(p_started,''));
 perform private.hierarchy_v2_date_range(coalesce(p_ended,''));
 insert into private.hierarchy_partnership_episodes_v2(member_a,member_b,state,started_on,ended_on,source,updated_by)
 values(least(p_a,p_b),greatest(p_a,p_b),p_state,coalesce(p_started,''),coalesce(p_ended,''),'v2',auth.uid())
 returning * into e;
 perform private.normalize_hierarchy_generations_v2();
 insert into private.hierarchy_partnership_audit_v2(episode_id,action,actor_id,next_state,revision)
 values(e.id,'create',auth.uid(),e.state,e.revision);
 return public.hierarchy_snapshot_v2();
end $$;

create function private.hierarchy_end_episode_v2(p_id uuid,p_expected_revision integer,p_state text,p_ended text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare e private.hierarchy_partnership_episodes_v2;
begin
 if not (select private.is_workspace_owner()) then raise exception 'Owner access required.' using errcode='42501'; end if;
 lock table public.family_members,public.family_relationships,private.hierarchy_partnership_episodes_v2 in share row exclusive mode;
 if p_state not in ('separated','divorced','ended_by_death','ended') or p_state is null then raise exception 'Choose an ended partnership status.'; end if;
 perform private.hierarchy_v2_date_range(coalesce(p_ended,''));
 update private.hierarchy_partnership_episodes_v2
 set state=p_state,ended_on=coalesce(p_ended,''),revision=revision+1,updated_at=now(),updated_by=auth.uid()
 where id=p_id and revision=p_expected_revision and state='active' returning * into e;
 if not found then raise exception 'This partnership changed or is no longer active. Refresh first.'; end if;
 perform private.normalize_hierarchy_generations_v2();
 insert into private.hierarchy_partnership_audit_v2(episode_id,action,actor_id,prior_state,next_state,revision)
 values(e.id,'end',auth.uid(),'active',e.state,e.revision);
 return public.hierarchy_snapshot_v2();
end $$;
revoke all on function private.hierarchy_create_episode_v2(text,text,text,text,text),private.hierarchy_end_episode_v2(uuid,integer,text,text) from public,anon,authenticated;
grant execute on function private.hierarchy_create_episode_v2(text,text,text,text,text),private.hierarchy_end_episode_v2(uuid,integer,text,text) to authenticated;
-- Public RPCs run as invoker; validated private operations perform only their narrowly scoped writes.
create function public.hierarchy_create_episode_v2(p_a text,p_b text,p_state text,p_started text default '',p_ended text default '')
returns jsonb language sql security invoker set search_path='' as $$
select private.hierarchy_create_episode_v2(p_a,p_b,p_state,p_started,p_ended)
$$;
create function public.hierarchy_end_episode_v2(p_id uuid,p_expected_revision integer,p_state text,p_ended text default '')
returns jsonb language sql security invoker set search_path='' as $$
select private.hierarchy_end_episode_v2(p_id,p_expected_revision,p_state,p_ended)
$$;
revoke all on function public.hierarchy_create_episode_v2(text,text,text,text,text),public.hierarchy_end_episode_v2(uuid,integer,text,text) from public,anon,authenticated;
grant execute on function public.hierarchy_create_episode_v2(text,text,text,text,text),public.hierarchy_end_episode_v2(uuid,integer,text,text) to authenticated;

-- Versioned child creation requires an explicit other-parent decision. Null
-- means unknown/not recorded; no current or former partnership is consulted.
create function private.hierarchy_create_child_v2(
 p_id text,p_name text,p_parent_a text,p_parent_b text,p_birth text,p_death text,p_terms text,p_role text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not (select private.is_workspace_owner()) then raise exception 'Owner access required.' using errcode='42501'; end if;
 lock table public.family_members,public.family_relationships,private.hierarchy_partnership_episodes_v2 in share row exclusive mode;
 if p_id is null or p_id !~ '^[A-Za-z0-9_-]{1,80}$' or p_name is null or length(trim(p_name)) not between 1 and 80 then raise exception 'Valid child ID and name required.'; end if;
 if p_parent_a is null or p_parent_a=p_id or p_parent_b=p_id or p_parent_b=p_parent_a then raise exception 'Choose distinct recorded parents.'; end if;
 if not exists(select 1 from public.family_members where id=p_parent_a)
 or (p_parent_b is not null and not exists(select 1 from public.family_members where id=p_parent_b)) then raise exception 'A selected parent no longer exists.'; end if;
 perform private.hierarchy_v2_date_range(coalesce(p_birth,''));
 perform private.hierarchy_v2_date_range(coalesce(p_death,''));
 if private.hierarchy_v2_date_range(coalesce(p_birth,'')) is not null and private.hierarchy_v2_date_range(coalesce(p_death,'')) is not null
  and lower(private.hierarchy_v2_date_range(p_birth))>=upper(private.hierarchy_v2_date_range(p_death)) then raise exception 'Death precedes birth.'; end if;
 insert into public.family_members(id,name,role,gen,birth,death,terms)
 values(p_id,trim(p_name),coalesce(nullif(trim(p_role),''),'Member'),0,coalesce(p_birth,''),coalesce(p_death,''),coalesce(p_terms,''));
 insert into public.family_relationships(parent_id,child_id) values(p_parent_a,p_id);
 if p_parent_b is not null then insert into public.family_relationships(parent_id,child_id) values(p_parent_b,p_id); end if;
 perform private.normalize_hierarchy_generations_v2();
 return public.hierarchy_snapshot_v2();
end $$;

-- Replace only one child's explicitly reviewed parent edges; compare the exact
-- expected parent set so an older browser cannot overwrite newer parentage.
create function private.hierarchy_set_child_parents_v2(p_child text,p_expected text[],p_parent_a text,p_parent_b text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare prior text[]; expected text[];
begin
 if not (select private.is_workspace_owner()) then raise exception 'Owner access required.' using errcode='42501'; end if;
 lock table public.family_members,public.family_relationships,private.hierarchy_partnership_episodes_v2 in share row exclusive mode;
 if p_child is null or not exists(select 1 from public.family_members where id=p_child) then raise exception 'Child no longer exists.'; end if;
 if p_expected is null or cardinality(p_expected)>2 or array_position(p_expected,null) is not null then raise exception 'Provide the reviewed previous parent set.'; end if;
 select coalesce(array_agg(parent_id order by parent_id),'{}'::text[]) into prior from public.family_relationships where child_id=p_child;
 select coalesce(array_agg(x order by x),'{}'::text[]) into expected from unnest(p_expected) as t(x);
 if prior is distinct from expected then raise exception 'Parent connections changed. Refresh before saving.'; end if;
 if p_parent_a is null or p_parent_a=p_child or p_parent_b=p_child or p_parent_b=p_parent_a then raise exception 'Choose distinct recorded parents.'; end if;
 if not exists(select 1 from public.family_members where id=p_parent_a)
 or (p_parent_b is not null and not exists(select 1 from public.family_members where id=p_parent_b)) then raise exception 'A selected parent no longer exists.'; end if;
 delete from public.family_relationships where child_id=p_child and parent_id<>p_parent_a and (p_parent_b is null or parent_id<>p_parent_b);
 insert into public.family_relationships(parent_id,child_id) values(p_parent_a,p_child) on conflict do nothing;
 if p_parent_b is not null then insert into public.family_relationships(parent_id,child_id) values(p_parent_b,p_child) on conflict do nothing; end if;
 perform private.normalize_hierarchy_generations_v2();
 return public.hierarchy_snapshot_v2();
end $$;
revoke all on function private.hierarchy_create_child_v2(text,text,text,text,text,text,text,text),private.hierarchy_set_child_parents_v2(text,text[],text,text) from public,anon,authenticated;
grant execute on function private.hierarchy_create_child_v2(text,text,text,text,text,text,text,text),private.hierarchy_set_child_parents_v2(text,text[],text,text) to authenticated;

create function public.hierarchy_create_child_v2(p_id text,p_name text,p_parent_a text,p_parent_b text,p_birth text default '',p_death text default '',p_terms text default '',p_role text default 'Member')
returns jsonb language sql security invoker set search_path='' as $$
select private.hierarchy_create_child_v2(p_id,p_name,p_parent_a,p_parent_b,p_birth,p_death,p_terms,p_role)
$$;
create function public.hierarchy_set_child_parents_v2(p_child text,p_expected text[],p_parent_a text,p_parent_b text)
returns jsonb language sql security invoker set search_path='' as $$
select private.hierarchy_set_child_parents_v2(p_child,p_expected,p_parent_a,p_parent_b)
$$;
revoke all on function public.hierarchy_create_child_v2(text,text,text,text,text,text,text,text),public.hierarchy_set_child_parents_v2(text,text[],text,text) from public,anon,authenticated;
grant execute on function public.hierarchy_create_child_v2(text,text,text,text,text,text,text,text),public.hierarchy_set_child_parents_v2(text,text[],text,text) to authenticated;
commit;
