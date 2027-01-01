const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../dist/supabase-sync.js'),'utf8');
const plain=v=>JSON.parse(JSON.stringify(v));
// Only inject fictional authenticated role and transport into the closure.
// All public request-review code runs unchanged. No real Supabase or storage.
function fixture(role='owner',{failSave=false}={}){
 const calls=[], existing=new Map([['existing-owner',{role:'owner',email:'owner@example.invalid'}]]);
 const client={
  from(table){return {
   async upsert(row,opts){calls.push(['upsert',table,plain(row),plain(opts)]);if(!opts.ignoreDuplicates||!existing.has(row.user_id))existing.set(row.user_id,plain(row));return {error:null}},
   update(row){return {async eq(field,id){calls.push(['update',table,plain(row),field,id]);return {error:null}}}},
   select(){return {async eq(){return {count:0,error:null}}}}
  }},
  async rpc(name,args){calls.push(['rpc',name,plain(args)]);return failSave?{error:new Error('fixture save failure')}:{data:{members:[],relationships:[]},error:null}},
  storage:{from(){return {async remove(paths){calls.push(['remove',plain(paths)]);return {error:null}},async copy(from,to){calls.push(['copy',from,to]);return {error:null}}}}}
 };
 const window={location:{search:''}};
 const context={window,fixtureClient:client,fixtureRole:role,URLSearchParams,console,Date};
 const injected=source.replace('let client = null;','let client = fixtureClient;').replace('let user = null;','let user = {id:"fixture-reviewer"};').replace('let role = null;','let role = fixtureRole;');
 assert.notEqual(injected,source);
 vm.runInNewContext(injected,context);
 return {cloud:window.HierarchyCloud,calls,existing};
}
const member={id:'fixture-member',name:'Fixture',gen:0,photoPath:'members/fixture-old.png',parents:[]};
const req=payload=>({id:'fictional-request',action:'edit_member',target_member_id:member.id,payload});
test('existing owner approval does not downgrade role; new contributor inserted',async()=>{
 const {cloud,calls,existing}=fixture();
 await cloud.approveAccessRequest('existing-owner','changed@example.invalid');
 assert.equal(existing.get('existing-owner').role,'owner');
 assert.equal(existing.get('existing-owner').email,'owner@example.invalid');
 await cloud.approveAccessRequest('new-contributor','new@example.invalid');
 assert.equal(existing.get('new-contributor').role,'contributor');
 assert.equal(calls.filter(c=>c[0]==='upsert').every(c=>c[3].ignoreDuplicates===true),true);
});
test('omitted portrait does not clear existing image',async()=>{
 const {cloud,calls}=fixture();
 await cloud.reviewChangeRequest(req({name:'Updated'}),'approved','',[member]);
 assert.equal(calls.find(c=>c[0]==='rpc')[2].p_member.photo_path,member.photoPath);
 assert.equal(calls.some(c=>c[0]==='remove'),false);
});
test('explicit removal clears portrait only after successful save',async()=>{
 const {cloud,calls}=fixture();
 await cloud.reviewChangeRequest(req({photoPath:''}),'approved','',[member]);
 assert.equal(calls.find(c=>c[0]==='rpc')[2].p_member.photo_path,null);
 assert.deepEqual(calls.find(c=>c[0]==='remove'),['remove',[member.photoPath]]);
 assert(calls.findIndex(c=>c[0]==='rpc')<calls.findIndex(c=>c[0]==='remove'));
});
test('save failure preserves previous portrait and does not approve request',async()=>{
 const {cloud,calls}=fixture('owner',{failSave:true});
 await assert.rejects(cloud.reviewChangeRequest(req({photoPath:''}),'approved','',[member]),/fixture save failure/);
 assert.equal(calls.some(c=>c[0]==='remove'||c[0]==='update'),false);
});
test('contributor cannot approve requests or cause storage writes',async()=>{
 const {cloud,calls}=fixture('contributor');
 await assert.rejects(cloud.approveAccessRequest('existing-owner','x@example.invalid'),/Owner access required/);
 await assert.rejects(cloud.reviewChangeRequest(req({photoPath:''}),'approved','',[member]),/Owner access required/);
 assert.deepEqual(calls,[]);
});
