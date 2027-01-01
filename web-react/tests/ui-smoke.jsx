import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import React,{act} from 'react';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://example.invalid/',pretendToBeVisual:true});
const w=dom.window;
for(const key of ['window','document','navigator','localStorage','HTMLElement','Event','MouseEvent','KeyboardEvent']){
 Object.defineProperty(globalThis,key,{configurable:true,value:key==='window'?w:w[key]});
}
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
let mobile=false;const listeners=new Set();
globalThis.matchMedia=query=>({get matches(){return query.includes('max-width')&&mobile},addEventListener(_,fn){listeners.add(fn)},removeEventListener(_,fn){listeners.delete(fn)}});
globalThis.ResizeObserver=class{observe(){}disconnect(){}};
const {createRoot}=await import('react-dom/client');
const {default:App}=await import('../src/App.jsx');
const root=createRoot(document.getElementById('root'));
await act(async()=>root.render(<App/>));
const q=selector=>document.querySelector(selector);
const qa=selector=>[...document.querySelectorAll(selector)];
async function click(element){assert(element);await act(async()=>element.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true})))}
const portal=()=>q('.studio-shell [data-person="mother"] .portal-badge');
async function openNav(){if(!q('.family-sidebar'))await click(qa('.top-actions button').find(b=>b.textContent.includes('Families')))}
async function closeNav(){if(q('.family-sidebar'))await click(q('[aria-label="Close families"]'))}
assert(!q('.family-sidebar'));await openNav();assert(q('.family-nav-drawer'));assert(q('.studio-shell').hasAttribute('inert'));await closeNav();
assert(q('.studio-shell [data-person="mother"]'));
assert(!q('.studio-shell [data-person="mg-a"]'));
assert.equal(q('.studio-shell [data-person="father"]').dataset.variant,'male');
assert.equal(q('.studio-shell [data-person="mother"]').dataset.variant,'female');
const portrait=q('.studio-shell [data-person="mother"]');
assert.equal(portrait.style.width,'276px');assert.equal(portrait.style.height,'416px');
assert.equal(portrait.querySelector('.member-card__media').textContent.trim(),'');
assert(portrait.querySelector('.member-card__media svg'));assert(!portrait.querySelector('.member-card__media button,.member-card__media .portal-badge'));
assert(portrait.querySelector('.member-card__info .portal-badge svg'));assert(portrait.querySelector('.member-card__info .member-card__open svg'));

await click(portal());
assert(q('.family-drawer [data-person="mg-a"]'),'drawer contains the maternal branch');
assert(q('.studio-shell [data-person="mother"]'),'main canvas remains mounted');
assert(q('.studio-shell').hasAttribute('inert'));
const svgIds=qa('svg [id]').map(el=>el.id);assert.equal(new Set(svgIds).size,svgIds.length,'SVG gradient IDs are unique in both canvases');
await click(q('[aria-label="Close linked family drawer"]'));assert(!q('.family-drawer'));
assert(!q('.studio-shell').hasAttribute('inert'));assert(portal());

const albumSelect=q('#card-style');await act(async()=>{albumSelect.value='album';albumSelect.dispatchEvent(new w.Event('change',{bubbles:true}))});
assert.equal(document.documentElement.dataset.cardStyle,'album');assert.equal(w.localStorage.getItem('hierarchy-react-card-style'),'album');
assert.equal(q('.studio-shell [data-person="mother"]').style.height,'416px');
await click(q('[aria-label="Linked families of Jordan Taylor"]'));assert(portal());assert.equal(document.activeElement,portal());
await click(portal());assert(q('.family-drawer [data-person="mg-a"]'));await click(q('[aria-label="Close linked family drawer"]'));
await act(async()=>{albumSelect.value='gallery';albumSelect.dispatchEvent(new w.Event('change',{bubbles:true}))});assert(portal());

await openNav();const full=qa('.segmented button').find(b=>b.textContent==='Full canvas');await click(full);await closeNav();await click(portal());
assert(!q('.family-drawer'));assert(q('.studio-shell [data-person="mg-a"]'));
await openNav();await click(qa('.family-sidebar button').find(b=>b.textContent.includes('Main family')));
assert(portal());
await click(q('[aria-label="View profile Alex Morgan"]'));
assert(q('[aria-label="Profile for Alex Morgan"]'));
await click(qa('.profile-extras button').find(b=>b.textContent==='Preview fields'));
assert(q('[name="bloodGroup"]'));assert(q('[name="email"]'));assert(q('[name="mobile"]'));assert(q('[name="shareBloodGroup"]').disabled);
assert.match(q('.profile-extras').textContent,/Nothing is saved or transmitted/);
await click(q('[aria-label="Close profile"]'));
await click(q('[aria-label="View profile Jordan Taylor"]'));
assert(qa('.linked-family-preview').some(el=>/No records are duplicated or changed/.test(el.textContent)));
await click(qa('.linked-family-preview button').find(b=>b.textContent==='Save and open linked family'));
assert(q('.studio-shell [data-person="mg-a"]'));assert(!q('.studio-shell [data-person="pg-a"]'));assert(!q('.studio-shell [data-person="self"]'));
await openNav();assert(q('.saved-family-row'));await click(qa('.family-sidebar button').find(b=>b.textContent.includes('Main family')));
assert(!q('.studio-shell [data-person="mg-a"]'));assert(q('.studio-shell [data-person="mother"]'));
await openNav();await click(qa('.family-sidebar button').find(b=>b.textContent.includes('Main canvas')));assert(!q('.studio-shell [data-person="mg-a"]'));assert(!q('.studio-shell [data-person="aunt"]'));
await openNav();await click(q('[aria-label="Locate Maya Taylor"]'));assert(q('.studio-shell [data-person="mg-a"]'));assert(!q('.studio-shell [data-person="self"]'));
await openNav();await click(qa('.family-sidebar button').find(b=>b.textContent.includes('Main family')));
await openNav();await click(q('[aria-label="Remove family shortcut"]'));assert(!q('.saved-family-row'));await closeNav();
// Partner household is a distinct link type; other siblings stay on main.
await click(q('[aria-label="View profile Jamie Morgan"]'));
await click(qa('.linked-family-preview button').find(b=>b.textContent==='Link partner family'));
assert(q('.studio-shell [data-person="child"]'));assert(!q('.studio-shell [data-person="self"]'));
await openNav();await click(qa('.family-sidebar button').find(b=>b.textContent.includes('Main family')));
assert(q('.studio-shell [data-person="self"]'));assert(q('.studio-shell [data-person="sister"]'));assert(!q('.studio-shell [data-person="child"]'));
await click(qa('.tree-controls button').find(b=>b.textContent==='Super Canvas'));
assert(q('.studio-shell [data-person="child"]'));assert(q('.studio-shell [data-person="mg-a"]'));assert(q('.studio-shell [data-person="self"]'));
assert(!q('.studio-shell .portal-badge'));assert.match(q('.tree-panel__head h2').textContent,/Super Canvas/);
assert(q('.super-explorer'));const overviewSearch=q('#super-explorer-search');await act(async()=>{overviewSearch.value='';overviewSearch.dispatchEvent(new w.Event('input',{bubbles:true}))});assert(qa('.super-explorer-members button').length>3);
await click(q('[aria-label="Hide tree navigator"]'));assert(!q('.super-explorer'));await click(qa('.tree-controls button').find(b=>b.textContent==='Explore'));assert(q('.super-explorer'));
const hit=q('line[data-ribbon-hit]');assert(hit);await click(hit);assert.equal(qa('.studio-shell .super-connected').length,2);assert(q('.super-highlight-status'));await click(qa('.super-highlight-status button').find(b=>b.textContent==='Clear'));assert(!q('.super-connected'));

const overviewCount=qa('.studio-shell .member-card').length;
const branchHit=q('path[data-ribbon-hit]');assert(branchHit);await act(async()=>branchHit.dispatchEvent(new w.MouseEvent('dblclick',{bubbles:true,cancelable:true})));
assert.match(q('.tree-panel__head h2').textContent,/Focused branch/);assert(qa('.studio-shell .member-card').length<overviewCount);
await click(qa('.tree-controls button').find(b=>b.textContent.includes('Super Canvas')));assert.equal(qa('.studio-shell .member-card').length,overviewCount);
await click(q('line[data-ribbon-hit]'));await click(qa('.super-highlight-status button').find(b=>b.textContent==='Open branch'));assert.match(q('.tree-panel__head h2').textContent,/Focused branch/);
await click(qa('.tree-controls button').find(b=>b.textContent.includes('Super Canvas')));assert.equal(qa('.studio-shell .member-card').length,overviewCount);


await openNav();assert(qa('.family-sidebar button').find(b=>b.textContent.includes('Set as main family')).disabled);await closeNav();
await click(qa('.tree-controls button').find(b=>b.textContent==='Exit overview'));assert(!q('.studio-shell [data-person="child"]'));

await openNav();await click(q('[aria-label="Remove family shortcut"]'));await closeNav();
const guide=qa('.top-actions button').find(b=>b.textContent==='Blood groups');await click(guide);
assert.match(q('.medical-note').textContent,/crossmatch/i);
assert.match(q('.profile-panel').textContent,/No comparison/);
const group=q('#blood-type');await act(async()=>{group.value='A+';group.dispatchEvent(new w.Event('change',{bubbles:true}))});
assert.match(q('.profile-panel').textContent,/O-/);
await click(q('[aria-label="Close blood group guide"]'));
const theme=q('#theme');await act(async()=>{theme.value='dark';theme.dispatchEvent(new w.Event('change',{bubbles:true}))});assert.equal(document.documentElement.dataset.theme,'dark');
const cardStyle=q('#card-style');const width=q('.studio-shell .member-card').style.width;
await act(async()=>{cardStyle.value='ticket';cardStyle.dispatchEvent(new w.Event('change',{bubbles:true}))});
assert.equal(document.documentElement.dataset.cardStyle,'ticket');assert.equal(w.localStorage.getItem('hierarchy-react-card-style'),'ticket');assert.equal(q('.studio-shell .member-card').style.width,width);
await act(async()=>{theme.value='light';theme.dispatchEvent(new w.Event('change',{bubbles:true}))});assert.equal(document.documentElement.dataset.cardStyle,'ticket');

await act(async()=>{mobile=true;for(const listener of listeners)listener()});
assert(!q('.family-sidebar'));await click(portal());
assert(!q('.family-drawer'),'mobile always opens the full canvas');assert(q('.studio-shell [data-person="mg-a"]'));
// A separate injected test repository, with no network and entirely fictional names.
let notify,mode='denied',deferred,failedSignOut=false;
const verified={status:'ready',message:'Verified',user:{id:'test-user'},role:'owner',members:[{id:'private-test',name:'Fictional private record',role:'Member',gen:0,parents:[]}]};
const empty=status=>({status,message:'Access not verified',members:[],user:null});
const repository={
 async load(){if(deferred)return deferred;return mode==='ready'?verified:empty(mode)},
 subscribe(cb){notify=cb;return ()=>{}},cancel(){},
 async signIn(){mode='ready';return true},
 async signOut(){mode='signed-out';return !failedSignOut}
};
await act(async()=>root.render(<App key="qa" repository={repository}/>));
assert(!q('[data-person]'));assert.match(q('.auth-card').textContent,/Access not verified/);
mode='ready';await click(qa('.auth-card button').find(b=>b.textContent==='Retry access check'));
assert(q('[data-person="private-test"]'));assert.match(q('.topbar').textContent,/Private QA/);
await click(q('[aria-label="View profile Fictional private record"]'));assert(!q('.profile-extras'));await click(q('[aria-label="Close profile"]'));
let finish;
deferred=new Promise(resolve=>finish=resolve);
await act(async()=>{notify({event:'TOKEN_REFRESHED',identity:'test-user'});await new Promise(r=>setTimeout(r,5))});
assert(!q('[data-person]'),'old snapshot hidden while re-verifying');
await act(async()=>notify({event:'SIGNED_OUT',identity:null}));
await act(async()=>finish(verified));assert(!q('[data-person]'),'stale response cannot restore signed-out records');
assert(q('input[name="email"]'));
deferred=null;mode='ready';
await act(async()=>{notify({event:'SIGNED_IN',identity:'test-user'});await new Promise(r=>setTimeout(r,5))});
assert(q('[data-person="private-test"]'));
failedSignOut=true;await click(qa('.top-actions button').find(b=>b.textContent==='Sign out'));
assert(!q('[data-person]'));assert(!q('input[name="email"]'));assert.match(q('.auth-card').textContent,/Could not confirm sign-out/);
await act(async()=>{notify({event:'TOKEN_REFRESHED',identity:'test-user'});await new Promise(r=>setTimeout(r,5))});assert(!q('[data-person]'));
failedSignOut=false;await click(qa('.auth-card button').find(b=>b.textContent==='Sign out / clear session'));assert(q('input[name="email"]'));
// Exercise live prop refresh on the real workspace, not just the projection helper.
const {FamilyWorkspace}=await import('../src/App.jsx');
const focusData=[{id:'fa',name:'A',gen:0,parents:[],spouse:'fb'},{id:'fb',name:'B',gen:0,parents:[],spouse:'fa'},{id:'fc',name:'Child',gen:1,parents:['fa','fb']},{id:'fo',name:'Other',gen:0,parents:[]}];
async function focusRefresh(members){await act(async()=>root.render(<FamilyWorkspace key="stale-ribbon" members={members}/>))}
await focusRefresh(focusData);
await click(qa('.tree-controls button').find(b=>b.textContent==='Super Canvas'));
await click(q('line[data-ribbon-hit]'));await click(qa('.super-highlight-status button').find(b=>b.textContent==='Open branch'));assert.match(q('.tree-panel__head h2').textContent,/Focused branch/);
const endedData=focusData.map(p=>({...p,spouse:null}));await focusRefresh(endedData);assert.match(q('.tree-panel__head h2').textContent,/Super Canvas/);assert.equal(qa('.studio-shell .member-card').length,4);assert(!q('.tree-empty'));
await focusRefresh(focusData);await click(q('line[data-ribbon-hit]'));await click(qa('.super-highlight-status button').find(b=>b.textContent==='Open branch'));
await click(qa('.tree-controls button').find(b=>b.textContent.includes('Super Canvas')));await focusRefresh(endedData);
await openNav();assert(qa('.family-sidebar button').find(b=>b.textContent.includes('Next tree')).disabled);await closeNav();
await focusRefresh(focusData);const newHit=q('path[data-ribbon-hit]');await act(async()=>newHit.dispatchEvent(new w.MouseEvent('dblclick',{bubbles:true,cancelable:true})));assert.match(q('.tree-panel__head h2').textContent,/Focused branch/);
await focusRefresh(focusData.filter(p=>p.id!=='fb'));assert.match(q('.tree-panel__head h2').textContent,/Super Canvas/);assert.equal(qa('.studio-shell .member-card').length,3);
await focusRefresh(focusData);await click(q('line[data-ribbon-hit]'));await click(qa('.super-highlight-status button').find(b=>b.textContent==='Open branch'));await focusRefresh([]);assert(q('.tree-empty'));assert.equal(qa('.member-card').length,0);
console.log('PASS: React workspace recovers stale focused ribbons and discards invalid Forward history after refresh.');
await act(async()=>root.unmount());dom.window.close();
console.log('PASS: actual React components, linked drawer, main view, full/mobile navigation, profile, educational guide, theme change, verified-access UI and stale/sign-out privacy.');
