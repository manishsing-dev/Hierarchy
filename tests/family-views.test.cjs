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
test('saved parental family is a real canvas boundary even from the default full view',()=>{
 const {parentFamilyLink,scopeForMember}=require('../dist/family-views.js');
 const extra=[...fixture,person('maternal-new',['MG1'])];
 const main=describe(extra,null,['mother']);
 for(const id of ['PG1','PG2','father','mother','self'])assert(main.visible.has(id),id);
 for(const id of ['MG1','MG2','aunt','cousin','maternal-new'])assert(!main.visible.has(id),id);
 assert(main.portals.get('mother').some(p=>p.kind==='parents'));
 const maternal=describe(extra,parentFamilyLink(extra,'mother').scope,['mother']);
 assert(maternal.visible.has('maternal-new'));assert(!maternal.visible.has('self'));assert(!maternal.visible.has('PG1'));
 const searched=describe(extra,scopeForMember(extra,'maternal-new',['mother']),['mother']);
 assert.equal(searched.visible.size,maternal.visible.size);
 const root=describe(extra,scope('MG1'),['mother']);
 assert(root.visible.has('mother'));assert(!root.visible.has('self'));
 assert.equal(describe(extra,null,[]).visible.size,extra.length);
});
test('unrelated standalone people, missing links and multiple families never imply kinship',()=>{
 const {parentFamilyLink,scopeForMember}=require('../dist/family-views.js');
 const data=[...fixture,person('independent-parent'),person('independent-child',['independent-parent']),person('new-inlaw-root'),person('new-inlaw',['new-inlaw-root'],'uncle')].map(p=>p.id==='uncle'?{...p,spouse:'new-inlaw'}:p);
 const original=JSON.stringify(data),links=['mother','new-inlaw','missing'];
 const main=describe(data,scope('PG1'),links);
 for(const id of ['self','mother','father','uncle','new-inlaw'])assert(main.visible.has(id),id);
 for(const id of ['MG1','aunt','new-inlaw-root','elsewhere','independent-parent','independent-child'])assert(!main.visible.has(id),id);
 const other=describe(data,scopeForMember(data,'independent-parent',links),links);
 assert.deepEqual([...other.visible].sort(),['independent-child','independent-parent']);
 assert(!parentFamilyLink(data,'elsewhere'));assert.equal(scopeForMember(data,'not-a-person',links),null);
 const maternal=describe(data,scopeForMember(data,'cousin',links),links);
 assert(maternal.visible.has('cousin'));assert(!maternal.visible.has('new-inlaw-root'));
 const inlaw=describe(data,scopeForMember(data,'new-inlaw-root',links),links);
 assert(inlaw.visible.has('new-inlaw-root'));assert(!inlaw.visible.has('MG1'));
 assert.equal(JSON.stringify(data),original);
});
test('nested parent-family links open independently without reinserting enclosing family',()=>{
 const {parentFamilyLink,scopeForMember}=require('../dist/family-views.js');
 const data=[...fixture,person('nested-root'),person('nested-partner',['nested-root'],'aunt')].map(p=>p.id==='aunt'?{...p,spouse:'nested-partner'}:p);
 const links=['mother','nested-partner'],main=describe(data,scope('PG1'),links);
 assert(!main.visible.has('nested-root'));assert(!main.visible.has('nested-partner'));
 const maternal=describe(data,parentFamilyLink(data,'mother').scope,links);
 assert(maternal.visible.has('nested-partner'));assert(!maternal.visible.has('nested-root'));
 const nested=describe(data,scopeForMember(data,'nested-root',links),links);
 assert(nested.visible.has('nested-root'));assert(nested.visible.has('nested-partner'));assert(nested.visible.has('aunt'));assert(!nested.visible.has('MG1'));assert(!nested.visible.has('self'));
});
test('fifty generated separate-family fixtures preserve identity and do not absorb disconnected people',()=>{
 const {parentFamilyLink,scopeForMember}=require('../dist/family-views.js');
 for(let n=0;n<50;n++){
  const people=[person('main-root'),person('main-child',['main-root'],'shared'),person('other-root'),person('shared',['other-root'],'main-child'),person('joint-child',['main-child','shared']),person('unconnected')];
  for(let j=0;j<n;j++)people.push(person('other-'+j,[j?'other-'+(j-1):'other-root']));
  const main=describe(people,{roots:['main-root']},['shared']);
  assert.deepEqual([...main.visible].sort(),['joint-child','main-child','main-root','shared']);
  const branch=describe(people,parentFamilyLink(people,'shared').scope,['shared']);
  assert.equal(branch.visible.size,n+3);assert(!branch.visible.has('joint-child'));assert(!branch.visible.has('unconnected'));
  assert.deepEqual([...describe(people,scopeForMember(people,'unconnected',['shared']),['shared']).visible],['unconnected']);
  assert.equal(new Set(people.map(p=>p.id)).size,people.length);
 }
});
test('saving both parental links repairs a main home rooted in a now-separated ancestor household',()=>{
 const {repairMainRoots}=require('../dist/family-views.js');
 const people=[...fixture,person('brother1',['father','mother']),person('brother2',['father','mother'])];
 const links=['mother','father'],roots=repairMainRoots(people,['PG1','PG2'],links);
 assert.deepEqual(roots.sort(),['father','mother']);
 const main=describe(people,{roots:['PG1','PG2'],main:true},links);
 for(const id of ['father','mother','self','brother1','brother2'])assert(main.visible.has(id),id);
 for(const id of ['PG1','PG2','MG1','MG2'])assert(!main.visible.has(id),id);
 const ancestry=describe(people,scope('PG1'),links);assert(!ancestry.visible.has('self'),'explicit ancestor view remains separate');
});
test('marital household link keeps a sister and partner shared, moves only confirmed joint descendants and partner ancestry',()=>{
 const {partnerFamilyLink,scopeForMember,familyLink}=require('../dist/family-views.js');
 const data=[...fixture,person('sister',['father','mother'],'husband'),person('husband',['husband-parent'],'sister'),person('husband-parent'),person('joint',['sister','husband']),person('other-child',['sister']),person('next',['joint'])];
 const link=partnerFamilyLink(data,'sister'),links=['mother',link.key];
 assert(link.key.startsWith('partner:'));assert.equal(familyLink(data,link.key).partner,'husband');
 const main=describe(data,{roots:['PG1'],main:true},links),branch=describe(data,link.scope,links);
 for(const id of ['self','sister','husband','other-child'])assert(main.visible.has(id),id);
 for(const id of ['husband-parent','joint','next'])assert(!main.visible.has(id),id);
 for(const id of ['sister','husband','husband-parent','joint','next'])assert(branch.visible.has(id),id);
 for(const id of ['self','father','mother','other-child'])assert(!branch.visible.has(id),id);
 assert(main.portals.get('sister').some(p=>p.kind==='partner'));
 assert.equal(scopeForMember(data,'joint',links).linkKey,link.key);
 assert.equal(familyLink(data,link.key.replace('husband','unrelated')),null);
 assert.equal(data.find(p=>p.id==='other-child').parents.length,1);
});
test('third parental shortcut of a married daughter cannot swallow her own parents and siblings',()=>{
 const {repairMainRoots,partnerFamilyLink,isBoundaryLink,householdForMember}=require('../dist/family-views.js');
 const data=[...fixture,person('sister',['father','mother'],'husband'),person('husband',['husband-parent'],'sister'),person('husband-parent'),person('joint',['sister','husband']),person('other-brother',['father','mother'])].map(p=>({...p,gen:['PG1','PG2','MG1','MG2','husband-parent'].includes(p.id)?0:['father','mother','aunt','uncle'].includes(p.id)?1:2}));
 const links=['mother','father','sister'];
 assert(!isBoundaryLink(data,'sister',links),'a parent shortcut for own daughter must not exclude main household');
 const repaired=repairMainRoots(data,['sister','husband'],links);
 assert.deepEqual(repaired.sort(),['father','mother']);
 const main=describe(data,{roots:['sister','husband'],main:true},links);
 for(const id of ['father','mother','self','other-brother','sister','husband'])assert(main.visible.has(id),id);
 assert(!main.visible.has('MG1'));assert(!main.visible.has('PG1'));
 const partner=partnerFamilyLink(data,'sister');const converted=['mother','father',partner.key];
 const fixed=describe(data,{roots:householdForMember(data,'self'),main:true},converted,['father','mother']);
 assert(fixed.visible.has('self'));assert(fixed.visible.has('other-brother'));assert(fixed.visible.has('sister'));assert(!fixed.visible.has('joint'));
});
test('all six legacy shortcut insertion orders recover the same main household, with explicit anchors preserved',()=>{
 const {repairMainRoots,suggestMainHousehold}=require('../dist/family-views.js');
 const data=[...fixture,person('daughter',['father','mother'],'mate'),person('mate',[],'daughter')].map(p=>({...p,gen:['PG1','PG2','MG1','MG2'].includes(p.id)?0:['father','mother','aunt','uncle'].includes(p.id)?1:2}));
 const permutations=[['mother','father','daughter'],['mother','daughter','father'],['father','mother','daughter'],['father','daughter','mother'],['daughter','mother','father'],['daughter','father','mother']];
 for(const links of permutations){
  assert.deepEqual(repairMainRoots(data,['daughter','mate'],links).sort(),['father','mother']);
  const main=describe(data,{roots:['daughter','mate'],main:true},links);
  assert(main.visible.has('self'));assert(main.visible.has('father'));assert(main.visible.has('daughter'));
  assert.deepEqual(suggestMainHousehold(data,links).anchors.sort(),['father','mother']);
  assert.deepEqual(repairMainRoots(data,['daughter','mate'],links,['daughter','mate']).sort(),['daughter','mate']);
 }
});
test('explicit primary lineage preserves both grandfather and grandchildren even with old shortcut for their father',()=>{
 const {mainLineageForMember,repairMainRoots,isBoundaryLink}=require('../dist/family-views.js');
 const data=fixture.map(p=>({...p,gen:['PG1','PG2','MG1','MG2'].includes(p.id)?0:['father','mother','aunt','uncle'].includes(p.id)?1:2}));
 const links=['mother','father'],line=mainLineageForMember(data,'father');
 assert.deepEqual(line.roots.sort(),['PG1','PG2']);
 const roots=repairMainRoots(data,line.roots,links,line.anchors,line.lineage);
 const main=describe(data,{roots,main:true},links,line.anchors,line.lineage);
 for(const id of ['PG1','PG2','father','mother','self','uncle'])assert(main.visible.has(id),id);
 assert(!main.visible.has('MG1'));assert(!main.visible.has('aunt'));
 assert(!isBoundaryLink(data,'father',links,line.anchors,line.lineage));assert(isBoundaryLink(data,'mother',links,line.anchors,line.lineage));
});
test('ambiguous unrelated earliest households are not chosen by insertion order',()=>{
 const {suggestMainHousehold,isBoundaryLink}=require('../dist/family-views.js');
 const data=[person('root1'),person('first',['root1']),person('root2'),person('second',['root2'])];
 for(const links of [['first','second'],['second','first']]){
  assert(suggestMainHousehold(data,links).ambiguous);assert.deepEqual(suggestMainHousehold(data,links).anchors,[]);
  assert(!isBoundaryLink(data,'first',links));assert(!isBoundaryLink(data,'second',links));
  assert(isBoundaryLink(data,'second',links,['first']));
 }
});
test('patrilineal partner recommendation uses recorded terms and descent only, never guesses or links automatically',()=>{
 const {recommendPartnerLink,primaryLineageDescendant}=require('../dist/family-views.js');
 const data=[...fixture,person('sister',['father','mother'],'husband'),person('husband',[],'sister')].map(p=>({...p,terms:['father','husband'].includes(p.id)?'m':['mother','sister'].includes(p.id)?'f':''}));
 const home={roots:['PG1','PG2'],main:true},link=recommendPartnerLink(data,'sister',home,[]);
 assert.equal(link.partner,'husband');assert(primaryLineageDescendant(data,'sister',home));
 assert.equal(recommendPartnerLink(data,'mother',home,[]),null,'mother is spouse boundary, not primary descendant');
 assert.equal(recommendPartnerLink(data,'father',home,[]),null);assert.equal(recommendPartnerLink(data,'sister',home,[link.key]),null);
 const unknown=data.map(p=>p.id==='husband'?{...p,terms:''}:p);assert.equal(recommendPartnerLink(unknown,'sister',home,[]),null);
 assert(describe(data,home,[]).visible.has('sister'),'recommendation does not itself hide records');
});

test('reversed spouse shortcuts and an aunt parent shortcut cannot empty or replace a saved household',()=>{
 const {mainLineageForMember,recommendPartnerLink}=require('../dist/family-views.js');
 const people=[...fixture.map(p=>({...p,gen:p.parents.length?1:0})),
  {...person('paternal-aunt',['PG1','PG2'],'aunt-husband'),gen:1,terms:'f'},
  {...person('aunt-husband',[],'paternal-aunt'),gen:1,terms:'m'},
  {...person('aunt-child',['paternal-aunt','aunt-husband']),gen:2}];
 const old=['paternal-aunt','partner:father:mother','partner:mother:father'];
 const main=describe(people,{roots:['father','mother'],main:true},old);
 for(const id of ['father','mother','self'])assert(main.visible.has(id),id);
 assert(!main.visible.has('aunt-child'));
 const choice=mainLineageForMember(people,'father'),scope={roots:choice.roots,main:true};
 const link=recommendPartnerLink(people,'paternal-aunt',scope,old);assert(link);
 const keys=[...old,link.key],home=describe(people,scope,keys,choice.anchors,choice.lineage);
 for(const id of ['PG1','PG2','father','mother','self','paternal-aunt','aunt-husband'])assert(home.visible.has(id),id);
 assert(!home.visible.has('aunt-child'));
 const other=describe(people,link.scope,keys,choice.anchors,choice.lineage);
 for(const id of ['paternal-aunt','aunt-husband','aunt-child'])assert(other.visible.has(id),id);
 assert(!other.visible.has('self'));
});

test('explicit Super Canvas includes every canonical member exactly once, regardless of saved shortcut conflicts',()=>{
 const original=JSON.stringify(fixture),links=['mother','father','partner:father:mother','partner:mother:father'];
 const combined=describe(fixture,{overview:true,roots:[]},links,['father','mother'],'father');
 assert(combined.valid);assert(combined.overview);
 assert.deepEqual(combined.members,fixture);assert.equal(combined.visible.size,fixture.length);assert.equal(combined.portals.size,0);
 assert.equal(JSON.stringify(fixture),original);
 const main=describe(fixture,{main:true,roots:['PG1','PG2']},['mother'],['father','mother'],'father');
 assert(!main.visible.has('MG1'));
});

test('in-married spouses, including those without recorded parents, get a parents-link hint, not their lineage partners',()=>{
 const {lineageRole}=require('../dist/family-views.js');
 const people=[...fixture.map(p=>p.id==='uncle'?{...p,spouse:'uncle-wife'}:p),person('uncle-wife',[],'uncle')];
 const scope={roots:['PG1','PG2']};
 assert.equal(lineageRole(people,'father',scope),'lineage');
 assert.equal(lineageRole(people,'uncle',scope),'lineage');
 assert.equal(lineageRole(people,'mother',scope),'incoming-partner');
 assert.equal(lineageRole(people,'uncle-wife',scope),'incoming-partner');
 assert.equal(lineageRole(people,'elsewhere',scope),'other');
 assert.equal(lineageRole(people,'uncle-wife',null),'unknown');
});

test('focused connection follows only the exact co-parent group descendants and reciprocal boundary partners',()=>{
 const people=[{id:'a',gen:0,parents:[],spouse:'b'},{id:'b',gen:0,parents:[],spouse:'a'},{id:'x',gen:0,parents:[]},{id:'joint',gen:1,parents:['b','a'],spouse:'mate'},{id:'mate',gen:1,parents:['x'],spouse:'joint'},{id:'other',gen:1,parents:['a','x']},{id:'otherchild',gen:2,parents:['other']},{id:'grand',gen:2,parents:['joint','mate']},{id:'step',gen:2,parents:['mate']}];
 const module=require('../dist/family-views.js'),highlight=require('../dist/relationship-highlight.js');
 const parent=module.connectionScope(highlight.group('parent',['a','b'],['joint'])),partner=module.connectionScope(highlight.group('partner',['a','b']));
 for(const scope of [parent,partner])assert.deepEqual(module.describe(people,scope,['mate']).members.map(p=>p.id).sort(),['a','b','grand','joint','mate']);
 assert.equal(module.describe(people,{...partner,connection:{kind:'partner',parents:['a','x']}}).members.length,0);
 assert.equal(module.connectionScope({kind:'parent',key:'invalid'}),null);
});

test('secondary root-partner children remain as shared cards without absorbing their other households',()=>{
 const {parentFamilyLink}=require('../dist/family-views.js');
 const people=[person('root',[],'root-mate'),person('root-mate',[],'root'),person('son',['root']),person('daughter',['root-mate'],'outside'),person('outside',['outside-root'],'daughter'),person('outside-root'),person('grandchild',['daughter','outside']),person('unrelated')];
 const original=JSON.stringify(people),link=parentFamilyLink(people,'son');
 for(const branch of [scope('root'),link.scope]){
  const p=describe(people,branch,['son'],['son']);
  for(const id of ['root','root-mate','son','daughter','outside'])assert(p.visible.has(id),id);
  for(const id of ['outside-root','grandchild','unrelated'])assert(!p.visible.has(id),id);
  assert(p.portals.get('daughter')?.some(p=>p.kind==='children'),'separate child branch remains reachable');
 }
 assert(!describe(people,{...scope('root'),main:true}).visible.has('daughter'),'no implicit main-lineage expansion');
 const noReciprocal=people.map(p=>p.id==='root-mate'?{...p,spouse:null}:p);
 assert(!describe(noReciprocal,scope('root')).visible.has('daughter'));
 assert.equal(JSON.stringify(people),original);
});

test('stale focused ribbons are invalid, including removed roots and a former co-parent group',()=>{
 const people=[person('a',[],'b'),person('b',[],'a'),person('c',['a','b']),person('elsewhere')];
 const pair={connection:{kind:'partner',parents:['a','b']}},parent={connection:{kind:'parent',parents:['a','b']}};
 assert(describe(people,pair).valid);assert(describe(people,parent).valid);
 const ended=people.map(p=>p.id==='a'||p.id==='b'?{...p,spouse:null}:p);
 assert(!describe(ended,pair).valid);assert(describe(ended,parent).valid,'ending a partnership must not end recorded parentage');
 const removed=people.filter(p=>p.id!=='b');
 for(const scope of [pair,parent]){const x=describe(removed,scope);assert(!x.valid);assert.equal(x.members.length,0)}
 const relinked=people.map(p=>p.id==='c'?{...p,parents:['a']}:p);
 assert(!describe(relinked,parent).valid);assert(describe(relinked,pair).valid);
 assert(!describe([],pair).valid);
 assert.equal(describe(ended,{overview:true}).members.length,4);
});
