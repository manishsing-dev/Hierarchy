import assert from 'node:assert/strict';
import {test} from 'node:test';
import {validatePartnershipEpisodes,currentPartnersFor,partnershipHistory,generationOffsets,explicitChildParentPlan} from '../src/domain/partnershipEpisodes.js';
const people=[{id:'a',gen:0,parents:[]},{id:'b',gen:0,parents:[]},{id:'c',gen:0,parents:[]},{id:'d',gen:0,parents:[]},{id:'child-b',gen:1,parents:['a','b']},{id:'child-c',gen:1,parents:['a','c']},{id:'outsider',gen:3,parents:[]}];
const episodes=[{id:'old',a:'a',b:'b',state:'ended_by_death',startedOn:'1990',endedOn:'2005'},{id:'new',a:'a',b:'c',state:'active',startedOn:'2006',endedOn:''},{id:'concurrent',a:'a',b:'d',state:'active',startedOn:'2010',endedOn:''}];
test('remarriage after death and two concurrent partnerships preserve each historical episode',()=>{
 const before=JSON.stringify(people);assert(validatePartnershipEpisodes(people,episodes));assert.deepEqual(currentPartnersFor('a',episodes),['c','d']);assert.equal(partnershipHistory('a',episodes).length,3);assert.equal(partnershipHistory('b',episodes)[0].state,'ended_by_death');
 const levels=generationOffsets(people,episodes);assert.equal(levels.get('a'),levels.get('d'));assert.equal(levels.get('child-b'),levels.get('a')+1);assert.equal(levels.get('child-c'),levels.get('a')+1);assert.equal(levels.get('outsider'),3);assert.equal(JSON.stringify(people),before);
});
test('reject duplicate pair, unknown/self partner, bad dates and parent-partner contradiction',()=>{
 for(const bad of [{...episodes[1],id:'dup'},{...episodes[1],id:'self',b:'a'},{...episodes[1],id:'missing',b:'not-real'},{...episodes[0],id:'date',endedOn:'1980'}])assert.throws(()=>validatePartnershipEpisodes(people,[...episodes,bad]));
 assert.throws(()=>generationOffsets(people,[...episodes,{id:'bad',a:'a',b:'child-b',state:'active'}]),/Incompatible/);
});
test('child parent choices are explicit, not inferred from concurrent spouses or historical relationships',()=>{
 assert.deepEqual(explicitChildParentPlan(people,'a','b'),['a','b']);
 assert.deepEqual(explicitChildParentPlan(people,'a',null),['a']);
 assert.throws(()=>explicitChildParentPlan(people,'a',undefined),/explicitly/);
 assert.throws(()=>explicitChildParentPlan(people,'a','a'));
 assert.deepEqual(people.find(p=>p.id==='child-b').parents,['a','b']);
});
