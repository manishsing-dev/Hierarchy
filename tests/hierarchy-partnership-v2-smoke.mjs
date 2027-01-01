import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const db=new PGlite();
const owner='00000000-0000-0000-0000-000000000001',contributor='00000000-0000-0000-0000-000000000002',outsider='00000000-0000-0000-0000-000000000003';
const source=fs.readFileSync(new URL('../supabase/prototypes/partnership-episodes-v2.sql',import.meta.url),'utf8');
try{
 await db.exec(`
 create role anon; create role authenticated; create schema auth; create schema storage; create schema extensions;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
 alter table storage.objects enable row level security;
 create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1,'/') $$;
 create publication supabase_realtime;`);
 for(const file of ['20261231000001_hierarchy_private_schema.sql','20261231000002_hierarchy_atomic_generations.sql','20261231000003_hierarchy_family_tools.sql']){
  await db.exec(fs.readFileSync(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
 }
 await db.query("insert into auth.users(id,email) values($1,'owner@example.invalid'),($2,'contributor@example.invalid'),($3,'outsider@example.invalid')",[owner,contributor,outsider]);
 await db.query("insert into public.workspace_members(user_id,email,role) values($1,'owner@example.invalid','owner'),($2,'contributor@example.invalid','contributor')",[owner,contributor]);
 await db.exec(`
 insert into public.family_members(id,name,gen,death) values
 ('a','Fixture A',0,''),('b','Fixture B',0,'2005'),('c','Fixture C',0,''),('d','Fixture D',0,''),('e','Fixture E',0,''),
 ('child-b','Fixture Child B',1,''),('child-c','Fixture Child C',1,''),('outside','Fixture Outside',4,'');
 update public.family_members set spouse_id='c' where id='a';
 update public.family_members set spouse_id='a' where id='c';
 insert into public.family_relationships(parent_id,child_id) values ('a','child-b'),('b','child-b'),('a','child-c'),('c','child-c');
 insert into public.family_former_partnerships(id,member_a,member_b,status,ended_on)
 values('10000000-0000-0000-0000-000000000001','a','b','divorced','2005-02-03');
 `);
 async function base(){return {members:(await db.query('select id,name,spouse_id,gen,birth,death from public.family_members order by id')).rows,relationships:(await db.query('select parent_id,child_id from public.family_relationships order by 1,2')).rows,former:(await db.query('select id,member_a,member_b,status,ended_on from public.family_former_partnerships order by 1')).rows};}
 async function as(uid){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec('set role authenticated');}
 async function snapshot(){return (await db.query('select public.hierarchy_snapshot_v2() s')).rows[0].s;}
 const add=(a,b,state='active',started='',ended='')=>db.query('select public.hierarchy_create_episode_v2($1,$2,$3,$4,$5) s',[a,b,state,started,ended]);
 const end=(id,revision,state,ended='')=>db.query('select public.hierarchy_end_episode_v2($1,$2,$3,$4) s',[id,revision,state,ended]);
 const partners=s=>s.partnerships.filter(p=>p.state==='active'&&[p.a,p.b].includes('a')).map(p=>p.a==='a'?p.b:p.a).sort();
 // Abort accidental execution unless a fictional local fixture explicitly opts in.
 const prior=await base();await assert.rejects(db.exec(source),/isolated fictional QA session/);await db.exec('rollback');assert.deepEqual(await base(),prior);
 await db.query("select set_config('hierarchy.qa_only','isolated-fictional-fixture',false)");
 // Legacy nonreciprocal partner pointer must prevent any backfill.
 await db.exec("update public.family_members set spouse_id=null where id='c';");
 await assert.rejects(db.exec(source),/Legacy partner pointers disagree/);await db.exec('rollback');
 await db.exec("update public.family_members set spouse_id='a' where id='c';");
 assert.deepEqual(await base(),prior);
 await db.exec(source);assert.deepEqual(await base(),prior);
 await as(owner);
 let s=await snapshot();assert.equal(s.schema_version,2);assert.equal(s.partnerships.length,2);assert.deepEqual(partners(s),['c']);
 assert(!s.members.some(m=>Object.hasOwn(m,'spouse_id')));const past=s.partnerships.find(p=>p.source==='legacy_former');assert.equal(past.id,'10000000-0000-0000-0000-000000000001');assert.equal(past.endedOn,'2005-02-03');assert.equal(past.startedOn,'');
 const relations=structuredClone(s.relationships);
 // Concurrent partners are permitted; confirmed parent edges are not affected.
 s=(await add('a','d','active','2007')).rows[0].s;assert.deepEqual(partners(s),['c','d']);assert.deepEqual(s.relationships,relations);assert.equal(s.members.find(p=>p.id==='outside').gen,4);
 const c=s.partnerships.find(p=>p.a==='a'&&p.b==='c'&&p.state==='active');
 // Death-ending one episode leaves other active episodes and both children's relationships intact.
 s=(await end(c.id,c.revision,'ended_by_death','2010')).rows[0].s;assert.deepEqual(partners(s),['d']);assert.deepEqual(s.relationships,relations);assert.equal(s.partnerships.find(p=>p.id===c.id).state,'ended_by_death');
 s=(await add('a','e','active','2012-02-29')).rows[0].s;assert.deepEqual(partners(s),['d','e']);assert.deepEqual(s.relationships,relations);
 s=(await add('b','e','separated','2012','2012-01-01')).rows[0].s;assert.equal(s.partnerships.find(p=>p.a==='b'&&p.b==='e').startedOn,'2012');
 let before=await snapshot();const activeD=before.partnerships.find(p=>p.a==='a'&&p.b==='d'&&p.state==='active');let count=(await db.query('select count(*)::int n from private.hierarchy_partnership_audit_v2')).rows[0].n;
 for(const [action,pattern] of [
  [()=>add('a','d'),/duplicate key/],
  [()=>add('a','a'),/different recorded people/],
  [()=>add('a','missing'),/no longer exists/],
  [()=>add('a','child-b'),/incompatible generations/i],
  [()=>add('b','e','active','2019-02-29'),/Invalid partnership calendar date/i],
  [()=>add('b','e','divorced','2010','2000'),/check constraint/],
  [()=>end(c.id,c.revision,'divorced'),/changed or is no longer active/],
  [()=>end(activeD.id,99,'divorced'),/changed or is no longer active/]
 ]){await assert.rejects(action(),pattern);assert.deepEqual(await snapshot(),before);assert.equal((await db.query('select count(*)::int n from private.hierarchy_partnership_audit_v2')).rows[0].n,count)}
 await assert.rejects(db.exec("insert into private.hierarchy_partnership_episodes_v2(member_a,member_b,state,source) values('a','b','active','v2')"),/permission denied/);
 await assert.rejects(db.query("select public.hierarchy_snapshot()"),/permission denied/);
 await assert.rejects(db.query("select public.hierarchy_end_partnership('a','c','divorced',null)"),/permission denied/);
 await assert.rejects(db.exec("update public.family_members set spouse_id=null where id='a'"),/permission denied/);
 await assert.rejects(db.exec("insert into public.family_relationships(parent_id,child_id) values('d','child-b')"),/permission denied/);
 await assert.rejects(db.exec("delete from private.hierarchy_partnership_audit_v2"),/permission denied/);
 await as(contributor);assert.deepEqual(await snapshot(),before);
 await assert.rejects(add('a','b'),/Owner access required/);
 await assert.rejects(end(c.id,c.revision,'divorced'),/Owner access required/);
 assert.equal((await db.query('select count(*)::int n from private.hierarchy_partnership_audit_v2')).rows[0].n,0);
 await as(outsider);await assert.rejects(snapshot(),/Member access required/);
 assert.equal((await db.query('select count(*)::int n from private.hierarchy_partnership_episodes_v2')).rows[0].n,0);
 await db.exec('reset role; set role anon');await assert.rejects(snapshot(),/permission denied/);
 await db.exec('reset role');const after=await base();
 assert.deepEqual(after.relationships,prior.relationships);assert.deepEqual(after.former,prior.former);
 assert.deepEqual(after.members.map(({gen,...p})=>p),prior.members.map(({gen,...p})=>p),'all old identity/partner pointer/profile bytes preserved apart from derived generations');
 // Explicit child/co-parent APIs are tested only after proving original records survived.
 const addChild=(id,a,b,birth='')=>db.query('select public.hierarchy_create_child_v2($1,$2,$3,$4,$5) s',[id,'Fixture '+id,a,b,birth]);
 const setParents=(id,old,a,b)=>db.query('select public.hierarchy_set_child_parents_v2($1,$2::text[],$3,$4) s',[id,old,a,b]);
 const parents=(snap,id)=>snap.relationships.filter(r=>r.child_id===id).map(r=>r.parent_id).sort();
 await as(owner);
 let childSnap=(await addChild('new-child','a','d','2018-04-12')).rows[0].s;
 assert.deepEqual(parents(childSnap,'new-child'),['a','d']);assert(!parents(childSnap,'new-child').includes('e'));
 assert.equal(childSnap.members.find(p=>p.id==='new-child').gen,childSnap.members.find(p=>p.id==='a').gen+1);
 childSnap=(await addChild('unknown-parent','a',null)).rows[0].s;
 assert.deepEqual(parents(childSnap,'unknown-parent'),['a']);
 assert.deepEqual(parents(childSnap,'child-b'),['a','b']);assert.deepEqual(parents(childSnap,'child-c'),['a','c']);
 let beforeChildren=await snapshot();
 await assert.rejects(addChild('bad-child','a','missing'),/no longer exists/);
 await assert.rejects(addChild('bad-child','a','a'),/distinct recorded parents/);
 await assert.rejects(addChild('bad-child','a',null,'2019-02-29'),/Invalid partnership calendar date/);
 await assert.rejects(setParents('new-child',['a'],'a','e'),/changed/);
 await assert.rejects(setParents('new-child',['a','d'],'new-child','e'),/distinct recorded parents/);
 await assert.rejects(setParents('a',[],'new-child',null),/incompatible generations/i);
 assert.deepEqual(await snapshot(),beforeChildren);
 childSnap=(await setParents('new-child',['d','a'],'a','e')).rows[0].s;
 assert.deepEqual(parents(childSnap,'new-child'),['a','e']);assert.deepEqual(parents(childSnap,'child-b'),['a','b']);
 beforeChildren=await snapshot();
 await as(contributor);await assert.rejects(addChild('forbidden','a','e'),/Owner access required/);
 await assert.rejects(setParents('new-child',['a','e'],'a','d'),/Owner access required/);assert.deepEqual(await snapshot(),beforeChildren);
 await as(outsider);await assert.rejects(addChild('forbidden','a',null),/Owner access required/);
 await db.exec('reset role; set role anon');await assert.rejects(addChild('forbidden','a',null),/permission denied/);
 console.log('PASS: v2 explicit child/co-parent API, unknown second parent, reviewed parent replacement, stale/cycle rollback, contributor/outsider/anon denial.');
 console.log('PASS: guarded local migration, legacy pair/history backfill, multiple concurrent spouses, death/remarriage, exact parent preservation, invalid/stale/duplicate rollback, RLS, owner-only API, audit, legacy write freeze.');
}finally{await db.close()}
