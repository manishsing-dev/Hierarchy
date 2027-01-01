import assert from 'node:assert/strict';
import {test} from 'node:test';
import {qaConfig} from '../src/services/supabase/config.js';
import {makeQaClient} from '../src/services/supabase/client.js';
import {parseSnapshot} from '../src/services/supabase/snapshot.js';
import {createReadRepository} from '../src/services/supabase/readRepository.js';
import {attachPortraits} from '../src/services/supabase/portraits.js';
const origin='https://fixture.supabase.co';
const row=(id,overrides={})=>({id,name:'Fiction '+id,gen:0,role:'Member',terms:'n',...overrides});
const snapshot={members:[row('a',{spouse_id:'b',photo_path:'members/a.jpg',birth:'1960-02-29'}),row('b',{spouse_id:'a'}),row('c',{gen:1,photo_path:'requests/no.jpg'})],relationships:[{parent_id:'a',child_id:'c'},{parent_id:'b',child_id:'c'}],settings:{title:'Fictional'}};
const signed=path=>origin+'/storage/v1/object/sign/portraits/'+path+'?token=fixture';
function fake({user={id:'fiction-user'},role='owner',body=snapshot,authError=null,roleError=null,rpcError=null,gate=null}={}){
 const calls=[];let listener;
 const client={
  auth:{
   async getUser(){calls.push('verified-user');return {data:{user},error:authError}},
   async signInWithPassword(){calls.push('sign-in');return {error:null}},
   async signOut(options){assert.deepEqual(options,{scope:'local'});calls.push('sign-out');return {error:null}},
   onAuthStateChange(cb){listener=cb;return {data:{subscription:{unsubscribe(){calls.push('unsubscribe')}}}}}
  },
  from(table){calls.push(table);return {select(columns){calls.push(columns);return {eq(column,id){calls.push([column,id]);return {async maybeSingle(){return {data:{role},error:roleError}}}}}}}},
  async rpc(name){calls.push(name);if(gate)await gate.promise;return {data:body,error:rpcError}},
  storage:{from(bucket){calls.push(bucket);return {async createSignedUrls(paths,ttl){calls.push([paths,ttl]);return {data:paths.map(path=>({path,signedUrl:signed(path)})),error:null}}}}}
 };
 return {client,calls,emit:(event,identity)=>listener(event,identity?{user:{id:identity}}:null)};
}
test('explicit QA config only accepts HTTPS origin and publishable key',()=>{
 assert.equal(qaConfig({}),null);
 const env={VITE_HIERARCHY_MODE:'read-only-qa',VITE_HIERARCHY_URL:origin,VITE_HIERARCHY_PUBLISHABLE_KEY:'sb_publishable_fixture'};
 assert.throws(()=>qaConfig({...env,VITE_HIERARCHY_PUBLISHABLE_KEY:'sb_secret_fixture'}));
 assert.throws(()=>qaConfig({...env,VITE_HIERARCHY_URL:'http://fixture.supabase.co'}));
 assert.throws(()=>qaConfig({...env,VITE_HIERARCHY_URL:origin+'/private'}));
 const config=qaConfig(env);
 makeQaClient(config,(url,key,options)=>{assert.equal(url,origin);assert.equal(options.auth.persistSession,false);assert.equal(options.auth.detectSessionInUrl,false);assert.match(options.auth.storageKey,/hierarchy-react-qa-/)});
});
test('snapshot preserves exact dates and two-parent graph; ignores request portraits',()=>{
 const parsed=parseSnapshot(snapshot);assert.equal(parsed.members[0].birth,'1960-02-29');assert.equal(parsed.members[0].spouse,'b');assert.deepEqual(parsed.members[2].parents,['a','b']);assert.equal(parsed.members[2].photoPath,'');
 assert.throws(()=>parseSnapshot({...snapshot,members:[row('a'),row('a')]}));
 assert.throws(()=>parseSnapshot({...snapshot,relationships:[{parent_id:'ghost',child_id:'c'}]}));
 assert.throws(()=>parseSnapshot({...snapshot,relationships:[{parent_id:'a',child_id:'a'}]}));
});
test('server-verified role gates every snapshot; denied and errors never return records',async()=>{
 for(const options of [{user:null},{authError:{}},{role:'viewer'},{roleError:{}}]){
  const {client,calls}=fake(options);const result=await createReadRepository(client,{origin}).load();assert.notEqual(result.status,'ready');assert.deepEqual(result.members,[]);assert(!calls.includes('hierarchy_snapshot'));
 }
 for(const role of ['owner','contributor']){
  const {client,calls}=fake({role});const result=await createReadRepository(client,{origin}).load();assert.equal(result.status,'ready');assert.equal(result.role,role);
  assert.deepEqual(calls,['verified-user','workspace_members','role',['user_id','fiction-user'],'hierarchy_snapshot','portraits',[['members/a.jpg'],3600]]);
  assert.equal(result.members[0].photoUrl,signed('members/a.jpg'));assert.equal(result.members[2].photoUrl,'');
 }
 const {client}=fake({rpcError:{message:'private error payload'}});const result=await createReadRepository(client,{origin}).load();assert.equal(result.status,'error');assert.deepEqual(result.members,[]);assert(!result.message.includes('private error payload'));
});
test('portrait signing is bounded and rejects foreign, substituted and unrequested URLs',async()=>{
 const members=Array.from({length:170},(_,i)=>({id:String(i),photoPath:'members/p'+i+'.jpg'}));
 const calls=[];
 const client={storage:{from(){return {async createSignedUrls(paths){calls.push(paths);return {data:paths.map(path=>({path,signedUrl:path.endsWith('/p1.jpg')?'https://evil.invalid/'+path:path.endsWith('/p2.jpg')?signed('members/wrong.jpg'):signed(path)})).concat([{path:'members/unrequested.jpg',signedUrl:signed('members/unrequested.jpg')}])}}}}}};
 const result=await attachPortraits(client,members,{origin,bucket:'portraits'});
 assert.deepEqual(calls.map(c=>c.length),[80,80,10]);assert.equal(result.unavailable,2);assert.equal(result.members[1].photoUrl,'');assert.equal(result.members[2].photoUrl,'');
});
test('auth change cancels an in-flight snapshot, even if its RPC finishes later',async()=>{
 let release;const gate={promise:new Promise(r=>release=r)};
 const {client,calls,emit}=fake({gate});const repo=createReadRepository(client,{origin});
 const events=[];const unsubscribe=repo.subscribe(e=>events.push(e));const pending=repo.load();
 await new Promise(r=>setTimeout(r,0));assert(calls.includes('hierarchy_snapshot'));emit('SIGNED_OUT',null);release();assert.equal(await pending,null);assert.deepEqual(events,[{event:'SIGNED_OUT',identity:null}]);assert(!calls.includes('portraits'));unsubscribe();
});
test('QA sign-out ends only the current session',async()=>{
 const {client,calls}=fake();assert.equal(await createReadRepository(client,{origin}).signOut(),true);assert.deepEqual(calls,['sign-out']);
});
