import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
const dist=new URL('../dist/',import.meta.url);
const html=fs.readFileSync(new URL('index.html',dist),'utf8');
const dom=new JSDOM(html,{url:'https://example.invalid/Hierarchy/',runScripts:'outside-only',pretendToBeVisual:true});
const {window:w}=dom,d=w.document;
w.matchMedia=q=>({matches:q.includes('max-width'),addEventListener(){},removeEventListener(){}});
w.requestAnimationFrame=()=>1;w.cancelAnimationFrame=()=>{};w.Path2D=class{moveTo(){}lineTo(){}quadraticCurveTo(){}bezierCurveTo(){}};
w.structuredClone=structuredClone;w.confirm=()=>true;
const state={configured:true,status:'live',user:{id:'owner',email:'owner@example.invalid'},role:'owner',isOwner:true,canView:true,canContribute:true,pendingCounts:{changes:0,access:0}};
const members=[{id:'father',name:'Fixture Father',gen:0,role:'Father',terms:'m',spouse:'mother',parents:[]},{id:'mother',name:'Fixture Mother',gen:0,role:'Mother',terms:'f',spouse:'father',parents:[]},{id:'self',name:'Fixture Self',gen:1,role:'You',parents:['father','mother']},{id:'one',name:'Fixture Child',gen:1,role:'Child',parents:['father']},{id:'duplicate-1',name:'Same Name',gen:0,role:'Member',parents:[]},{id:'duplicate-2',name:'Same Name',gen:0,role:'Member',parents:[]}];
const calls=[];
w.HierarchyCloud={getState:()=>state,isOwner:()=>true,canView:()=>true,canEdit:()=>true,canContribute:()=>true,getPendingInvite:()=>'',init:async()=>({loaded:true,state,members}),listHistory:async()=>({entries:[],next_before:null}),listFamilyEvents:async()=>({events:[],total:0}),listFormerPartnerships:async()=>[],endPartnership:async(...args)=>{calls.push(['end',...args]);return {members}},linkExistingRelation:async(payload)=>{calls.push(['link',payload]);return {members}},saveFamilyEvent:async(row)=>({...row,id:'event1'}),removeFamilyEvent:async()=>({id:'event1'}),mergeDuplicates:async(...args)=>{calls.push(['merge',...args]);return {members}},replaceAllMembers:async list=>{calls.push(['replace',list]);return {members}}};
const ctx=dom.getInternalVMContext();
for(const file of ['journey.js','hierarchy-relationships.js','history.js','milestones.js','duplicate-merge.js','partnerships.js','family-views.js','app.js'])vm.runInContext(fs.readFileSync(new URL(file,dist),'utf8'),ctx,{filename:file});
await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(d.getElementById('app').hidden,false);
const execute=code=>vm.runInContext(code,ctx),byId=id=>d.getElementById(id);
byId('treeTools').click();assert.equal(byId('treeTools').getAttribute('aria-expanded'),'true');assert(byId('treeToolMenu').classList.contains('popover-open'));
byId('mobileViews').click();assert.equal(byId('treeTools').getAttribute('aria-expanded'),'false');assert(byId('nav').classList.contains('popover-open'));
d.querySelector('#nav [data-view="timeline"]').click();assert(!byId('nav').classList.contains('popover-open'));
byId('timelineMilestones').click();await new Promise(resolve=>setTimeout(resolve,0));assert(byId('milestoneForm'));assert.equal(byId('milestoneDate').value,'');
byId('closeModal').click();
for(const [parent,partner] of [['father','Fixture Mother'],['mother','Fixture Father']]){
 execute("quickConnect('"+parent+"')");
 const son=[...d.querySelectorAll('#directRelations button')].find(b=>b.textContent==='Son');
 son.click();assert.equal(byId('includePartner').checked,true);assert(byId('coParent').textContent.includes(partner));byId('includePartner').click();assert.equal(byId('includePartner').checked,false);byId('closeModal').click();
}
execute("quickConnect('self')");
d.querySelector('[data-smart-relation="Brother"]').click();
assert.equal(d.querySelectorAll('#sharedParents input').length,2);
byId('closeModal').click();
execute("openPartnerships('father')");await new Promise(resolve=>setTimeout(resolve,0));assert(byId('endPartnershipForm'));assert(d.querySelector('[data-coparent-index]'));
byId('endPartnershipStatus').value='divorced';byId('endPartnershipForm').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await new Promise(resolve=>setTimeout(resolve,0));
assert.deepEqual(calls.find(x=>x[0]==='end'),['end','father','mother','divorced',null]);
execute('settings()');byId('settingsHistory').click();await new Promise(resolve=>setTimeout(resolve,0));assert(byId('hierarchyHistory'));byId('closeModal').click();
execute('settings()');byId('settingsDuplicates').click();assert(byId('duplicateForm'));assert(!byId('duplicateConfirm').checked);
assert.match(byId('duplicateBackup').textContent,/tree structure/);
assert.match(byId('modalBody').textContent,/former partnerships/);
byId('closeModal').click();
execute('settings()');
assert.match(byId('modalBody').textContent,/Export tree structure/);
assert.match(byId('modalBody').textContent,/not a full backup/);
assert.match(byId('modalBody').textContent,/may be removed/);
assert.match(byId('modalBody').textContent,/dependent records may prevent/);
const input=byId('importFile');
const confirmMessages=[];
w.confirm=message=>{confirmMessages.push(message);return false};
const load=async raw=>{
 Object.defineProperty(input,'files',{configurable:true,value:raw===null?[]:[{text:async()=>raw}]});
 await input.onchange();
};
await load(null);
await load('not JSON');
await load(JSON.stringify([{id:'bad',name:'Bad',gen:0,parents:['missing']}]));
assert.equal(confirmMessages.length,0);
assert.equal(calls.filter(call=>call[0]==='replace').length,0);
const fixture=JSON.stringify([{id:'fictional',name:'Fictional person',gen:0,parents:[]}]);
await load(fixture);
assert.equal(confirmMessages.length,1);
assert.match(confirmMessages[0],/not a complete family backup/);
assert.match(confirmMessages[0],/Profiles missing from the file may be removed/);
assert.match(confirmMessages[0],/Older files can reinstate a previous partner link/);
assert.equal(calls.filter(call=>call[0]==='replace').length,0);
await load(fixture);
assert.equal(confirmMessages.length,2,'same file can be reviewed again after cancellation');
console.log('PASS: tree export and import scope, duplicate warning, invalid files, cancelled replacement, and retry without write.');

// Actual tree UI: choose a root, then navigate through the omitted maternal ancestry and back.
const branchFixture=[
 {id:'pg',name:'Paternal Grandparent',gen:0,parents:[]},
 {id:'mg',name:'Maternal Grandparent',gen:0,parents:[]},
 {id:'father',name:'Father',gen:1,parents:['pg'],spouse:'mother'},
 {id:'mother',name:'Mother',gen:1,parents:['mg'],spouse:'father'},
 {id:'self',name:'Self',gen:2,role:'You',parents:['father','mother']},
 {id:'aunt',name:'Maternal Aunt',gen:1,parents:['mg']},
 {id:'cousin',name:'Cousin',gen:2,parents:['aunt']}
];
w.confirm=()=>true;
execute("applyRemoteData({members:"+JSON.stringify(branchFixture)+"});setView('tree')");
const canonicalBefore=execute("JSON.stringify(members)");
assert.equal(d.querySelectorAll('.node').length,7);
byId('familyToggle').click();assert.equal(byId('familySidebar').hidden,false);
byId('familySearch').value='Paternal';byId('familySearch').dispatchEvent(new w.Event('input'));
assert.equal(byId('familyChoices').querySelectorAll('button').length,1);
d.querySelector('[data-family-root="pg"]').click();
assert.equal(byId('familySidebar').hidden,true,'mobile navigation collapses after selecting');
assert.equal(d.querySelectorAll('.node').length,4);
assert(!d.querySelector('.node[data-node="mg"]'));
const portal=d.querySelector('.node[data-node="mother"] [data-family-kind="parents"]');
assert(portal);portal.click();
assert(d.querySelector('.node[data-node="mg"]'));
assert(d.querySelector('.node[data-node="aunt"]'));
assert(d.querySelector('.node[data-node="cousin"]'));
assert(!d.querySelector('.node[data-node="pg"]'));
assert(!d.querySelector('.node[data-node="self"]'),'shared bridge stops expansion into previous branch');
byId('familyReturn').click();
assert(d.querySelector('.node[data-node="pg"]'));assert(!d.querySelector('.node[data-node="mg"]'));
assert.equal(execute("JSON.stringify(members)"),canonicalBefore);
Object.defineProperty(byId('viewport'),'clientWidth',{configurable:true,value:360});
Object.defineProperty(byId('viewport'),'clientHeight',{configurable:true,value:640});
execute("reduceMotion.matches=true");
byId('searchOpen').click();byId('searchInput').value='Maternal Grandparent';byId('searchInput').dispatchEvent(new w.Event('input'));
d.querySelector('#searchResults [data-jump="mg"]').click();
assert.equal(d.querySelectorAll('.node').length,7,'global member search opens complete tree if outside branch');
assert.equal(execute("selected"),'mg');
assert(Math.abs(execute("tx + positions.mg.cx*scale")-180)<0.001,'global search centers the visible member');
byId('familyReturn').click();assert(!d.querySelector('.node[data-node="mg"]'),'return to previous branch works after global search');
byId('familyToggle').click();
byId('familySearch').value='Paternal';byId('familySearch').dispatchEvent(new w.Event('input'));
d.querySelector('[data-family-root="pg"]').click();
execute("applyRemoteData({members:"+JSON.stringify(branchFixture.filter(p=>p.id!=='pg'))+"})");
assert.equal(execute("familyScope===null"),true,'removed root falls back safely');
assert.equal(d.querySelectorAll('.node').length,6);
assert.equal(d.querySelector('#familyToggle').getAttribute('aria-expanded'),'false');
execute("applyRemoteData({members:"+JSON.stringify(branchFixture)+"});setView('tree');setFamilySidebar(true)");
byId('familySearch').value='Paternal';byId('familySearch').dispatchEvent(new w.Event('input'));
d.querySelector('[data-family-root="pg"]').click();
const beforeTrace=execute("JSON.stringify(members)");
byId('trace').click();byId('fromPerson').value='pg';byId('toPerson').value='mg';byId('toPerson').dispatchEvent(new w.Event('change'));
assert.equal(byId('traceNow').disabled,false);byId('traceNow').click();
assert.equal(execute("familyScope===null"),true,'trace expands whole graph before rendering path');
assert.equal(d.querySelectorAll('.node').length,7);
assert.equal(execute("JSON.stringify(members)"),beforeTrace);
execute("endPath();setFamilySidebar(true);setLocked(true)");
assert.equal(byId('familyChoices').children.length,0,'sidebar clears private profiles on sign-out');
assert.equal(byId('familyLinks').children.length,0);
w.matchMedia=q=>({matches:false,addEventListener(){},removeEventListener(){}});
execute("setLocked(false);applyRemoteData({members:"+JSON.stringify(branchFixture)+"});setView('tree');setFamilySidebar(true)");
assert(byId('treeView').classList.contains('family-sidebar-open'));
byId('familySearch').value='Paternal';byId('familySearch').dispatchEvent(new w.Event('input'));
d.querySelector('[data-family-root="pg"]').click();
assert.equal(byId('familySidebar').hidden,false,'desktop keeps the sidebar open after navigation');
byId('familyClose').click();assert.equal(byId('familySidebar').hidden,true);
assert(!byId('treeView').classList.contains('family-sidebar-open'));
assert.equal(d.querySelectorAll('.node').length,4,'collapsing sidebar does not reset tree');

console.log('PASS: linked family sidebar, search, portal, back, canonical identity, global discovery, global trace, removed-root fallback and sign-out clearing.');
console.log('PASS: actual HTML + JS DOM; mobile navigation/tools, both-parent default and opt-out, sibling choice, partnership confirmation, history, milestones and reviewed duplicate entry.');
w.close();
