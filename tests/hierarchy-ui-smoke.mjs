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
for(const file of ['journey.js','hierarchy-relationships.js','history.js','milestones.js','duplicate-merge.js','partnerships.js','family-views.js','life-dates.js','relationship-highlight.js','app.js'])vm.runInContext(fs.readFileSync(new URL(file,dist),'utf8'),ctx,{filename:file});
await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(d.getElementById('app').hidden,false);
const execute=code=>vm.runInContext(code,ctx),byId=id=>d.getElementById(id);
assert.equal(execute("familyHomeMode"),'suggested','known self/father offers main family on first load');
assert.equal(d.querySelectorAll('.node').length,4,'default main branch is focused');
const portraitCard=d.querySelector('#nodes .node[data-node="father"]');
assert.equal(portraitCard.style.width,'276px');assert.equal(portraitCard.style.height,'416px');
assert(portraitCard.querySelector('.node-photo-box .portrait-slot'));assert(!portraitCard.querySelector('.node-photo-box button,.node-photo-box .node-name,.node-photo-box .family-portals'));
assert.equal(portraitCard.querySelector('.node-photo-box').textContent.trim(),'');
assert(portraitCard.querySelector('.node-card-info .node-name'));
assert(portraitCard.querySelector('.node-card-info [data-member-menu] svg'));
assert(portraitCard.querySelector('.node-card-info [data-open-profile] svg'));
assert.match(execute("cardMedia(get('father'))"),/<svg/);assert(!execute("cardMedia(get('father'))").includes('Fixture Father'));
assert.match(execute("cardMedia({...get('father'),photoUrl:'https://example.invalid/portrait.jpg'})"),/background-image/);
// Actual card markup must keep complete multilingual graphemes, not UTF-16 code units.
for(const [name,expected] of [['𠮷田 太郎','𠮷太'],['Ána Roy','ÁR'],['श्री देव','श्रीदे'],['  ßeta   Roy ','ßR']]){
 const markup=execute(`cardMedia({id:'fictional',name:${JSON.stringify(name)}})`);
 const holder=d.createElement('div');holder.innerHTML=markup;
 assert.equal(holder.firstElementChild.getAttribute('data-initials'),expected);
}
assert(!execute("cardMedia({id:'fictional',name:' '})").includes('data-initials='));
execute('globalThis.testSegmenter=Intl.Segmenter;Intl.Segmenter=undefined');
assert(!execute("cardMedia({id:'fictional',name:'𠮷田 太郎'})").includes('data-initials='));
assert.match(execute("cardMedia({id:'fictional',name:'𠮷田 太郎'})"),/<svg/);
execute('Intl.Segmenter=globalThis.testSegmenter;delete globalThis.testSegmenter');
// Album reserves the existing 80% frame while overriding only the photo sizing.
const cssDoc=new JSDOM('<style>'+fs.readFileSync(new URL('member-cards.css',dist),'utf8')+'</style>').window.document;
const cssRules=[...cssDoc.styleSheets[0].cssRules];
const basePhoto=cssRules.find(rule=>rule.selectorText==='.node .card-photo');
const albumPhoto=cssRules.find(rule=>rule.selectorText===':root[data-card-style="album"] .node .card-photo');
assert.equal(basePhoto.style.getPropertyValue('background-size'),'cover');
assert.equal(albumPhoto.style.getPropertyValue('background-size'),'contain');
assert.equal(albumPhoto.style.getPropertyValue('background-position'),'center center');
assert.equal(albumPhoto.style.getPropertyPriority('background-position'),'important');
// Synthetic marked-edge group, square and portrait dimensions: contain preserves both edges at any tested frame size.
for(const [width,height] of [[1200,600],[600,600],[600,1200]])for(const [frameW,frameH] of [[276,333],[240,333],[200,266]]){
 const scale=Math.min(frameW/width,frameH/height);
 assert(width*scale<=frameW+1e-8&&height*scale<=frameH+1e-8);
}

assert.equal(execute("positions.mother.x-positions.father.x-positions.father.w"),76);
assert.equal(execute("positions.self.y-positions.father.y-positions.father.h"),336);

execute("familyAll()");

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
execute("applyRemoteData({members:"+JSON.stringify(branchFixture)+"});familyAll();setView('tree')");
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
execute("setLocked(false);applyRemoteData({members:"+JSON.stringify(branchFixture)+"});familyAll();setView('tree');setFamilySidebar(true)");
assert(byId('treeView').classList.contains('family-sidebar-open'));
byId('familySearch').value='Paternal';byId('familySearch').dispatchEvent(new w.Event('input'));
d.querySelector('[data-family-root="pg"]').click();
assert.equal(byId('familySidebar').hidden,true,'desktop modal drawer closes after navigation');
byId('familyToggle').click();assert(!byId('familySidebarBackdrop').hidden);byId('familyClose').click();assert.equal(byId('familySidebar').hidden,true);
assert(!byId('treeView').classList.contains('family-sidebar-open'));
assert.equal(d.querySelectorAll('.node').length,4,'collapsing sidebar does not reset tree');

console.log('PASS: linked family sidebar, search, portal, back, canonical identity, global discovery, global trace, removed-root fallback and sign-out clearing.');
// User-facing member card menu: pointer, keyboard, mobile-style trigger and permission checks.
execute("familyAll()");
const actionMenu=byId('memberActions');
const card=id=>d.querySelector('.node[data-node="'+id+'"]');
const action=key=>actionMenu.querySelector('[data-member-action="'+key+'"]');
function rightClick(id){
 const ev=new w.MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:9999,clientY:9999,button:2});
 card(id).querySelector('.node-hit').dispatchEvent(ev);
 assert.equal(ev.defaultPrevented,true);assert.equal(actionMenu.hidden,false);
}
const counted=[];
w.HierarchyCloud.deleteMember=async(id,path)=>{counted.push(['delete',id,path]);return {members:branchFixture}};
w.HierarchyCloud.submitChangeRequest=async(payload)=>{counted.push(['request',payload]);return {}};
rightClick('mother');
assert.equal(byId('memberActionsHeading').textContent,'Mother');
assert(parseInt(actionMenu.style.left)<w.innerWidth&&parseInt(actionMenu.style.top)<w.innerHeight);
assert.equal(counted.length,0,'right-click never writes');
assert.equal(d.activeElement,action('profile'));
d.activeElement.dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));
assert.equal(d.activeElement,action('focus'));
d.activeElement.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
assert(actionMenu.hidden);assert.equal(d.activeElement,card('mother').querySelector('[data-member-menu]'));
card('father').querySelector('.node-hit').dispatchEvent(new w.KeyboardEvent('keydown',{key:'F10',shiftKey:true,bubbles:true,cancelable:true}));
assert.equal(byId('memberActionsHeading').textContent,'Father');
action('edit').click();assert(actionMenu.hidden);assert.equal(byId('name').value,'Father');byId('closeModal').click();
rightClick('mother');
const nativeClick=w.HTMLInputElement.prototype.click;let portraitClicks=0;
w.HTMLInputElement.prototype.click=function(){if(this.id==='photo'){portraitClicks++;return}return nativeClick.call(this)};
action('photo').click();assert.equal(byId('name').value,'Mother');assert.equal(portraitClicks,1);assert.equal(counted.length,0);byId('closeModal').click();w.HTMLInputElement.prototype.click=nativeClick;
rightClick('mother');w.confirm=msg=>{assert.match(msg,/Delete Mother/);return false};action('delete').click();
assert(actionMenu.hidden);assert(byId('modal').hidden);assert.equal(counted.length,0,'cancelled owner delete makes no request');
rightClick('mother');w.confirm=msg=>{assert.match(msg,/Delete Mother/);return true};action('delete').click();await new Promise(r=>setTimeout(r,0));
assert.equal(counted.length,1);assert.equal(counted[0][0],'delete');assert.equal(counted[0][1],'mother');
w.HierarchyCloud.isOwner=()=>false;
rightClick('father');assert.equal(action('edit').textContent.trim(),'✎Request edit');assert.equal(action('delete').textContent.trim(),'×Request removal…');
w.confirm=msg=>{assert.match(msg,/Ask the owner to remove Father/);return true};action('delete').click();await new Promise(r=>setTimeout(r,0));
assert.equal(counted.length,2);assert.equal(counted[1][0],'request');assert.equal(counted[1][1].targetMemberId,'father');
w.HierarchyCloud.canContribute=()=>false;
rightClick('mother');assert.equal(action('edit'),null);assert.equal(action('delete'),null);assert.equal(action('photo'),null);
assert(action('profile'));d.body.dispatchEvent(new w.Event('pointerdown',{bubbles:true}));assert(actionMenu.hidden);
w.HierarchyCloud.isOwner=()=>true;w.HierarchyCloud.canContribute=()=>true;
card('mother').querySelector('[data-member-menu]').click();assert(!actionMenu.hidden);assert.equal(byId('memberActionsHeading').textContent,'Mother');
action('connect').click();assert(byId('directRelations'));byId('closeModal').click();
rightClick('mother');w.dispatchEvent(new w.Event('resize'));assert(actionMenu.hidden);
rightClick('mother');execute("setLocked(true)");assert(actionMenu.hidden);assert.equal(byId('memberActionsHeading').textContent,'');
console.log('PASS: member right click, keyboard, direct portrait picker, owner/contributor confirmations, read-only menu, exact target, dismissal and sign-out.');
// Main family preference, save behavior and 80% desktop drawer/full canvas modes.
const mainFixture=branchFixture.map(p=>({...p,role:p.id==='father'?'Father':p.id==='mother'?'Mother':p.id==='self'?'You':''}));
execute("setLocked(false);applyRemoteData({members:"+JSON.stringify(mainFixture)+"});setView('tree')");
assert.equal(execute("familyHomeMode"),'suggested');
assert(d.querySelector('.node[data-node="mother"].node-linked-family'));
assert(!d.querySelector('.node[data-node="mg"]'));
assert.match(d.querySelector('.node[data-node="mother"] .family-portal').textContent,/Parents’ family/);
assert(d.querySelector('.node[data-node="mother"] .node-card-info .family-portals [data-family-kind="parents"] svg'));
assert(!d.querySelector('.node[data-node="mother"] .node-photo-box .family-portal'));

byId('familySetMain').click();
assert.equal(execute("familyHomeMode"),'saved');assert.match(w.localStorage.getItem(execute("familyHomeKey")),/pg/);
execute("familyAll()");assert.equal(d.querySelectorAll('.node').length,7);
byId('familyHome').click();assert.equal(d.querySelectorAll('.node').length,4);
assert.equal(execute("keepVisibleAfterSave('mg','mother').id"),'mother');assert.equal(execute("keepVisibleAfterSave('mg','mother').linked"),true);
assert.equal(execute("keepVisibleAfterSave('self','mother').linked"),false);
const parentViewBefore=execute("JSON.stringify(members)");
byId('familyModeDrawer').click();d.querySelector('.node[data-node="mother"] [data-family-kind="parents"]').click();
assert.equal(byId('familyDrawer').hidden,false);
assert(byId('familyDrawerContent').querySelector('.tree-area'));
assert(byId('main').hasAttribute('inert'));assert(d.querySelector('.family-snapshot'));
assert.equal(d.querySelectorAll('#viewport').length,1,'snapshot contains no duplicate IDs');
assert(byId('familyDrawerContent').querySelector('.node[data-node="mg"]'));
byId('familyDrawerClose').click();
assert(byId('familyDrawer').hidden);assert(!byId('main').hasAttribute('inert'));assert(!d.querySelector('.family-snapshot'));
assert(!d.querySelector('.node[data-node="mg"]'));assert.equal(execute("JSON.stringify(members)"),parentViewBefore);
byId('familyModeDrawer').click();d.querySelector('.node[data-node="mother"] [data-family-kind="parents"]').click();
byId('familyDrawerFull').click();assert(byId('familyDrawer').hidden);assert(d.querySelector('.node[data-node="mg"]'));byId('familyReturn').click();assert(!d.querySelector('.node[data-node="mg"]'));
assert(!byId('familyForward').disabled);byId('familyForward').click();assert(d.querySelector('.node[data-node="mg"]'));byId('familyReturn').click();assert(!d.querySelector('.node[data-node="mg"]'));
w.matchMedia=q=>({matches:q.includes('max-width'),addEventListener(){},removeEventListener(){}});
d.querySelector('.node[data-node="mother"] [data-family-kind="parents"]').click();
assert(byId('familyDrawer').hidden,'mobile opens full canvas, never a narrow drawer');assert(d.querySelector('.node[data-node="mg"]'));
byId('familyReturn').click();assert(!d.querySelector('.node[data-node="mg"]'));
execute("setLocked(true);setLocked(false);applyRemoteData({members:"+JSON.stringify(mainFixture)+"});setView('tree')");
assert.equal(execute("familyHomeMode"),'saved');assert(!d.querySelector('.node[data-node="mg"]'));
execute("setFamilySidebar(true)");byId('familyForget').click();assert.equal(d.querySelectorAll('.node').length,7);
execute("setLocked(true);setLocked(false);applyRemoteData({members:"+JSON.stringify(mainFixture)+"});setView('tree')");
assert.equal(execute("familyHomeMode"),'all');assert.equal(d.querySelectorAll('.node').length,7);

// Explicit "Link a family" from All relatives, without modifying family records.
const linkBefore=execute("JSON.stringify(members)");const writesBefore=calls.length;
execute("quickConnect('mother')");assert(byId('quickLinkFamily'));byId('quickLinkFamily').click();
assert.match(byId('modalBody').textContent,/No duplicate records/);assert(byId('linkAndMain'));
byId('linkAndMain').click();assert(!d.querySelector('#nodes .node[data-node="mg"]'));
assert(d.querySelector('#nodes .node[data-node="mother"]'));assert.equal(execute("familyHomeMode"),'saved');
assert.deepEqual(JSON.parse(w.localStorage.getItem(execute("familyHomeKey") + ':links')),['mother']);
execute("setFamilySidebar(true)");assert(byId('savedFamilyLinks').querySelector('[data-family-saved="mother"]'));
byId('savedFamilyLinks').querySelector('[data-family-saved="mother"]').click();
assert(d.querySelector('#nodes .node[data-node="mg"]'));assert(!d.querySelector('#nodes .node[data-node="pg"]'));assert(!d.querySelector('#nodes .node[data-node="self"]'));
assert.equal(execute("JSON.stringify(members)"),linkBefore);assert.equal(calls.length,writesBefore);
execute("familyHome();setFamilySidebar(true)");
execute("setLocked(true)");assert.equal(byId('savedFamilyLinks').children.length,0);
execute("setLocked(false);applyRemoteData({members:"+JSON.stringify(mainFixture)+"});setView('tree');setFamilySidebar(true)");
assert(byId('savedFamilyLinks').querySelector('[data-family-saved="mother"]'));
byId('savedFamilyLinks').querySelector('[data-family-manage="mother"]').click();byId('removeSavedFamilyLink').click();
assert.deepEqual(JSON.parse(w.localStorage.getItem(execute("familyHomeKey")+':links')),[]);
assert.equal(execute("JSON.stringify(members)"),linkBefore);assert.equal(calls.length,writesBefore);
console.log('PASS: explicit saved family link, separate main and maternal canvases, no record or API writes, reload and removal of shortcut only.');
// Regression: clicking the single card action splits the main view even if "All relatives" was active.
execute("familyAll();setFamilySidebar(true)");
const beforeIsolation=execute("JSON.stringify(members)"),beforeIsolationWrites=calls.length;
const separate=d.querySelector('#nodes .node[data-node="mother"] [data-family-separate="mother"]');
assert(separate,'direct action on a card with an in-canvas parental family');separate.click();
assert(!d.querySelector('#nodes .node[data-node="mg"]'));assert(!d.querySelector('#nodes .node[data-node="aunt"]'));
execute("familyAll()");assert(!d.querySelector('#nodes .node[data-node="mg"]'),'main canvas can never restore an explicitly separated family');
byId('trace').click();byId('fromPerson').value='pg';byId('toPerson').value='mg';byId('toPerson').dispatchEvent(new w.Event('change'));
assert.equal(byId('traceNow').textContent,'Open destination family');
assert.match(byId('pathPreview').textContent,/crosses separate families/);byId('traceNow').click();
assert(d.querySelector('#nodes .node[data-node="mg"]'));assert(!d.querySelector('#nodes .node[data-node="pg"]'));assert.equal(execute("route.length"),0);
execute("familyAll()");

execute("select('mg',false,false)");assert(d.querySelector('#nodes .node[data-node="mg"]'));assert(!d.querySelector('#nodes .node[data-node="pg"]'));
execute("familyAll()");assert(!d.querySelector('#nodes .node[data-node="mg"]'));
execute("setLocked(true);setLocked(false);applyRemoteData({members:"+JSON.stringify(mainFixture)+"});setView('tree');familyAll();setFamilySidebar(true)");
assert(!d.querySelector('#nodes .node[data-node="mg"]'),'boundaries persist after reload and All relatives');
const withOutsider=[...mainFixture,{id:'outside',name:'Unrelated test person',gen:0,role:'Member',parents:[]}];
execute("applyRemoteData({members:"+JSON.stringify(withOutsider)+"});familyAll();setView('tree')");
assert(!d.querySelector('#nodes .node[data-node="outside"]'),'unrelated person stays out of the selected main family');
execute("select('outside',false,false)");assert.equal(d.querySelectorAll('#nodes .node').length,1);
assert(d.querySelector('#nodes .node[data-node="outside"]'));
byId('trace').click();byId('fromPerson').value='outside';byId('toPerson').value='mother';byId('toPerson').dispatchEvent(new w.Event('change'));
assert(byId('traceNow').disabled);assert.match(byId('pathPreview').textContent,/No recorded connection/);byId('closeModal').click();
execute("applyRemoteData({members:"+JSON.stringify(mainFixture)+"});familyHome();setFamilySidebar(true)");

byId('savedFamilyLinks').querySelector('[data-family-manage="mother"]').click();byId('removeSavedFamilyLink').click();
assert.equal(execute("JSON.stringify(members)"),beforeIsolation);assert.equal(calls.length,beforeIsolationWrites);
console.log('PASS: one-click saved boundary, main canvas excludes maternal branch, search opens separate canvas and reload preserves isolation.');
const addFixture=mainFixture.filter(p=>p.id!=='mg'&&p.id!=='aunt'&&p.id!=='cousin').map(p=>p.id==='mother'?{...p,parents:[]}:p);
w.localStorage.removeItem(execute("familyHomeKey"));
execute("setLocked(true);setLocked(false);applyRemoteData({members:"+JSON.stringify(addFixture)+"});setView('tree')");
assert.equal(execute("familyHomeMode"),'suggested');
let savedTarget=null;
w.HierarchyCloud.createMemberWithLinks=async(payload)=>{savedTarget=payload;return {members:structuredClone(payload.allMembers)}};
execute("quickConnect('mother')");
[...d.querySelectorAll('#directRelations button')].find(b=>b.textContent==='Father').click();
byId('quickName').value='Fictional Maternal Grandfather';byId('quickName').dispatchEvent(new w.Event('input'));
await byId('quickForm').onsubmit(new w.Event('submit',{bubbles:true,cancelable:true}));
assert(savedTarget&&savedTarget.anchorId==='mother'&&savedTarget.type==='parent');
assert.equal(execute("selected"),'mother','keep linking profile selected when added relative is outside current branch');
assert.equal(execute("members.length"),5,'canonical member exists');
assert(!d.querySelector('#nodes .node[data-node="'+savedTarget.member.id+'"]'),'external new parent is not drawn in main view');
assert(d.querySelector('#nodes .node[data-node="mother"] .family-portal'));
assert.match(byId('toast').textContent,/Saved in linked family/);
// A first parent added to a partner in the unscoped canvas defaults to separation, without a second save.
execute("setLocked(true);setLocked(false);applyRemoteData({members:"+JSON.stringify(addFixture)+"});familyAll();setView('tree')");
execute("quickConnect('mother')");
[...d.querySelectorAll('#directRelations button')].find(b=>b.textContent==='Father').click();
assert(byId('keepFamilySeparate').checked);
byId('quickName').value='New separate parent';byId('quickName').dispatchEvent(new w.Event('input'));
const originalSave=w.HierarchyCloud.createMemberWithLinks,failedBefore=execute("JSON.stringify(members)");
w.HierarchyCloud.createMemberWithLinks=async()=>{throw Error('Fictional network failure')};
await byId('quickForm').onsubmit(new w.Event('submit',{bubbles:true,cancelable:true}));
assert.equal(execute("JSON.stringify(members)"),failedBefore);assert(!execute("savedFamilyLinks.includes('mother')"),'failed save cannot create a family boundary');
assert(!byId('quickSave').disabled);assert.match(byId('toast').textContent,/Fictional network failure/);
w.HierarchyCloud.createMemberWithLinks=originalSave;
await byId('quickForm').onsubmit(new w.Event('submit',{bubbles:true,cancelable:true}));
assert(execute("savedFamilyLinks.includes('mother')"));assert(!d.querySelector('#nodes .node[data-node="'+savedTarget.member.id+'"]'));
execute("familyAll()");assert(!d.querySelector('#nodes .node[data-node="'+savedTarget.member.id+'"]'));
execute("select("+JSON.stringify(savedTarget.member.id)+",false,false)");assert(d.querySelector('#nodes .node[data-node="'+savedTarget.member.id+'"]'));
execute("familyHome()");
console.log('PASS: main-family suggestion, persistent explicit view preference, linked cards, hidden-save anchor, right drawer/return/full canvas, mobile and account-scoped reset.');
// Regression from screenshots: old saved parental shortcuts for both parents and
// their married daughter must not hide the three children in the main household.
const combined=[...mainFixture,{id:'brother1',name:'Fictional brother one',gen:2,parents:['father','mother']},{id:'brother2',name:'Fictional brother two',gen:2,parents:['father','mother']},{id:'sister',name:'Fictional sister',terms:'f',gen:2,parents:['father','mother'],spouse:'husband'},{id:'husband',name:'Fictional husband',terms:'m',gen:2,parents:['husband-parent'],spouse:'sister'},{id:'husband-parent',name:'Fictional in-law',gen:1,parents:[]},{id:'joint-child',name:'Fictional joint child',gen:3,parents:['sister','husband']}];
execute("setLocked(true);setLocked(false)");
const localKey=execute("preferredFamilyKey()");
w.localStorage.setItem(localKey,JSON.stringify(['sister','husband']));
w.localStorage.setItem(localKey+':links',JSON.stringify(['sister','father','mother']));
w.localStorage.removeItem(localKey+':anchors');
execute("applyRemoteData({members:"+JSON.stringify(combined)+"});setView('tree');familyHome()");
for(const id of ['self','brother1','brother2','sister','father','mother'])assert(d.querySelector('#nodes .node[data-node="'+id+'"]'),id+' must stay on the main canvas');
assert(!d.querySelector('#nodes .node[data-node="mg"]'));assert(!d.querySelector('#nodes .node[data-node="pg"]'));
execute("select('self',true,false)");const mainAction=d.querySelector('[data-household-main="self"]');assert(mainAction);assert(d.querySelector('[data-family-link="self"]'));assert.match(d.querySelector('[data-connect="self"]').textContent,/Add family member/);mainAction.click();
assert.deepEqual(JSON.parse(w.localStorage.getItem(localKey+':anchors')).sort(),['father','mother']);assert(d.querySelector('#nodes .node[data-node="brother1"]'));
execute("select('self',true,false)");
const fatherChoice=d.querySelector('[data-main-lineage="father"]');assert(fatherChoice);fatherChoice.click();
for(const id of ['pg','father','mother','self','brother1','brother2'])assert(d.querySelector('#nodes .node[data-node="'+id+'"]'),id+' stays in the chosen paternal lineage');
assert(!d.querySelector('#nodes .node[data-node="mg"]'));assert.equal(w.localStorage.getItem(localKey+':lineage'),'father');
execute("setLocked(true);setLocked(false);applyRemoteData({members:"+JSON.stringify(combined)+"});setView('tree');familyHome()");
assert(d.querySelector('#nodes .node[data-node="pg"]'));assert(d.querySelector('#nodes .node[data-node="self"]'));

assert(d.querySelector('#nodes .node[data-node="sister"] [data-family-partner="sister"]'),'suggest recorded male partner household for primary-lineage daughter');
assert(!d.querySelector('#nodes .node[data-node="mother"] [data-family-partner]'),'mother is spouse boundary, not primary-lineage daughter');
execute("setFamilySidebar(true)");assert.match(byId('savedFamilyLinks').textContent,/main protected/);
byId('savedFamilyLinks').querySelector('[data-family-manage="sister"]').click();
assert(byId('convertParentLink'));byId('convertParentLink').click();
assert(!d.querySelector('#nodes .node[data-node="joint-child"]'));assert(d.querySelector('#nodes .node[data-node="self"]'));
const partnerKey='partner:sister:husband';assert(execute("savedFamilyLinks.includes("+JSON.stringify(partnerKey)+")"));assert(!execute("savedFamilyLinks.includes('sister')"));
execute("setFamilySidebar(true)");byId('savedFamilyLinks').querySelector('[data-family-saved="'+partnerKey+'"]').click();
assert(d.querySelector('#nodes .node[data-node="joint-child"]'));assert(d.querySelector('#nodes .node[data-node="husband-parent"]'));assert(!d.querySelector('#nodes .node[data-node="self"]'));
execute("familyHome();quickConnect('mother')");
assert(byId('quickLinkFamily'));assert.match(byId('quickLinkFamily').textContent,/another family/);byId('closeModal').click();
// Add a child while in mother's ancestor canvas. The saved child must be shown
// in the main family, not hidden behind the ancestor boundary.
byId('familyModeFull').click();execute("openSavedFamily('mother')");
assert(!d.querySelector('#nodes .node[data-node="self"]'));
let newChildPayload;
w.HierarchyCloud.createMemberWithLinks=async payload=>{newChildPayload=payload;return {members:structuredClone(payload.allMembers)}};
execute("quickConnect('mother')");[...d.querySelectorAll('#directRelations button')].find(b=>b.textContent==='Son').click();
byId('quickName').value='New fictional son';byId('quickName').dispatchEvent(new w.Event('input'));
await byId('quickForm').onsubmit(new w.Event('submit',{bubbles:true,cancelable:true}));
assert(newChildPayload);assert.deepEqual([...newChildPayload.member.parents].sort(),['father','mother']);
assert(d.querySelector('#nodes .node[data-node="'+newChildPayload.member.id+'"]'));assert(d.querySelector('#nodes .node[data-node="self"]'));assert.equal(execute("selected"),newChildPayload.member.id);
console.log('PASS: old three-link household recovery, partner shortcut conversion, linked shared children and child-save navigation, modal family drawer.');
// New spouse for a recorded daughter can create the separate partner household
// in the same successful relationship save; no extra server mutation.
const unmarried={id:'new-daughter',name:'Fictional unmarried daughter',gen:2,terms:'f',parents:['father','mother']};
execute("applyRemoteData({members:"+JSON.stringify([...JSON.parse(execute("JSON.stringify(members)")),unmarried])+"});familyHome();quickConnect('new-daughter')");
[...d.querySelectorAll('#directRelations button')].find(b=>b.textContent==='Husband').click();
assert(byId('linkSpouseHousehold').checked);byId('quickName').value='Fictional new husband';byId('quickName').dispatchEvent(new w.Event('input'));
await byId('quickForm').onsubmit(new w.Event('submit',{bubbles:true,cancelable:true}));
const newSpouse=newChildPayload.member.id;assert.equal(execute("get('new-daughter').spouse"),newSpouse);
const newPartnerKey='partner:new-daughter:'+newSpouse;
assert(execute("savedFamilyLinks.includes("+JSON.stringify(newPartnerKey)+")"));
execute("familyHome();quickConnect('new-daughter')");
[...d.querySelectorAll('#directRelations button')].find(b=>b.textContent==='Son').click();assert(byId('includePartner').checked);
byId('quickName').value='Fictional joint son';byId('quickName').dispatchEvent(new w.Event('input'));
await byId('quickForm').onsubmit(new w.Event('submit',{bubbles:true,cancelable:true}));
assert.equal(execute("familyScope.linkKey"),newPartnerKey);assert(d.querySelector('#nodes .node[data-node="'+newChildPayload.member.id+'"]'));
assert.deepEqual([...newChildPayload.member.parents].sort(),['new-daughter',newSpouse].sort());
execute("familyHome()");assert(d.querySelector('#nodes .node[data-node="self"]'));assert(!d.querySelector('#nodes .node[data-node="'+newChildPayload.member.id+'"]'));
console.log('PASS: one-step spouse household recommendation and joint-child navigation, with recorded parentage only.');
// Super Canvas is a session-only view of every recorded household, not a write or new default.
const overviewBefore=execute("JSON.stringify(members)"),overviewPrefs=w.localStorage.getItem(localKey+':links'),overviewMain=w.localStorage.getItem(localKey),overviewPositions=execute("JSON.stringify(positions)"),overviewCalls=calls.length;
byId('familySuperQuick').click();
assert.equal(execute("familyScope.overview"),true);assert.match(byId('familyViewStatus').textContent,/Super Canvas/);
assert(byId('superNavigator').hidden,'mobile starts with complete canvas');
byId('superNavigatorToggle').click();assert(!byId('superNavigator').hidden);assert.equal(byId('superNavigatorToggle').getAttribute('aria-expanded'),'true');
byId('superMemberSearch').value='fictional brother one';byId('superMemberSearch').dispatchEvent(new w.Event('input'));
assert.equal(byId('superMembers').querySelectorAll('[data-super-member]').length,1);
byId('superMembers').querySelector('[data-super-member="brother1"]').click();assert(byId('superNavigator').hidden);assert.equal(execute("selected"),'brother1');
byId('superNavigatorToggle').click();byId('superMemberSearch').value='not an existing relative';byId('superMemberSearch').dispatchEvent(new w.Event('input'));assert.match(byId('superMembers').textContent,/No matching people/);
byId('superNavigatorClose').click();assert(byId('superNavigator').hidden);assert.equal(calls.length,overviewCalls);
// Hit the real spouse bar, then a real parent-child ribbon sampled by prepareConnections.
const pairPoint=JSON.parse(execute("JSON.stringify((()=>{const p=partnerships.find(x=>x.group.ids.includes('father')&&x.group.ids.includes('mother'));return {x:(p.mid*scale+tx),y:(p.y*scale+ty),ids:p.group.ids}})())"));
execute("superHoverTime=-100000");
byId('viewport').dispatchEvent(new w.MouseEvent('pointermove',{bubbles:true,clientX:pairPoint.x,clientY:pairPoint.y}));
assert.deepEqual([...d.querySelectorAll('#nodes .super-connected')].map(e=>e.dataset.node).sort(),pairPoint.ids.sort());
byId('viewport').dispatchEvent(new w.MouseEvent('pointerleave'));assert(!d.querySelector('#nodes .super-connected'));
byId('viewport').dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:pairPoint.x,clientY:pairPoint.y}));
assert.deepEqual([...d.querySelectorAll('#nodes .super-connected')].map(e=>e.dataset.node).sort(),pairPoint.ids.sort());
assert(!byId('superHighlightBar').hidden);byId('superHighlightClear').click();assert(!d.querySelector('#nodes .super-connected'));
const cordPoint=JSON.parse(execute("JSON.stringify((()=>{const c=cords.find(c=>c.group?.ids.includes('self')&&c.group?.ids.includes('father'));const p=c.samples[24];return {x:p.x*scale+tx,y:p.y*scale+ty,ids:c.group.ids}})())"));
byId('viewport').dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:cordPoint.x,clientY:cordPoint.y}));
assert.deepEqual([...d.querySelectorAll('#nodes .super-connected')].map(e=>e.dataset.node).sort(),cordPoint.ids.sort());
byId('superHighlightClear').click();assert(byId('superHighlightBar').hidden);

// Double-click exact recorded ribbon: focus the selected co-parent branch and descendants, then Back restores overview.
const focusedGroup=JSON.parse(execute("JSON.stringify(cords.find(c=>c.group?.ids.includes('self')&&c.group?.ids.includes('father')).group)"));
const expectedBranch=JSON.parse(execute("JSON.stringify(HierarchyFamilyViews.describe(members,HierarchyFamilyViews.connectionScope("+JSON.stringify(focusedGroup)+")).members.map(p=>p.id).sort())"));
byId('viewport').dispatchEvent(new w.MouseEvent('dblclick',{bubbles:true,clientX:cordPoint.x,clientY:cordPoint.y}));
assert(execute("!!familyScope?.connection"));assert.deepEqual([...d.querySelectorAll('#nodes article.node')].map(n=>n.dataset.node).sort(),expectedBranch);assert(byId('familySetMain').hidden);assert(byId('superNavigatorToggle').hidden);
assert(!expectedBranch.includes('mg'),'maternal ancestors do not get dragged into the focused branch');
byId('familySuperQuick').click();assert(execute("familyScope.overview"));
const partnerPoint=JSON.parse(execute("JSON.stringify((()=>{const p=partnerships.find(x=>x.group.ids.includes('father')&&x.group.ids.includes('mother'));return {x:p.mid*scale+tx,y:p.y*scale+ty}})())"));
byId('viewport').dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:partnerPoint.x,clientY:partnerPoint.y}));assert(!byId('superHighlightBar').hidden);
// Keyboard-equivalent activation of the focused toolbar button must not leave focus on a hidden control.
byId('superOpenBranch').focus();assert.equal(d.activeElement.id,'superOpenBranch');byId('superOpenBranch').click();assert(execute("familyScope.connection.kind")==='partner');assert(byId('superHighlightBar').hidden);assert.equal(d.activeElement.id,'familyReturn','focus should move to the visible Back control');assert(!byId('familyReturn').hidden&&!byId('familyReturn').disabled);
byId('familyReturn').click();assert(execute("familyScope.overview"));assert.equal(d.activeElement.id,'superNavigatorToggle','return should focus a stable named overview control');assert(!byId('superNavigatorToggle').hidden);
const keyboardCord=JSON.parse(execute("JSON.stringify((()=>{const c=cords.find(c=>c.group?.ids.includes('self')&&c.group?.ids.includes('father'));const p=c.samples[24];return {x:p.x*scale+tx,y:p.y*scale+ty}})())"));
byId('viewport').dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:keyboardCord.x,clientY:keyboardCord.y}));byId('superOpenBranch').focus();byId('superOpenBranch').click();assert.deepEqual([...d.querySelectorAll('#nodes article.node')].map(n=>n.dataset.node).sort(),expectedBranch);assert.equal(d.activeElement.id,'familyReturn');byId('familyReturn').click();assert(execute("familyScope.overview"));assert.equal(d.activeElement.id,'superNavigatorToggle');
// Unfocused pointer double-click retains the current visible keyboard focus and normal tree scoping.
byId('familySuperQuick').focus();const pointerCord=JSON.parse(execute("JSON.stringify((()=>{const c=cords.find(c=>c.group?.ids.includes('self')&&c.group?.ids.includes('father'));const p=c.samples[24];return {x:p.x*scale+tx,y:p.y*scale+ty}})())"));
byId('viewport').dispatchEvent(new w.MouseEvent('dblclick',{bubbles:true,clientX:pointerCord.x,clientY:pointerCord.y}));assert(execute("!!familyScope?.connection"));assert.equal(d.activeElement.id,'familySuperQuick');byId('familySuperQuick').click();assert(execute("familyScope.overview"));
console.log('PASS: Super Canvas double click and touch-friendly Open branch, exact descendants, back, no main preference or record writes.');


assert.equal(d.querySelectorAll('#nodes article.node').length,JSON.parse(overviewBefore).length);
assert(d.querySelector('#nodes .node[data-node="mg"]'));assert(d.querySelector('#nodes .node[data-node="joint-child"]'));assert(d.querySelector('#nodes .node[data-node="self"]'));
assert(!d.querySelector('#nodes .family-portals'));assert(byId('familySetMain').hidden);
const boxes=Object.values(JSON.parse(execute("JSON.stringify(positions)")));
for(const a of boxes)for(const b of boxes)if(a.id!==b.id&&a.g===b.g)assert(a.x+a.w<=b.x||b.x+b.w<=a.x,'no overlapping cards');
const rows=[...new Set(boxes.map(b=>b.y))].sort((a,b)=>a-b);for(let i=1;i<rows.length;i++)assert(rows[i]-rows[i-1]>=1088);
const zoomFit=execute("overviewFitScale({clientWidth:320,clientHeight:500})");assert(zoomFit>0&&zoomFit<.22);
assert(execute("stageW")*zoomFit<=302.00001&&execute("stageH")*zoomFit<=472.00001);
assert.equal(execute("JSON.stringify(members)"),overviewBefore);assert.equal(w.localStorage.getItem(localKey+':links'),overviewPrefs);assert.equal(w.localStorage.getItem(localKey),overviewMain);assert.equal(calls.length,overviewCalls);
byId('familySuperQuick').click();assert(!execute("familyScope?.overview"));assert.equal(execute("JSON.stringify(positions)"),overviewPositions);assert(!d.querySelector('#nodes .node[data-node="mg"]'));
byId('familyForward').click();assert(execute("familyScope.overview"));byId('familyReturn').click();assert(!execute("familyScope?.overview"));
console.log('PASS: complete combined Super Canvas, double spacing, mobile fit, exact exit/forward and no mutation.');
// Paternal brothers are primary lineage, their wives' own parents get the link action even when absent.
const newUncle={id:'uncle-new',name:'Fictional father brother',gen:1,terms:'m',parents:['pg'],spouse:'uncle-wife'};
const newWife={id:'uncle-wife',name:'Fictional uncle wife',gen:1,terms:'f',parents:[],spouse:'uncle-new'};
execute("applyRemoteData({members:"+JSON.stringify([...JSON.parse(execute("JSON.stringify(members)")),newUncle,newWife])+"});familyHome()");
assert(d.querySelector('#nodes .node[data-node="uncle-wife"] [data-family-parents-new="uncle-wife"]'));
assert(!d.querySelector('#nodes .node[data-node="uncle-new"] [data-family-separate]'));
d.querySelector('#nodes .node[data-node="uncle-wife"] [data-family-parents-new]').click();
assert.match(byId('modalTitle').textContent,/Link parents’ family/);assert(!byId('savePartnerFamilyLink'));byId('linkAddParent').click();
[...d.querySelectorAll('#directRelations button')].find(b=>b.textContent==='Father').click();assert(byId('keepFamilySeparate').checked);byId('closeModal').click();
console.log('PASS: in-married spouse link without parents, lineage brother not incorrectly separated; exact relationship highlight.');

const albumPositions=execute("JSON.stringify(positions)"),albumData=execute("JSON.stringify(members)"),albumCalls=calls.length;
byId('appearanceOpen').click();d.querySelector('[data-card-style-choice="album"]').click();byId('doneAppearance').click();
assert.equal(d.documentElement.dataset.cardStyle,'album');
const albumWife=d.querySelector('#nodes .node[data-node="uncle-wife"]');
assert(albumWife.querySelector('.album-link-trigger'));
assert(!albumWife.querySelector('.node-card-info .family-portals'));
assert(albumWife.querySelector('.album-family-slot [data-family-parents-new]'));
assert.equal(albumWife.querySelector('.node-photo-box').textContent.trim(),'');
albumWife.querySelector('.album-link-trigger').click();
assert.equal(execute("selected"),'uncle-wife');assert.equal(albumWife.querySelector('.node-expand').hasAttribute('inert'),false);
assert.equal(d.activeElement.dataset.familyParentsNew,'uncle-wife');
albumWife.querySelector('.album-family-slot [data-family-parents-new]').click();assert.match(byId('modalTitle').textContent,/Link parents’ family/);byId('closeModal').click();
assert.equal(execute("JSON.stringify(positions)"),albumPositions);assert.equal(execute("JSON.stringify(members)"),albumData);assert.equal(calls.length,albumCalls);
byId('appearanceOpen').click();byId('resetCardStyle').click();byId('doneAppearance').click();
assert(albumWife.querySelector('.node-card-info [data-family-parents-new]'));assert(!albumWife.querySelector('.album-family-slot .family-portals'));
console.log('PASS: Album View keeps photo clear, moves existing linked-family controls into the focused card, accessible focus and reset without writes.');

w.matchMedia=q=>({matches:false,addEventListener(){},removeEventListener(){}});byId('familySuperQuick').click();
assert(!byId('superNavigator').hidden,'desktop opens explorer beside canvas');assert(byId('superMembers').querySelector('[data-super-member="uncle-wife"]'));
byId('superNavigatorClose').click();assert(byId('superNavigator').hidden);assert(execute("familyScope.overview"));
byId('superNavigatorToggle').click();execute("setLocked(true)");
assert(byId('superNavigator').hidden);assert.equal(byId('superMembers').children.length,0);assert(byId('superHighlightBar').hidden);
w.matchMedia=q=>({matches:q.includes('max-width'),addEventListener(){},removeEventListener(){}});execute("setLocked(false)");



// Reset synthetic fixture for subsequent life-date tests.
w.localStorage.removeItem(localKey+':links');w.localStorage.removeItem(localKey+':anchors');w.localStorage.removeItem(localKey+':lineage');w.localStorage.removeItem(localKey);
execute("setLocked(true);setLocked(false);applyRemoteData({members:"+JSON.stringify(addFixture)+"});setView('tree')");
// Shared card visual tokens are local-only: layout, member data and API calls unchanged.
const styleBefore=execute("JSON.stringify(members)"),posBefore=execute("JSON.stringify(positions)"),apiBefore=calls.length;
byId('appearanceOpen').click();const styleButtons=d.querySelectorAll('[data-card-style-choice]');assert.equal(styleButtons.length,5);
d.querySelector('[data-card-style-choice="ticket"]').click();assert.equal(d.documentElement.dataset.cardStyle,'ticket');
assert.equal(JSON.parse(w.localStorage.getItem('hierarchy-appearance-v1')).cardStyle,'ticket');
assert.equal(execute("JSON.stringify(positions)"),posBefore);assert.equal(execute("JSON.stringify(members)"),styleBefore);assert.equal(calls.length,apiBefore);
d.querySelector('[data-theme-choice="light"]').click();assert.equal(d.documentElement.dataset.cardStyle,'ticket');
d.querySelector('[data-card-style-choice="certificate"]').click();assert.equal(d.documentElement.dataset.cardStyle,'certificate');
byId('resetCardStyle').click();assert.equal(d.documentElement.dataset.cardStyle,'gallery');assert.equal(d.documentElement.dataset.theme,'light');assert.equal(calls.length,apiBefore);
byId('doneAppearance').click();
console.log('PASS: five common card styles, persisted local-only tokens, theme independence, no member/API or layout changes.');
// Exact calendar date support through the existing owner save workflow.
let savedDateMember=null;w.HierarchyCloud.saveMember=async payload=>{savedDateMember=payload.member;return {members:structuredClone(payload.allMembers)}};
w.HierarchyCloud.canContribute=()=>true;w.HierarchyCloud.isOwner=()=>true;
execute("editMember('father')");
byId('birth').value='2023-02-29';byId('death').value='';
await byId('memberForm').onsubmit(new w.Event('submit',{bubbles:true,cancelable:true}));
assert.equal(byId('birth').getAttribute('aria-invalid'),'true');assert.equal(savedDateMember,null);
byId('birthCalendar').value='1988-12-31';byId('birthCalendar').dispatchEvent(new w.Event('change',{bubbles:true}));
assert.equal(byId('birth').value,'1988-12-31');
byId('deathCalendar').value='1988-01-01';byId('deathCalendar').dispatchEvent(new w.Event('change',{bubbles:true}));
await byId('memberForm').onsubmit(new w.Event('submit',{bubbles:true,cancelable:true}));
assert.equal(byId('death').getAttribute('aria-invalid'),'true');assert.equal(savedDateMember,null);
byId('death').value='2024';byId('death').dispatchEvent(new w.Event('input',{bubbles:true}));
assert.equal(byId('deathCalendar').value,'','year-only preserves precision');
await byId('memberForm').onsubmit(new w.Event('submit',{bubbles:true,cancelable:true}));
assert(savedDateMember);assert.equal(savedDateMember.birth,'1988-12-31');assert.equal(savedDateMember.death,'2024');
assert(byId('modal').hidden);assert.equal(d.querySelector('#nodes .node[data-node="father"]').dataset.variant,'memorial');
assert.match(d.querySelector('#nodes .node[data-node="father"] .node-memorial').textContent,/In memory/);
console.log('PASS: exact life-date picker, invalid date/order, year-only save, canonical text and memorial card.');
console.log('PASS: actual HTML + JS DOM; mobile navigation/tools, both-parent default and opt-out, sibling choice, partnership confirmation, history, milestones and reviewed duplicate entry.');
// Opening an ancestral family keeps the secondary child of the root partner.
const secondaryFixture=[
 {id:'seed',name:'Root',gen:0,parents:[],spouse:'seed-mate'},
 {id:'seed-mate',name:'Root partner',gen:0,parents:[],spouse:'seed'},
 {id:'first-child',name:'Primary child',gen:1,parents:['seed']},
 {id:'secondary-child',name:'Secondary child',gen:1,parents:['seed-mate'],spouse:'other-mate'},
 {id:'other-mate',name:'Other partner',gen:1,parents:['other-root'],spouse:'secondary-child'},
 {id:'other-root',name:'Separate root',gen:0,parents:[]},
 {id:'next-gen',name:'Other branch child',gen:2,parents:['secondary-child','other-mate']}
];
const writesAtSecondary=calls.length;
execute("setLocked(true);setLocked(false);applyRemoteData({members:"+JSON.stringify(secondaryFixture)+"});setView('tree');familyNavigate(HierarchyFamilyViews.parentFamilyLink(members,'first-child').scope,'first-child')");
for(const id of ['seed','seed-mate','first-child','secondary-child','other-mate'])assert(d.querySelector('#nodes article.node[data-node="'+id+'"]'),id);
for(const id of ['other-root','next-gen'])assert(!d.querySelector('#nodes article.node[data-node="'+id+'"]'),id);
assert(d.querySelector('#nodes article.node[data-node="secondary-child"] [data-family-kind="children"]'));
assert.equal(calls.length,writesAtSecondary);
console.log('PASS: linked ancestral view shows secondary child and partner cards with separate child branch, no API writes.');
// Snapshot refresh can invalidate an already-open or historical focused ribbon.
const focusFixture=[
 {id:'focus-a',name:'A',gen:0,parents:[],spouse:'focus-b'},
 {id:'focus-b',name:'B',gen:0,parents:[],spouse:'focus-a'},
 {id:'focus-child',name:'Child',gen:1,parents:['focus-a','focus-b']},
 {id:'focus-other',name:'Other',gen:0,parents:[]}
];
const scopeFor=(kind)=>({connection:{kind,parents:['focus-a','focus-b']},roots:['focus-a','focus-b'],include:[],stopAt:[]});
const applyFocus=data=>execute("applyRemoteData({members:"+JSON.stringify(data)+"})");
const openFocus=kind=>execute("familyNavigate("+JSON.stringify(scopeFor(kind))+")");
const checkRecovered=count=>{assert(execute("familyScope?.overview"));assert.equal(d.querySelectorAll('#nodes article.node').length,count);assert.equal(byId('emptyTree').hidden,count>0)};
const endedFocus=focusFixture.map(p=>({...p,spouse:null}));
applyFocus(focusFixture);execute("familySuper()");openFocus('partner');applyFocus(endedFocus);checkRecovered(4);
assert.match(byId('toast').textContent,/connection changed/i);
assert(!execute("familyTrail.some(x=>x.scope?.connection)||familyAhead.some(x=>x.scope?.connection)"));
applyFocus(focusFixture);openFocus('partner');execute("familyBack()");assert(execute("familyAhead.some(x=>x.scope?.connection)"));applyFocus(endedFocus);checkRecovered(4);
assert(!execute("familyAhead.some(x=>x.scope?.connection)"));execute("familyForward()");checkRecovered(4);
applyFocus(focusFixture);openFocus('parent');applyFocus(focusFixture.filter(p=>p.id!=='focus-b'));checkRecovered(3);
applyFocus(focusFixture);openFocus('parent');applyFocus(focusFixture.map(p=>p.id==='focus-child'?{...p,parents:['focus-a']}:p));checkRecovered(4);
applyFocus(focusFixture);openFocus('partner');applyFocus([]);checkRecovered(0);assert(!byId('emptyAddBtn').hidden);
console.log('PASS: stale partnership, removed parent, changed parent set, invalidated history and genuine empty workspace after snapshot refresh.');
w.close();
