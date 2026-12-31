-- One atomic deployment for private family history, dates, reviewed duplicates and partnership status.
begin;

-- Private history and strictly limited recovery of approved family-tree changes.
-- No historical backfill, secret URLs, portrait objects or account data are copied.

create table if not exists private.hierarchy_change_events (
  id bigint generated always as identity primary key,
  transaction_id bigint not null,
  occurred_at timestamptz not null default clock_timestamp(),
  actor_id uuid,
  action text not null,
  member_id text,
  label text not null,
  changed_fields text[] not null default '{}',
  safe_to_undo boolean not null default false,
  previous_values jsonb,
  expected_values jsonb,
  constraint hierarchy_history_safe_values check (
    (safe_to_undo and previous_values is not null and expected_values is not null)
    or (not safe_to_undo and previous_values is null and expected_values is null)
  )
);
create index if not exists hierarchy_history_transaction_idx
  on private.hierarchy_change_events(transaction_id,id desc);
alter table private.hierarchy_change_events enable row level security;
drop policy if exists hierarchy_history_owner_read on private.hierarchy_change_events;
create policy hierarchy_history_owner_read on private.hierarchy_change_events
  for select to authenticated using ((select private.is_workspace_owner()));
revoke all on table private.hierarchy_change_events from public, anon, authenticated;
revoke all on sequence private.hierarchy_change_events_id_seq from public, anon, authenticated;
grant select on private.hierarchy_change_events to authenticated;

-- Only this non-exposed, trigger-only function may append to the protected log.
-- Profile-only undo retains changed values, not complete member snapshots.
create or replace function private.hierarchy_audit_change()
returns trigger language plpgsql security definer set search_path=''
as $$
declare
  old_data jsonb;
  new_data jsonb;
  before_patch jsonb := '{}'::jsonb;
  after_patch jsonb := '{}'::jsonb;
  fields text[] := array[]::text[];
  field_name text;
  allowed constant text[] := array['name','role','birth','death','terms','location','bio','connection_color','sort_order'];
  can_undo boolean := false;
  event_action text;
  event_member text;
  event_label text;
  parent_name text;
  child_name text;
begin
  if tg_table_name='family_members' then
    if tg_op='UPDATE' then
      old_data := to_jsonb(old);
      new_data := to_jsonb(new);
      foreach field_name in array (allowed || array['id','gen','spouse_id','photo_path']) loop
        if (old_data->field_name) is distinct from (new_data->field_name) then
          fields := array_append(fields,case when field_name='photo_path' then 'portrait' else field_name end);
          if field_name=any(allowed) then
            before_patch := before_patch || jsonb_build_object(field_name,old_data->field_name);
            after_patch := after_patch || jsonb_build_object(field_name,new_data->field_name);
          end if;
        end if;
      end loop;
      -- Do not log updated_at/updated_by-only writes.
      if cardinality(fields)=0 then return new; end if;
      can_undo := fields <@ allowed;
      event_action := case when can_undo then 'Profile edited' else 'Member or generation updated' end;
      event_member := new.id;
      event_label := new.name;
    elsif tg_op='INSERT' then
      event_action := 'Member added'; event_member := new.id; event_label := new.name;
    else
      event_action := 'Member removed'; event_member := old.id; event_label := old.name;
    end if;
  elsif tg_table_name='family_relationships' then
    if tg_op='INSERT' then
      event_action := 'Parent connection added'; event_member := new.child_id;
      select name into parent_name from public.family_members where id=new.parent_id;
      select name into child_name from public.family_members where id=new.child_id;
    elsif tg_op='DELETE' then
      event_action := 'Parent connection removed'; event_member := old.child_id;
      select name into parent_name from public.family_members where id=old.parent_id;
      select name into child_name from public.family_members where id=old.child_id;
    else
      event_action := 'Parent connection changed'; event_member := new.child_id;
      select name into parent_name from public.family_members where id=new.parent_id;
      select name into child_name from public.family_members where id=new.child_id;
    end if;
    event_label := coalesce(parent_name,'Family member') || ' → ' || coalesce(child_name,'Family member');
  else
    raise exception 'Unsupported hierarchy audit target.';
  end if;

  insert into private.hierarchy_change_events(transaction_id,actor_id,action,member_id,label,changed_fields,
        safe_to_undo,previous_values,expected_values)
  values(txid_current(),(select auth.uid()),event_action,event_member,event_label,fields,can_undo,
         case when can_undo then before_patch else null end,
         case when can_undo then after_patch else null end);
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function private.hierarchy_audit_change() from public, anon, authenticated;
drop trigger if exists hierarchy_audit_members on public.family_members;
create trigger hierarchy_audit_members after insert or update or delete on public.family_members
  for each row execute function private.hierarchy_audit_change();
drop trigger if exists hierarchy_audit_relationships on public.family_relationships;
create trigger hierarchy_audit_relationships after insert or update or delete on public.family_relationships
  for each row execute function private.hierarchy_audit_change();

-- Summary-only API. Audit groups correspond to a transaction, so an atomic
-- multi-row save appears once rather than flooding the UI with generation updates.
create or replace function public.hierarchy_history_list(p_before bigint default null,p_limit integer default 30)
returns jsonb language plpgsql stable security invoker set search_path=''
as $$
declare result jsonb; oldest bigint; n integer;
begin
  if not (select private.is_workspace_owner()) then raise exception 'Owner access required.' using errcode='42501'; end if;
  if p_limit is null or p_limit not between 1 and 50 then raise exception 'History page size must be 1 to 50.'; end if;
  with revisions as (
    select transaction_id,max(id) as last_id,min(occurred_at) as occurred_at,count(*) as change_count,
      (array_agg(label order by id))[1:3] as labels,
      (array_agg(action order by id))[1] as first_action,
      (array_agg(to_jsonb(changed_fields) order by id))[1] as first_fields,
      bool_and(actor_id is not null) as signed_in_owner,
      bool_and(safe_to_undo) as all_safe
    from private.hierarchy_change_events group by transaction_id
  ), page as (
    select * from revisions where p_before is null or last_id < p_before order by last_id desc limit p_limit
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id',last_id::text,'occurred_at',occurred_at,'change_count',change_count,
      'labels',labels,
      'action',case when change_count=1 then first_action else 'Family tree updated' end,
      'changed_fields',case when change_count=1 then first_fields else '[]'::jsonb end,
      'actor',case when signed_in_owner then 'Signed-in owner' else 'Administrator or system' end,
      'can_undo',change_count=1 and all_safe and last_id=(select max(id) from private.hierarchy_change_events)
    ) order by last_id desc),'[]'::jsonb),min(last_id),count(*) into result,oldest,n from page;
  return jsonb_build_object('entries',result,'next_before',case when n=p_limit then oldest::text else null end);
end;
$$;
revoke all on function public.hierarchy_history_list(bigint,integer) from public,anon,authenticated;
grant execute on function public.hierarchy_history_list(bigint,integer) to authenticated;

-- Never undo a creation, deletion, relationship, portrait, generation or bulk
-- change. A stale screen cannot roll back a later transaction. No rows removed.
create or replace function public.hierarchy_history_undo(p_event_id bigint)
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare
  event private.hierarchy_change_events;
  current_member public.family_members;
begin
  if not (select private.is_workspace_owner()) then raise exception 'Owner access required.' using errcode='42501'; end if;
  lock table public.family_members,public.family_relationships in share row exclusive mode;
  select * into event from private.hierarchy_change_events order by id desc limit 1;
  if not found or event.id is distinct from p_event_id then
    raise exception 'The family tree changed after this revision. Refresh history before undoing.';
  end if;
  if not event.safe_to_undo or (select count(*) from private.hierarchy_change_events where transaction_id=event.transaction_id)<>1 then
    raise exception 'This revision includes structural changes or records that cannot be safely undone.';
  end if;
  select * into current_member from public.family_members where id=event.member_id;
  if not found or not (to_jsonb(current_member) @> event.expected_values) then
    raise exception 'The member record no longer matches this revision. No changes were made.';
  end if;
  current_member := jsonb_populate_record(current_member,event.previous_values);
  update public.family_members
    set name=current_member.name,role=current_member.role,birth=current_member.birth,death=current_member.death,
      terms=current_member.terms,location=current_member.location,bio=current_member.bio,
      connection_color=current_member.connection_color,sort_order=current_member.sort_order
    where id=event.member_id;
  -- The reversal itself creates an audited revision, and can be explicitly undone.
  return public.hierarchy_snapshot();
end;
$$;
revoke all on function public.hierarchy_history_undo(bigint) from public,anon,authenticated;
grant execute on function public.hierarchy_history_undo(bigint) to authenticated;

-- Private exact-date family milestones. No inferred dates or seeded records.
create table if not exists public.family_events (
 id uuid primary key default gen_random_uuid(),
 member_id text not null references public.family_members(id) on delete restrict,
 kind text not null check(kind in ('birthday','anniversary','memorial','milestone')),
 title text not null check(char_length(trim(title)) between 1 and 100),
 event_date date not null check(event_date between date '1000-01-01' and date '2100-12-31'),
 repeats_annual boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 updated_by uuid references auth.users(id) on delete set null
);
create index if not exists idx_family_events_member on public.family_events(member_id);
create index if not exists idx_family_events_date on public.family_events(event_date,id);
create index if not exists idx_family_events_updated_by on public.family_events(updated_by);
alter table public.family_events enable row level security;
drop policy if exists "Workspace members read family milestones" on public.family_events;
create policy "Workspace members read family milestones" on public.family_events for select to authenticated
 using ((select private.is_workspace_member()));
drop policy if exists "Owner inserts family milestones" on public.family_events;
create policy "Owner inserts family milestones" on public.family_events for insert to authenticated
 with check ((select private.is_workspace_owner()));
drop policy if exists "Owner updates family milestones" on public.family_events;
create policy "Owner updates family milestones" on public.family_events for update to authenticated
 using ((select private.is_workspace_owner())) with check ((select private.is_workspace_owner()));
drop policy if exists "Owner deletes family milestones" on public.family_events;
create policy "Owner deletes family milestones" on public.family_events for delete to authenticated
 using ((select private.is_workspace_owner()));
drop trigger if exists trg_family_events_updated on public.family_events;
create trigger trg_family_events_updated before update on public.family_events
 for each row execute function public.set_updated_metadata();
revoke all on public.family_events from public,anon,authenticated;
grant select,insert,update,delete on public.family_events to authenticated;

-- Explicit owner-reviewed duplicate merge; never automatically removes records.
create or replace function public.hierarchy_merge_duplicates(p_keep text,p_duplicate text)
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare a public.family_members; b public.family_members; merged jsonb; f text; av text; bv text;
 final_partner text; edge record;
begin
 if not (select private.is_workspace_owner()) then raise exception 'Owner access required.' using errcode='42501'; end if;
 if p_keep is null or p_duplicate is null or p_keep=p_duplicate then raise exception 'Select two distinct profiles.'; end if;
 lock table public.family_members,public.family_relationships,public.family_events,public.change_requests in share row exclusive mode;
 select * into a from public.family_members where id=p_keep; if not found then raise exception 'Retained profile no longer exists.'; end if;
 select * into b from public.family_members where id=p_duplicate; if not found then raise exception 'Duplicate profile no longer exists.'; end if;
 if lower(regexp_replace(trim(a.name),'\s+',' ','g'))<>lower(regexp_replace(trim(b.name),'\s+',' ','g')) then
   raise exception 'Only matching names can be merged. Correct names before reviewing again.';
 end if;
 -- Preserve administrative approvals, including historical references.
 if exists(select 1 from public.change_requests where status='pending' or target_member_id=p_duplicate or strpos(payload::text,to_jsonb(p_duplicate)::text)>0) then
   raise exception 'An approval request is pending or refers to the duplicate. Review it before merging.';
 end if;
 if a.spouse_id=p_duplicate or b.spouse_id=p_keep or
    (a.spouse_id is not null and b.spouse_id is not null and a.spouse_id<>b.spouse_id) then
    raise exception 'Partner links conflict. Reconcile them before merging.';
 end if;
 final_partner := coalesce(a.spouse_id,b.spouse_id);
 if exists(select 1 from public.family_relationships where (parent_id=p_keep and child_id=p_duplicate) or (parent_id=p_duplicate and child_id=p_keep)) then
    raise exception 'These profiles are linked as parent and child; they cannot be duplicates.';
 end if;
 merged := to_jsonb(a);
 foreach f in array array['role','birth','death','terms','location','bio','photo_path','connection_color'] loop
   av := nullif(trim(coalesce(to_jsonb(a)->>f,'')),''); bv := nullif(trim(coalesce(to_jsonb(b)->>f,'')),'');
   if f='role' then av:=nullif(av,'Member'); bv:=nullif(bv,'Member'); end if;
   if av is not null and bv is not null and av<>bv then raise exception 'Conflicting % values. Edit profiles to reconcile before merging.',f; end if;
   if av is null and bv is not null then merged:=jsonb_set(merged,array[f],to_jsonb(bv)); end if;
 end loop;
 a := jsonb_populate_record(a,merged);
 -- Copy only non-conflicting profile data and move links/events before removing the duplicate.
 update public.family_members set role=a.role,birth=a.birth,death=a.death,terms=a.terms,
   location=a.location,bio=a.bio,photo_path=a.photo_path,connection_color=a.connection_color
   where id=p_keep;
 if final_partner is not null then
   update public.family_members set spouse_id=null where id=p_duplicate or id=final_partner;
   perform private.hierarchy_set_partner(p_keep,final_partner);
 end if;
 for edge in select distinct case when parent_id=p_duplicate then p_keep else parent_id end parent_id,
                         case when child_id=p_duplicate then p_keep else child_id end child_id
             from public.family_relationships where parent_id=p_duplicate or child_id=p_duplicate loop
   insert into public.family_relationships(parent_id,child_id) values(edge.parent_id,edge.child_id) on conflict do nothing;
 end loop;
 update public.family_events set member_id=p_keep where member_id=p_duplicate;
 delete from public.family_members where id=p_duplicate;
 perform private.normalize_hierarchy_generations();
 return public.hierarchy_snapshot();
end;
$$;
revoke all on function public.hierarchy_merge_duplicates(text,text) from public,anon,authenticated;
grant execute on function public.hierarchy_merge_duplicates(text,text) to authenticated;

-- End a current partnership without affecting children or erasing the former partnership.
create table if not exists public.family_former_partnerships (
 id uuid primary key default gen_random_uuid(),
 member_a text not null references public.family_members(id) on delete restrict,
 member_b text not null references public.family_members(id) on delete restrict,
 status text not null check(status in ('divorced','separated')),
 ended_on date check(ended_on between date '1000-01-01' and date '2100-12-31'),
 recorded_at timestamptz not null default now(),
 check(member_a<member_b)
);
create index if not exists idx_former_partners_a on public.family_former_partnerships(member_a);
create index if not exists idx_former_partners_b on public.family_former_partnerships(member_b);
alter table public.family_former_partnerships enable row level security;
drop policy if exists "Members read former partnerships" on public.family_former_partnerships;
create policy "Members read former partnerships" on public.family_former_partnerships for select to authenticated
 using ((select private.is_workspace_member()));
drop policy if exists "Owner records former partnerships" on public.family_former_partnerships;
create policy "Owner records former partnerships" on public.family_former_partnerships for insert to authenticated
 with check ((select private.is_workspace_owner()));
revoke all on public.family_former_partnerships from public,anon,authenticated;
grant select,insert on public.family_former_partnerships to authenticated;
create or replace function public.hierarchy_end_partnership(p_person text,p_partner text,p_status text,p_ended_on date default null)
returns jsonb language plpgsql security invoker set search_path=''
as $$
begin
 if not (select private.is_workspace_owner()) then raise exception 'Owner access required.' using errcode='42501'; end if;
 lock table public.family_members,public.family_relationships in share row exclusive mode;
 if not exists(select 1 from public.family_members where id=p_person and spouse_id=p_partner)
    or not exists(select 1 from public.family_members where id=p_partner and spouse_id=p_person) then
   raise exception 'This partnership is no longer current. Refresh the tree.';
 end if;
 insert into public.family_former_partnerships(member_a,member_b,status,ended_on)
 values(least(p_person,p_partner),greatest(p_person,p_partner),p_status,p_ended_on);
 update public.family_members set spouse_id=null where id in (p_person,p_partner);
 perform private.normalize_hierarchy_generations();
 return public.hierarchy_snapshot();
end;
$$;
revoke all on function public.hierarchy_end_partnership(text,text,text,date) from public,anon,authenticated;
grant execute on function public.hierarchy_end_partnership(text,text,text,date) to authenticated;

-- Increase only the existing private portrait bucket; never make it public.
do $$ begin
  if not exists(select 1 from storage.buckets where id='portraits' and not public) then
    raise exception 'Expected private portrait bucket not found.';
  end if;
  update storage.buckets set file_size_limit=1048576 where id='portraits' and not public;
end $$;
notify pgrst,'reload schema';
commit;
