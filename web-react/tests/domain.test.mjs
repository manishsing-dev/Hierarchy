import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {layoutTree,TREE_METRICS} from '../src/domain/treeLayout.js';
import {describe,rootScope,suggestedMainRoots} from '../src/domain/familyGraph.js';
import {connectors} from '../src/domain/connectors.js';
import {cardVariant} from '../src/domain/colors.js';
import {BLOOD_GROUPS,redCellTypeCompatible,theoreticalDonorTypes,theoreticalRecipientTypes} from '../src/domain/bloodGroups.js';
import {sampleRepository} from '../src/services/sampleFamily.js';
const require=createRequire(import.meta.url),legacy=require('../../dist/family-views.js');
test('pure React layout exactly matches the current legacy renderer for five fictional fixtures and larger card spacing',()=>{
 const input=JSON.parse(execFileSync('node',['../android-native/parity/extract-web-layout.cjs','../dist/app.js'],{encoding:'utf8'}));
 assert.equal(input.length,5);
 for(const fixture of input){
  const actual=layoutTree(fixture.members);
  assert.equal(actual.width,fixture.width);assert.equal(actual.height,fixture.height);
  assert.deepEqual([...actual.positions.values()].map(({id,x,y,w,h})=>({id,x,y,w,h})),fixture.boxes);
 }
 assert.equal(TREE_METRICS.cardWidth,276);assert.equal(TREE_METRICS.cardHeight,416);assert.equal(TREE_METRICS.coupleGap,76);assert.equal(TREE_METRICS.siblingGap,52);assert.equal(TREE_METRICS.rowGap,336);
 const a=layoutTree([{id:'a',gen:0,parents:[]},{id:'b',gen:1,parents:['a']}]);
 assert.equal(a.positions.get('b').y-a.positions.get('a').y-a.positions.get('a').h,336);
});
test('both graph engines produce identical IDs and linked portals for every sample root',()=>{
 const members=sampleRepository.read();
 for(const scope of [null,...members.map(p=>rootScope([p.id]))]){
  const a=describe(members,scope),b=legacy.describe(members,scope);
  assert.deepEqual([...a.visible],[...b.visible]);assert.deepEqual([...a.portals],[...b.portals]);
 }
 assert.deepEqual(suggestedMainRoots(members),legacy.suggestedMainRoots(members));
});
test('both family projections retain the shared person with one ID and no input mutation',()=>{
 const members=sampleRepository.read(),before=JSON.stringify(members);
 const roots=suggestedMainRoots(members),main=describe(members,rootScope(roots));
 const maternal=main.portals.get('mother').find(p=>p.kind==='parents');
 const other=describe(members,maternal.scope);
 assert(main.visible.has('mother')&&other.visible.has('mother'));assert(!main.visible.has('mg-a'));
 assert.equal(JSON.stringify(members),before);
});
test('connector geometry uses only visible endpoint groups and finite coordinates',()=>{
 const p=describe(sampleRepository.read(),rootScope(['pg-b'])),layout=layoutTree(p.members);
 const edges=connectors(p.members,layout.positions);assert(edges.ribbons.length>0);
 for(const path of edges.ribbons){assert(Number.isFinite(path.a.x));assert(Number.isFinite(path.b.y));assert(!path.path.includes('NaN'))}
});
test('explicit gender term variants, deceased precedence, unknown neutral',()=>{
 assert.equal(cardVariant({terms:'m'}),'male');assert.equal(cardVariant({terms:'f'}),'female');
 assert.equal(cardVariant({terms:'n'}),'neutral');assert.equal(cardVariant({name:'John'}),'neutral');
 assert.equal(cardVariant({terms:'f',death:'2020'}),'memorial');
});
const matrix={
 'O-':['O-'],'O+':['O-','O+'],'A-':['O-','A-'],'A+':['O-','O+','A-','A+'],
 'B-':['O-','B-'],'B+':['O-','O+','B-','B+'],
 'AB-':['O-','A-','B-','AB-'],'AB+':[...BLOOD_GROUPS]
};
test('educational red-cell ABO/Rh table matches all 64 pairs; unknown has no result',()=>{
 for(const recipient of BLOOD_GROUPS){
  assert.deepEqual(theoreticalDonorTypes(recipient),matrix[recipient]);
  for(const donor of BLOOD_GROUPS)assert.equal(redCellTypeCompatible(donor,recipient),matrix[recipient].includes(donor));
 }
 assert.deepEqual(theoreticalRecipientTypes('O-'),BLOOD_GROUPS);assert.deepEqual(theoreticalRecipientTypes('AB+'),['AB+']);
 assert.equal(redCellTypeCompatible('Unknown','A+'),null);assert.deepEqual(theoreticalDonorTypes(null),[]);
});

import {parse,validOrUnchanged,impossibleOrder} from '../src/domain/lifeDates.js';
const legacyDates=require('../../dist/life-dates.js');
test('React and legacy life-date rules agree for exact, year-only and unknown entries',()=>{
 for(const v of ['', '1988','2000-02-29','1900-02-29','2023-04-31','c. 1870','2101'])assert.deepEqual(parse(v),legacyDates.parse(v));
 assert(validOrUnchanged('c. 1870','c. 1870'));assert(impossibleOrder('2020-12-31','2020-01-01'));assert(!impossibleOrder('2020-12-31','2020'));
});
test('explicit linked family and possible main view match the legacy contract for every fictional member',async()=>{
 const {parentFamilyLink,partnerHomeForLink}=await import('../src/domain/familyGraph.js');const people=sampleRepository.read();
 for(const person of people){
  assert.deepEqual(parentFamilyLink(people,person.id),legacy.parentFamilyLink(people,person.id));
  assert.deepEqual(partnerHomeForLink(people,person.id),legacy.partnerHomeForLink(people,person.id));
 }
 const link=parentFamilyLink(people,'mother');const view=describe(people,link.scope);
 assert(view.visible.has('mother'));assert(view.visible.has('father'));assert(!view.visible.has('self'));assert(!view.visible.has('pg-a'));
});
test('explicit links isolate default main view and linked member search in both graph engines',async()=>{
 const {scopeForMember,parentFamilyLink}=await import('../src/domain/familyGraph.js');const people=sampleRepository.read();
 for(const scope of [null,rootScope(['pg-a']),rootScope(['mg-a']),parentFamilyLink(people,'mother').scope]){
  const a=describe(people,scope,['mother']),b=legacy.describe(people,scope,['mother']);
  assert.deepEqual([...a.visible].sort(),[...b.visible].sort());
 }
 const main=describe(people,null,['mother']);assert(!main.visible.has('mg-a'));assert(!main.visible.has('aunt'));assert(main.visible.has('self'));
 const branch=describe(people,scopeForMember(people,'aunt',['mother']),['mother']);assert(!branch.visible.has('self'));assert(branch.visible.has('aunt'));
});

test('main household recovery and partner family are equivalent in legacy and React projections',async()=>{
 const {repairMainRoots,partnerFamilyLink,householdForMember}=await import('../src/domain/familyGraph.js');const people=sampleRepository.read();
 const old=['mother','father','sister'],fixed=repairMainRoots(people,['sister','husband'],old);
 assert.deepEqual(fixed,legacy.repairMainRoots(people,['sister','husband'],old));
 const main=describe(people,{roots:fixed,main:true},old);
 assert(main.visible.has('self'));assert(main.visible.has('sister'));assert(!main.visible.has('pg-a'));
 const link=partnerFamilyLink(people,'sister');assert.deepEqual(link,legacy.partnerFamilyLink(people,'sister'));
 const newLinks=['mother','father',link.key];const home=describe(people,{roots:householdForMember(people,'self'),main:true},newLinks);
 assert(home.visible.has('self'));assert(!home.visible.has('child'));assert(describe(people,link.scope,newLinks).visible.has('child'));
});

test('order-independent protected core and explicit paternal lineage match the legacy graph',async()=>{
 const {repairMainRoots,mainLineageForMember,suggestMainHousehold}=await import('../src/domain/familyGraph.js');
 const people=sampleRepository.read(),orders=[['mother','father','sister'],['sister','father','mother'],['father','sister','mother']];
 for(const keys of orders){
  assert.deepEqual(suggestMainHousehold(people,keys),legacy.suggestMainHousehold(people,keys));
  assert.deepEqual(repairMainRoots(people,['sister','husband'],keys),legacy.repairMainRoots(people,['sister','husband'],keys));
  const x=mainLineageForMember(people,'father');
  const main=describe(people,{roots:x.roots,main:true},keys,x.anchors,x.lineage);
  for(const id of ['self','father','pg-a','pg-b'])assert(main.visible.has(id));
  assert(!main.visible.has('mg-a'));
 }
});

test('legacy and React agree when opposing partner links overlap a saved primary household',()=>{
 const p=(id,parents=[],spouse=null,gen=0)=>({id,parents,spouse,gen});
 const members=[p('g',[],'gm'),p('gm',[],'g'),p('mg',[],'mgm'),p('mgm',[],'mg'),p('f',['g','gm'],'m',1),p('m',['mg','mgm'],'f',1),p('a',['g','gm'],'h',1),p('h',[],'a',1),p('s',['f','m'],null,2),p('c',['a','h'],null,2)];
 const scope={roots:['f','m'],main:true},links=['a','partner:f:m','partner:m:f'];
 const a=describe(members,scope,links),b=legacy.describe(members,scope,links);
 assert.deepEqual([...a.visible].sort(),['f','m','s']);assert.deepEqual([...a.visible],[...b.visible]);
});

test('Super Canvas parity and spacious geometry include disconnected profiles without inventing any relationship',()=>{
 const people=[...sampleRepository.read(),{id:'unconnected',name:'Fictional separate person',gen:3,parents:[]}];
 const scope={overview:true,roots:[]},links=['mother'];
 const a=describe(people,scope,links),b=legacy.describe(people,scope,links);
 assert.deepEqual([...a.visible],[...b.visible]);assert.equal(a.visible.size,people.length);
 const normal=layoutTree(people),superLayout=layoutTree(a.members,true);
 assert.equal(superLayout.positions.size,people.length);assert(superLayout.height>normal.height);assert(superLayout.width>normal.width);
 const boxes=[...superLayout.positions.values()];
 for(const x of boxes)for(const y of boxes)if(x.id!==y.id&&x.g===y.g)assert(x.x+x.w<=y.x||y.x+y.w<=x.x);
 assert(superLayout.generations.slice(1).every((g,i)=>g.y-superLayout.generations[i].y>=1088));
 const edges=connectors(people,superLayout.positions);
 assert.equal(edges.partnerships.length,connectors(people,normal.positions).partnerships.length);
 assert.equal(edges.ribbons.length,connectors(people,normal.positions).ribbons.length);
});

test('Super Canvas fits a large synthetic 150-member combined graph without same-row card overlap',()=>{
 const people=[];
 for(let i=0;i<30;i++){
  const a='a'+i,b='b'+i,c='c'+i,d='d'+i,e='e'+i;
  people.push({id:a,gen:0,parents:[],spouse:b},{id:b,gen:0,parents:[],spouse:a},
   {id:c,gen:1,parents:[a,b],spouse:d},{id:d,gen:1,parents:i>0?['a'+(i-1),'b'+(i-1)]:[],spouse:c},
   {id:e,gen:2,parents:[c,d]});
 }
 const graph=describe(people,{overview:true}),layout=layoutTree(graph.members,true);
 assert.equal(layout.positions.size,150);
 for(const gen of [0,1,2]){
  const row=[...layout.positions.values()].filter(p=>p.g===gen).sort((a,b)=>a.x-b.x);
  for(let i=1;i<row.length;i++)assert(row[i-1].x+row[i-1].w<=row[i].x);
 }
 assert.equal(connectors(graph.members,layout.positions).partnerships.length,60);
 const scale=Math.min((320-18)/layout.width,(500-28)/layout.height,1.16);assert(scale>0&&scale<.22);
});

test('focused relationship projection matches legacy, excludes other co-parent lines and survives stale pair',async()=>{
 const {connectionScope,connectionProjection}=await import('../src/domain/connectionFocus.js');
 const people=[{id:'a',parents:[],spouse:'b'},{id:'b',parents:[],spouse:'a'},{id:'x',parents:[]},{id:'joint',parents:['a','b'],spouse:'mate'},{id:'mate',parents:['x'],spouse:'joint'},{id:'other',parents:['a','x']},{id:'grand',parents:['joint','mate']},{id:'step',parents:['mate']}];
 const group={kind:'parent',key:JSON.stringify(['parent',['a','b'],['joint']]),ids:['a','b','joint']};
 const scope=connectionScope(group);
 assert.deepEqual(connectionProjection(people,scope.connection).members.map(p=>p.id).sort(),['a','b','grand','joint','mate']);
 assert.equal(connectionProjection(people,{kind:'partner',parents:['a','x']}).members.length,0);
});

test('secondary household cards match live web without re-rooting their other families',async()=>{
 const {parentFamilyLink}=await import('../src/domain/familyGraph.js');
 const p=(id,parents=[],spouse=null)=>({id,name:id,gen:0,parents,spouse});
 const people=[p('root',[],'root-mate'),p('root-mate',[],'root'),p('son',['root']),p('daughter',['root-mate'],'outside'),p('outside',['outside-root'],'daughter'),p('outside-root'),p('grandchild',['daughter','outside']),p('unrelated')];
 for(const scope of [rootScope(['root']),parentFamilyLink(people,'son').scope]){
  const a=describe(people,scope,['son'],['son']),b=legacy.describe(people,scope,['son'],['son']);
  assert.deepEqual([...a.visible],[...b.visible]);assert.deepEqual([...a.portals],[...b.portals]);
  assert(a.visible.has('daughter'));assert(a.visible.has('outside'));assert(!a.visible.has('outside-root'));assert(!a.visible.has('grandchild'));
  assert(a.portals.get('daughter')?.some(p=>p.kind==='children'));
 }
});

test('React and legacy both reject stale focused partner or parent ribbons',async()=>{
 const p=(id,parents=[],spouse=null)=>({id,gen:parents.length?1:0,parents,spouse});
 const people=[p('a',[],'b'),p('b',[],'a'),p('c',['a','b']),p('other')];
 const ended=people.map(p=>({...p,spouse:null})),removed=people.filter(p=>p.id!=='b'),relinked=people.map(p=>p.id==='c'?{...p,parents:['a']}:p);
 for(const data of [people,ended,removed,relinked,[]])for(const kind of ['partner','parent']){
  const scope={connection:{kind,parents:['a','b']}};
  const a=describe(data,scope),b=legacy.describe(data,scope);assert.equal(a.valid,b.valid);assert.deepEqual(a.members,b.members);
  if(data===removed||!data.length||data===ended&&kind==='partner'||data===relinked&&kind==='parent')assert(!a.valid);
 }
});
