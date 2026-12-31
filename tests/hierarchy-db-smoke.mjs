import assert from 'node:assert/strict';
import fs from 'node:fs';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
const old=fs.readFileSync(new URL('../supabase/migrations/20261231000001_hierarchy_private_schema.sql',import.meta.url),'utf8');
const migration=fs.readFileSync(new URL('../supabase/migrations/20261231000002_hierarchy_atomic_generations.sql',import.meta.url),'utf8');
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
await db.exec(old);
const owner='00000000-0000-0000-0000-000000000001',contributor='00000000-0000-0000-0000-000000000002';
await db.query("insert into auth.users(id,email) values($1,'owner@example.invalid'),($2,'contributor@example.invalid')",[owner,contributor]);
await db.query("insert into public.workspace_members(user_id,email,role) values($1,'owner@example.invalid','owner'),($2,'contributor@example.invalid','contributor')",[owner,contributor]);
// Reproduce a stale existing generation before installing the migration.
await db.exec("insert into public.family_members(id,name,gen) values('self','Fixture Self',0),('mother','Fixture Mother',0); insert into public.family_relationships(parent_id,child_id) values('mother','self'); grant truncate on public.family_members to authenticated;");
await db.exec(migration);
const row=(id,gen=0,spouse=null)=>({id,name:'Fixture '+id,role:'Member',gen,birth:'',death:'',terms:'',location:'',bio:'',photo_path:null,connection_color:null,spouse_id:spouse,sort_order:0});
async function as(uid){await db.exec("reset role;");await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec("set role authenticated");}
async function save(id,gen=0,parents=[],anchor=null,type=null,include=false,spouse=null,isNew=true){
 return db.query('select public.hierarchy_save_member($1::jsonb,$2::text[],$3,$4,$5,$6)',[JSON.stringify(row(id,gen,spouse)),parents,isNew,anchor,type,include]);
}
async function link(anchor,target,type,include=false){return db.query('select public.hierarchy_link_members($1,$2,$3,$4)',[anchor,target,type,include]);}
async function generations(){return Object.fromEntries((await db.query('select id,gen from public.family_members order by id')).rows.map(r=>[r.id,r.gen]));}
async function snapshot(){return JSON.stringify((await db.query('select id,gen,spouse_id from public.family_members order by id')).rows)+JSON.stringify((await db.query('select parent_id,child_id from public.family_relationships order by 1,2')).rows);}
await as(owner);
assert.deepEqual(await generations(),{mother:0,self:1});
const saved=await save('grandmother',0,[],'mother','parent');
assert.equal(Object.values(saved.rows[0])[0].members.length,3);
assert.equal(Object.values(saved.rows[0])[0].relationships.length,2);
assert.deepEqual(await generations(),{grandmother:0,mother:1,self:2});
await save('father',0,[],'self','parent');
assert.equal((await generations()).father,1);
await save('partner',0,[],'self','partner');
await save('child',0,[],'self','child',true);
assert.equal((await generations()).partner,2);
assert.equal((await generations()).child,3);
assert.equal((await db.query("select count(*)::int n from public.family_relationships where child_id='child'")).rows[0].n,2);
await save('unconnected',7);
assert.equal((await generations()).unconnected,7);
await link('child','unconnected','child');
assert.equal((await generations()).unconnected,4);
let before=await snapshot();
await assert.rejects(save('third-parent',0,[],'self','parent'),/at most two/);
assert.equal(await snapshot(),before);
await assert.rejects(link('grandmother','child','parent'),/incompatible generations/);
assert.equal(await snapshot(),before);
await assert.rejects(save('bad',0,['does-not-exist']),/foreign key/);
assert.equal(await snapshot(),before);
await assert.rejects(save('not-there',0,[],null,null,false,null,false),/no longer exists/);
assert.equal(await snapshot(),before);
// Editing/adding through an explicit form automatically normalizes connected generation.
await save('sibling',0,['mother','father']);
assert.equal((await generations()).sibling,2);
await save('sibling',19,['mother','father'],null,null,false,null,false);
assert.equal((await generations()).sibling,2);
before=await snapshot();
await as(contributor);
await assert.rejects(save('forbidden'),/Owner access required/);
await assert.rejects(link('child','grandmother','parent'),/Owner access required/);
await assert.rejects(db.exec('truncate public.family_members cascade'),/permission denied/);
assert.equal(await snapshot(),before);
await assert.rejects(db.query('select public.hierarchy_restore_members($1::jsonb)',[JSON.stringify([{member:row('blocked'),parents:[]}])]),/Owner access required/);
await db.exec('reset role; set role anon;');
await assert.rejects(db.exec('select * from public.family_members'),/permission denied/);
await db.exec('reset role');
await as(owner);
const backupBefore=await snapshot();
await assert.rejects(db.query('select public.hierarchy_restore_members($1::jsonb)',[JSON.stringify([{member:row('broken'),parents:['missing']}])]),/unknown parent/);
assert.equal(await snapshot(),backupBefore);
await db.query('select public.hierarchy_remove_member($1)',['unconnected']);
assert.equal((await generations()).unconnected,undefined);
const restored=await db.query('select public.hierarchy_restore_members($1::jsonb)',[JSON.stringify([{member:row('a',9,'b'),parents:[]},{member:row('b',8,'a'),parents:[]},{member:row('c',0),parents:['a','b']}])]);
const snap=Object.values(restored.rows[0])[0];
assert.equal(snap.members.length,3);
assert.deepEqual(await generations(),{a:0,b:0,c:1});
await db.exec('reset role');
assert.equal((await db.query("select count(*)::int n from public.family_relationships r join public.family_members p on p.id=r.parent_id join public.family_members c on c.id=r.child_id where c.gen<>p.gen+1")).rows[0].n,0);
console.log('PASS: migration, existing data repair, parent/grandparent, partner and two co-parents, standalone placement, existing-link re-level, snapshot round trip, atomic rollback, delete, backup restore, owner/contributor and anon privileges.');

for (const file of ['20261231000003_hierarchy_family_tools.sql']){
 await db.exec(fs.readFileSync(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
}
assert.equal(Number((await db.query("select file_size_limit from storage.buckets where id='portraits' and not public")).rows[0].file_size_limit),1048576);
await as(owner);
const milestone=(await db.query("insert into public.family_events(member_id,kind,title,event_date,repeats_annual) values('a','birthday','Fixture Birthday','2000-02-29',true) returning id")).rows[0].id;
await assert.rejects(db.query("insert into public.family_events(member_id,kind,title,event_date) values('a','wrong','Fixture','2000-01-01')"),/check constraint/);
await as(contributor);
assert.equal((await db.query("select count(*)::int n from public.family_events where id=$1",[milestone])).rows[0].n,1);
await assert.rejects(db.query("insert into public.family_events(member_id,kind,title,event_date) values('a','birthday','Forbidden','2000-01-01')"),/row-level security/);
await assert.rejects(db.query("select public.hierarchy_merge_duplicates('a','b')"),/Owner access required/);
await assert.rejects(db.query("select public.hierarchy_end_partnership('a','b','divorced',null)"),/Owner access required/);
await db.exec('reset role; set role anon;');
await assert.rejects(db.exec('select * from public.family_events'),/permission denied/);
await db.exec('reset role');
await as(owner);
await save('dup');
await db.query("update public.family_members set name='Fixture a' where id='dup'");
await save('otherchild',0,[],'dup','child');
const moved=(await db.query("insert into public.family_events(member_id,kind,title,event_date) values('dup','milestone','Fixture event','2001-01-01') returning id")).rows[0].id;
const mergeResult=(await db.query("select public.hierarchy_merge_duplicates('a','dup')")).rows[0].hierarchy_merge_duplicates;
assert(!mergeResult.members.some(m=>m.id==='dup'));
assert(mergeResult.relationships.some(r=>r.parent_id==='a'&&r.child_id==='otherchild'));
assert.equal((await db.query('select member_id from public.family_events where id=$1',[moved])).rows[0].member_id,'a');
await save('x'); await save('y');
await db.exec("update public.family_members set name='Same name',bio='One' where id='x'; update public.family_members set name='Same name',bio='Two' where id='y'");
const beforeConflict=await snapshot();
await assert.rejects(db.query("select public.hierarchy_merge_duplicates('x','y')"),/Conflicting bio/);
assert.equal(await snapshot(),beforeConflict);
assert.equal((await db.query("select count(*)::int n from public.family_relationships where child_id='c'")).rows[0].n,2);
const endResult=(await db.query("select public.hierarchy_end_partnership('a','b','divorced','2026-01-01')")).rows[0].hierarchy_end_partnership;
assert.equal(endResult.members.find(m=>m.id==='a').spouse_id,null);
assert.equal(endResult.members.find(m=>m.id==='b').spouse_id,null);
assert.equal(endResult.relationships.filter(r=>r.child_id==='c').length,2);
assert.equal((await db.query("select count(*)::int n from public.family_former_partnerships where member_a='a' and member_b='b' and status='divorced'")).rows[0].n,1);
await assert.rejects(db.query("select public.hierarchy_end_partnership('a','b','divorced',null)"),/no longer current/);
await assert.rejects(db.query("select public.hierarchy_remove_member('a')"),/foreign key/);
const hist=(await db.query("select public.hierarchy_history_list()")).rows[0].hierarchy_history_list;
assert(hist.entries.length>0);
console.log('PASS: milestones permissions and validation, reviewed duplicate merge including moved family events and rollback on profile conflict, divorce preserves both parent links, former partnership and date retention, history integration.');
// Post-family-tools restore characterization. Only fictional records in this disposable DB.
const protectedState=async()=>JSON.stringify({
 members:(await db.query('select * from public.family_members order by id')).rows,
 relationships:(await db.query('select * from public.family_relationships order by parent_id,child_id')).rows,
 events:(await db.query('select * from public.family_events order by id')).rows,
 former:(await db.query('select * from public.family_former_partnerships order by id')).rows,
 history:(await db.query('select count(*)::int n from private.hierarchy_change_events')).rows
});
const beforeOmission=await protectedState();
await assert.rejects(db.query('select public.hierarchy_restore_members($1::jsonb)',[JSON.stringify([{member:row('unrelated'),parents:[]}])]),/foreign key/);
assert.equal(await protectedState(),beforeOmission,'omission of a referenced person must roll back all changes and audit rows');
console.log('PASS: post-migration partial restore omission rolls back profiles, relationships, dates, former partnerships and audit rows.');
// Characterize, rather than silently fix, the existing recovery limitation: an old
// structural export can revive a former partnership without rewriting history.
const original=(await db.query('select * from public.family_members order by id')).rows;
const connections=(await db.query('select * from public.family_relationships')).rows;
const older=original.map(m=>({member:{...row(m.id,m.gen,m.id==='a'?'b':m.id==='b'?'a':m.spouse_id),name:m.name},parents:connections.filter(r=>r.child_id===m.id).map(r=>r.parent_id)}));
await db.exec('begin');
try{
 const oldStructure=(await db.query('select public.hierarchy_restore_members($1::jsonb)',[JSON.stringify(older)])).rows[0].hierarchy_restore_members;
 assert.equal(oldStructure.members.find(m=>m.id==='a').spouse_id,'b');
 assert.equal((await db.query("select count(*)::int n from public.family_former_partnerships where member_a='a' and member_b='b' and status='divorced'")).rows[0].n,1);
 console.log('KNOWN LIMITATION: older tree structure can reinstate the current partner while a later former-partnership record remains. Full recovery needs a reviewed conflict-preview policy.');
}finally{await db.exec('rollback')}
assert.equal(await protectedState(),beforeOmission);
await db.close();
