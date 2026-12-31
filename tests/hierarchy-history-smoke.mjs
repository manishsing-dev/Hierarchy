import assert from 'node:assert/strict';
import fs from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const fixtureOwner='00000000-0000-0000-0000-000000000001';
const fixtureContributor='00000000-0000-0000-0000-000000000002';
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
for(const name of ['20261231000001_hierarchy_private_schema.sql','20261231000002_hierarchy_atomic_generations.sql']){
 await db.exec(fs.readFileSync(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));
}
await db.query("insert into auth.users(id,email) values($1,'owner@example.invalid'),($2,'contributor@example.invalid')",[fixtureOwner,fixtureContributor]);
await db.query("insert into public.workspace_members(user_id,email,role) values($1,'owner@example.invalid','owner'),($2,'contributor@example.invalid','contributor')",[fixtureOwner,fixtureContributor]);
await db.exec("insert into public.family_members(id,name,gen) values('seed','Seed',0)");
const historyMigration=fs.readFileSync(new URL('../supabase/migrations/20261231000003_hierarchy_family_tools.sql',import.meta.url),'utf8');
await db.exec(historyMigration);
async function as(uid){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec('set role authenticated');}
async function history(before=null,limit=30){return (await db.query('select public.hierarchy_history_list($1,$2) result',[before,limit])).rows[0].result;}
async function undo(id){return (await db.query('select public.hierarchy_history_undo($1) result',[id])).rows[0].result;}
async function rowName(id){return (await db.query('select name from public.family_members where id=$1',[id])).rows[0]?.name;}
const row=(id,name,extras={})=>({id,name,gen:0,role:'Member',birth:'',death:'',terms:'',location:'',bio:'',photo_path:null,connection_color:null,spouse_id:null,sort_order:0,...extras});
const save=(r,parents=[],isNew=true)=>db.query('select public.hierarchy_save_member($1::jsonb,$2::text[],$3)',[JSON.stringify(r),parents,isNew]);
await as(fixtureOwner);
assert.deepEqual(await history(),{entries:[],next_before:null});
await save(row('child','Child'),['seed']);
let h=await history();
assert.equal(h.entries.length,1);
assert.equal(h.entries[0].change_count,3); // Insert member, parent edge and generation shift.
assert.equal(h.entries[0].can_undo,false);
await assert.rejects(undo(h.entries[0].id),/cannot be safely undone/);
await save(row('seed','Renamed',{birth:'1970',bio:'Private fixture detail'}),[],false);
h=await history();
let revision=h.entries[0].id;
assert.equal(h.entries[0].can_undo,true);
assert.equal(h.entries[0].action,'Profile edited');
assert(h.entries[0].changed_fields.includes('name'));
assert(!JSON.stringify(h).includes('Private fixture detail'));
assert.equal(await rowName('seed'),'Renamed');
assert.equal((await undo(revision)).members.length,2);
assert.equal(await rowName('seed'),'Seed');
assert.equal((await db.query("select bio from public.family_members where id='seed'")).rows[0].bio,'');
await assert.rejects(undo(revision),/changed after this revision/);
h=await history();
assert.equal(h.entries[0].can_undo,true);
const redoSnapshot=await undo(h.entries[0].id);
assert(redoSnapshot.members.some(m=>m.name==='Renamed'));
h=await history(); revision=h.entries[0].id;
// A meaningful subsequent save blocks the old revision.
await db.query("update public.family_members set name='Child corrected' where id='child'");
await assert.rejects(undo(revision),/changed after this revision/);
assert.equal(await rowName('child'),'Child corrected');
// No-op timestamps and failed transactions leave audit rows unchanged.
const before=await history();
await db.query("update public.family_members set name=name where id='child'");
assert.deepEqual(await history(),before);
await assert.rejects(save(row('invalid','Invalid'),['missing']),/foreign key/);
assert.deepEqual(await history(),before);
// No photo paths in the summary or undo payload, and no structural undo.
await save(row('child','Child corrected',{gen:1,photo_path:'members/fixture-member.jpg'}),['seed'],false);
h=await history();
assert.equal(h.entries[0].can_undo,false);
assert(!JSON.stringify(h).includes('members/fixture-member.jpg'));
assert(h.entries[0].changed_fields.includes('portrait'));
await assert.rejects(undo(h.entries[0].id),/cannot be safely undone/);
await db.query("select public.hierarchy_remove_member('child')");
h=await history();
assert.equal(h.entries[0].can_undo,false);
assert.equal(await rowName('child'),undefined);
assert((await history(null,2)).next_before);
const page=await history(null,2);
const next=await history(page.next_before,2);
assert(next.entries.every(e=>!page.entries.some(p=>p.id===e.id)));
await assert.rejects(db.query("insert into private.hierarchy_change_events(transaction_id,action,label) values(1,'tamper','Tamper')"),/permission denied/);
await assert.rejects(db.query("delete from private.hierarchy_change_events"),/permission denied/);
await as(fixtureContributor);
assert.equal((await db.query('select count(*)::int n from private.hierarchy_change_events')).rows[0].n,0);
await assert.rejects(history(),/Owner access required/);
await assert.rejects(undo(h.entries[0].id),/Owner access required/);
await db.exec('reset role; set role anon');
await assert.rejects(db.query('select public.hierarchy_history_list()'),/permission denied/);
await assert.rejects(db.query('select public.hierarchy_history_undo(1)'),/permission denied/);
await db.exec('reset role');
assert.equal((await db.query("select count(*)::int n from private.hierarchy_change_events where expected_values ? 'photo_path' or previous_values ? 'photo_path'")).rows[0].n,0);
console.log('PASS: private append-only transaction history, scoped owner permissions, paged summaries, latest single profile undo and stale/structural refusal, rollback-safe audit, no-op suppression, portrait exclusion.');
await db.close();
