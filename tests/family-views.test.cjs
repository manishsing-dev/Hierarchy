const test=require('node:test');
const assert=require('node:assert/strict');
const {describe}=require('../dist/family-views.js');
const person=(id,parents=[],spouse=null)=>({id,parents,spouse,name:id,gen:0});
const fixture=[
 person('PG1',[],'PG2'),person('PG2',[],'PG1'),
 person('MG1',[],'MG2'),person('MG2',[],'MG1'),
 person('father',['PG1','PG2'],'mother'),person('mother',['MG1','MG2'],'father'),
 person('aunt',['MG1','MG2']),person('uncle',['PG1','PG2']),
 person('self',['father','mother']),person('cousin',['aunt']),
 person('half',['mother']),person('elsewhere')
];
function scope(root){return {roots:[root],include:[],stopAt:[]}}
test('complete graph remains accessible by default without portals',()=>{
 const p=describe(fixture,null);assert.equal(p.visible.size,fixture.length);assert.equal(p.portals.size,0);
});
test('paternal focus keeps both parents as shared profiles while maternal ancestors stay linked',()=>{
 const before=JSON.stringify(fixture),p=describe(fixture,scope('PG1'));
 assert.deepEqual([...p.visible].sort(),['PG1','PG2','father','mother','self','uncle'].sort());
 assert.equal(p.portals.get('mother').find(x=>x.kind==='parents').count,4);
 assert(p.portals.get('mother').some(x=>x.kind==='children'));
 const maternal=describe(fixture,p.portals.get('mother').find(x=>x.kind==='parents').scope);
 for(const id of ['MG1','MG2','mother','father','aunt','cousin'])assert(maternal.visible.has(id),id);
 assert(!maternal.visible.has('PG1'));assert(!maternal.visible.has('self'));
 assert.equal(JSON.stringify(fixture),before,'never mutate the canonical records');
});
test('other descendant portal includes bridge and descendants without re-expanding other branches',()=>{
 const p=describe(fixture,scope('PG1')),q=describe(fixture,p.portals.get('mother').find(x=>x.kind==='children').scope);
 assert(q.visible.has('half'));assert(q.visible.has('mother'));assert(!q.visible.has('PG1'));assert(!q.visible.has('self'));
});
test('missing roots fall back to full tree and dangling relationships do not throw',()=>{
 const p=describe([...fixture,person('bad',['missing'])],scope('removed'));
 assert.equal(p.valid,false);assert.equal(p.visible.size,fixture.length+1);
});
test('invalid cycle and shared ancestry are finite and de-duplicated',()=>{
 const data=[person('a',['b']),person('b',['a']),person('c',['a','b'])];
 const p=describe(data,scope('a'));assert.equal(p.visible.size,3);assert.equal(p.members.length,3);
});
test('live-added relatives appear without overwriting the active family view',()=>{
 const p=describe([...fixture,person('new',['MG1','MG2'])],scope('PG1'));
 assert(!p.visible.has('new'));const q=p.portals.get('mother').find(x=>x.kind==='parents');
 assert.equal(q.count,5);assert(describe([...fixture,person('new',['MG1','MG2'])],q.scope).visible.has('new'));
});
test('main-family suggestion uses only unique explicit self/father and oldest household',()=>{
 const {suggestedMainRoots}=require('../dist/family-views.js');
 const data=fixture.map(p=>({...p,role:p.id==='self'?'You':p.id==='father'?'Father':''}));
 assert.deepEqual(suggestedMainRoots(data).sort(),['PG1','PG2']);
 const uncertain=data.map(p=>p.id==='father'?{...p,role:''}:p);
 assert.deepEqual(suggestedMainRoots(uncertain),[]);
 const twoSelf=[...data,{...person('another'),role:'You'}];
 assert.deepEqual(suggestedMainRoots(twoSelf),[]);
});
test('explicit parent family link from All relatives uses one shared member and stops their descendants',()=>{
 const {parentFamilyLink,partnerHomeForLink}=require('../dist/family-views.js');
 const before=JSON.stringify(fixture),link=parentFamilyLink(fixture,'mother'),main=partnerHomeForLink(fixture,'mother');
 assert(link);assert.deepEqual(main.sort(),['PG1','PG2']);
 const maternal=describe(fixture,link.scope),paternal=describe(fixture,{roots:main});
 for(const id of ['MG1','MG2','mother','father','aunt','cousin'])assert(maternal.visible.has(id));
 assert(!maternal.visible.has('PG1'));assert(!maternal.visible.has('self'));assert(!maternal.visible.has('half'));
 assert(paternal.visible.has('self'));assert(!paternal.visible.has('MG1'));assert.equal(JSON.stringify(fixture),before);
 assert.equal(parentFamilyLink(fixture,'elsewhere'),null);assert.deepEqual(partnerHomeForLink(fixture,'aunt'),[]);
});
