const assert=require('node:assert/strict');
const test=require('node:test');
const H=require('../dist/hierarchy-relationships.js');
const p=(id,parents=[],other={})=>({id,name:id,parents,...other});
const family=[p('self',['mother','father']),p('mother',['grandmother']),p('father'),p('grandmother'),p('candidate',['other']),p('other'),p('existing',['mother','father']),p('partner',[],{spouse:'self'})];
test('known parent shortcuts never synthesize missing records',()=>{
 assert.deepEqual(H.knownParents(family,p('self',['father','missing','father'])).map(p=>p.id),['father']);
 assert.deepEqual(H.knownParents(family,p('empty')),[]);
 // Grandparents are reached via the chosen existing parent; the other branch cannot be invented.
 assert.deepEqual(H.knownParents(family,family.find(x=>x.id==='mother')).map(p=>p.id),['grandmother']);
 assert.deepEqual(H.knownParents(family,family.find(x=>x.id==='father')),[]);
});
test('full sibling may share both known parent records',()=>{
 assert.deepEqual(H.siblingPlan(family,'self',['mother','father']),{ok:true,parents:['mother','father'],addedParents:['mother','father'],alreadyLinked:false});
});
test('half sibling may share one known parent and keeps prior parent',()=>{
 assert.deepEqual(H.siblingPlan(family,'self',['father'],'candidate'),{ok:true,parents:['other','father'],addedParents:['father'],alreadyLinked:false});
 assert.equal(H.siblingPlan(family,'self',['mother','father'],'candidate').ok,false);
});
test('already linked sibling is safely identified',()=>{
 assert.equal(H.siblingPlan(family,'self',['mother'],'existing').alreadyLinked,true);
});
test('reject unrelated, nonexistent, self, ancestor, descendant, partner and no parent',()=>{
 for(const target of ['self','mother','father','grandmother','partner','missing'])
  assert.equal(H.siblingPlan(family,'self',['mother'],target).ok,false,target);
 const expanded=[...family,p('child',['self'])];
 assert.equal(H.siblingPlan(expanded,'self',['mother'],'child').ok,false);
 assert.equal(H.siblingPlan(family,'self',[]).ok,false);
 assert.equal(H.siblingPlan(family,'self',['other']).ok,false);
});
test('duplicates are review hints; preserve meaningful Unicode marks, exclude the edited person',()=>{
 const data=[p('one',[],{name:'  Riya   Singh '}),p('two',[],{name:'RIYA SINGH'}),p('three',[],{name:'Riya Singhania'}),p('four',[],{name:'रवि'}),p('five',[],{name:'रवी'}),p('six',[],{name:'Éva'})];
 assert.deepEqual(H.duplicates(data,'riya singh','two').map(p=>p.id),['one']);
 assert.deepEqual(H.duplicates(data,'रवि').map(p=>p.id),['four']);
 assert.deepEqual(H.duplicates(data,'E\u0301VA').map(p=>p.id),['six']);
 assert.deepEqual(H.duplicates(data,'  '),[]);
});

test('duplicate-review UI requires an explicit distinct-person checkbox and selection is not a write',()=>{
 // Execute the exact browser function using a minimal synthetic input/control fixture.
 // This is a wiring test, not pixel or browser accessibility QA.
 const fs=require('node:fs'),vm=require('node:vm');
 const src=fs.readFileSync(require.resolve('../dist/app.js'),'utf8');
 const start=src.indexOf('function mountDuplicateReview('),end=src.indexOf('function chooseGrandparent(',start);
 assert.ok(start>=0&&end>start);
 let members=[p('one',[],{name:'Sam',gen:0,role:'Member'})],used=null;
 const ctx=vm.createContext({HierarchyRelationships:H,members,get:id=>members.find(p=>p.id===id),esc:s=>String(s||''),avatar:()=>'',toast:()=>{},closeModal:()=>{},select:()=>{throw Error('unexpected navigation')}});
 vm.runInContext(src.slice(start,end),ctx);
 const input={value:'Sam',addEventListener(_,cb){this.inputHandler=cb}};
 let checks,buttons;
 const host={hidden:false,set innerHTML(markup){
  this.markup=markup;
  checks={checked:false};
  buttons=[...markup.matchAll(/data-duplicate-id="([^"]+)"/g)].map(m=>({dataset:{duplicateId:m[1]}}));
 },querySelectorAll(){return buttons||[]},querySelector(){return checks}};
 const review=ctx.mountDuplicateReview(input,host,{canLink:()=>true,onLink:q=>{used=q.id}});
 assert.equal(host.hidden,false);
 assert.equal(review.approved(),false);
 buttons[0].onclick();assert.equal(used,'one');assert.equal(review.approved(),false);
 checks.onchange({target:{checked:true}});
 assert.equal(review.approved(),true);
 members.push(p('two',[],{name:'SAM',gen:1,role:'Member'}));
 assert.equal(review.approved(),false,'a changed candidate set needs fresh review');
 checks.onchange({target:{checked:true}});
 input.value='Different';input.inputHandler();assert.equal(review.approved(),true);assert.equal(host.hidden,true);
 input.value='Sam';input.inputHandler();assert.equal(review.approved(),false,'a new name entry needs fresh review');
});
