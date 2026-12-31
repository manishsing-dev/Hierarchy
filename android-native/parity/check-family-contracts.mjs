// Disposable PostgreSQL contract checks for v0.3 native client.
// No live credentials, user account, or production data.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const {PGlite}=await import(process.env.PGLITE_MODULE || '../../tests/node_modules/@electric-sql/pglite/dist/index.js');
const db=new PGlite();
const dir=process.env.HIERARCHY_MIGRATIONS || new URL('../../supabase/migrations/',import.meta.url);
const owner='00000000-0000-0000-0000-000000000001',contributor='00000000-0000-0000-0000-000000000002';
await db.exec(`
create role anon; create role authenticated; create schema auth; create schema storage; create schema extensions;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
alter table storage.objects enable row level security;
create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1,'/') $$;
create publication supabase_realtime;
`);
for(const name of ['20261231000001_hierarchy_private_schema.sql','20261231000002_hierarchy_atomic_generations.sql','20261231000003_hierarchy_family_tools.sql']){
 const path=typeof dir==='string'?dir+'/'+name:new URL(name,dir);
 await db.exec(fs.readFileSync(path,'utf8'));
}
await db.query("insert into auth.users(id,email) values($1,'owner@example.invalid'),($2,'contributor@example.invalid')",[owner,contributor]);
await db.query("insert into public.workspace_members(user_id,email,role) values($1,'owner@example.invalid','owner'),($2,'contributor@example.invalid','contributor')",[owner,contributor]);
async function as(uid){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec('set role authenticated');}
const row=(id,extras={})=>({id,name:'Fixture '+id,role:'Member',gen:0,birth:'',death:'',terms:'',location:'',bio:'',photo_path:null,connection_color:null,spouse_id:null,sort_order:0,...extras});
async function save(r,parents=[],isNew=true,anchor=null,type=null,both=false){return (await db.query('select public.hierarchy_save_member($1::jsonb,$2::text[],$3,$4,$5,$6) result',[JSON.stringify(r),parents,isNew,anchor,type,both])).rows[0].result}
await as(owner);
await save(row('a'));
await save(row('b'),[],true,'a','partner');
let snap=await save(row('c'),[],true,'a','child',true);
assert.deepEqual(snap.relationships.filter(x=>x.child_id==='c').map(x=>x.parent_id).sort(),['a','b']);
snap=await save(row('d',{gen:1}),['a','b']);assert.equal(snap.relationships.filter(x=>x.child_id==='d').length,2);
await save(row('e'));
snap=(await db.query("select public.hierarchy_link_members('a','e','child',true,null,null) result")).rows[0].result;
assert.equal(snap.relationships.filter(x=>x.child_id==='e').length,2);
snap=(await db.query("select public.hierarchy_end_partnership('a','b','separated',null) result")).rows[0].result;
assert(snap.members.find(x=>x.id==='a').spouse_id===null);
assert.equal(snap.relationships.filter(x=>x.child_id==='c').length,2);
assert.equal((await db.query("select count(*)::int n from public.family_former_partnerships where member_a='a' and member_b='b'")).rows[0].n,1);
const ins=(await db.query("insert into public.family_events(member_id,kind,title,event_date,repeats_annual) values('a','birthday','Fixture birthday','2024-02-29',true) returning id,updated_at")).rows[0];
await db.query('select pg_sleep(0.02)');
const upd=(await db.query("update public.family_events set title='Updated' where id=$1 and updated_at=$2 returning id,updated_at",[ins.id,ins.updated_at])).rows;
assert.equal(upd.length,1);
assert.equal((await db.query("update public.family_events set title='Stale' where id=$1 and updated_at=$2 returning id",[ins.id,ins.updated_at])).rows.length,0);
assert.equal((await db.query("delete from public.family_events where id=$1 and updated_at=$2 returning id",[ins.id,ins.updated_at])).rows.length,0);
await save(row('a',{name:'Fixture updated'}),[],false);
const history=(await db.query('select public.hierarchy_history_list(null,30) result')).rows[0].result;
assert(history.entries[0].can_undo);
await db.query('select public.hierarchy_history_undo($1)',[history.entries[0].id]);
assert.equal((await db.query("select name from public.family_members where id='a'")).rows[0].name,'Fixture a');
await as(contributor);
await assert.rejects(db.query("select public.hierarchy_link_members('a','d','partner',false,null,null)"),/Owner access required/);
await assert.rejects(db.query("insert into public.family_events(member_id,kind,title,event_date) values('a','milestone','Forbidden','2024-01-01')"),/row-level security/);
await assert.rejects(db.query("select public.hierarchy_history_list(null,30)"),/Owner access required/);
await db.exec('reset role');
const bucket=(await db.query("select public,file_size_limit from storage.buckets where id='portraits'")).rows[0];
assert.equal(bucket.public,false);assert.equal(Number(bucket.file_size_limit),1048576);
console.log('PASS: native RPC payloads, grandparent-compatible parent links, co-parent preservation, sibling save, former partnership, exact-date milestone compare-and-swap, safe history undo, contributor denial, private portrait limit.');
await db.close();
