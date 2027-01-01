// V2 domain prototype only. No legacy spouse field or live database mutation.
import {parse,impossibleOrder} from './lifeDates.js';
export const PARTNERSHIP_STATES=Object.freeze(['active','separated','divorced','ended_by_death','ended']);
const pair=(a,b)=>[a,b].sort().join('|');
export function validatePartnershipEpisodes(members,episodes){
 const people=new Map(members.map(p=>[p.id,p])),ids=new Set(),active=new Set();
 for(const e of episodes){
  if(!e||typeof e.id!=='string'||!e.id||ids.has(e.id))throw Error('A distinct partnership record is required.');
  ids.add(e.id);
  if(!people.has(e.a)||!people.has(e.b)||e.a===e.b)throw Error('Choose two different recorded people.');
  if(!PARTNERSHIP_STATES.includes(e.state))throw Error('Choose a partnership status.');
  if(!parse(e.startedOn).valid||!parse(e.endedOn).valid||impossibleOrder(e.startedOn,e.endedOn))throw Error('Partnership dates are invalid.');
  if(e.state==='active'){
   if(e.endedOn)throw Error('An active partnership cannot have an end date.');
   const key=pair(e.a,e.b);if(active.has(key))throw Error('This pair already has an active partnership.');
   active.add(key);
  }
 }
 return true;
}
export function currentPartnersFor(personId,episodes){
 return episodes.filter(e=>e.state==='active'&&(e.a===personId||e.b===personId)).map(e=>e.a===personId?e.b:e.a);
}
export function partnershipHistory(personId,episodes){
 return episodes.filter(e=>e.a===personId||e.b===personId).map(e=>({...e,otherId:e.a===personId?e.b:e.a}));
}
// Only confirmed parent-child edges constrain generations; current partners add
// zero-delta edges. Prior partnerships remain historical, not live constraints.
export function generationOffsets(members,episodes){
 validatePartnershipEpisodes(members,episodes);
 const edges=new Map(members.map(p=>[p.id,[]]));
 function edge(a,b,delta){if(!edges.has(a)||!edges.has(b)||a===b)throw Error('Invalid family connection.');edges.get(a).push([b,delta]);edges.get(b).push([a,-delta])}
 for(const p of members)for(const parent of new Set(p.parents||[]))edge(parent,p.id,1);
 for(const e of episodes)if(e.state==='active')edge(e.a,e.b,0);
 const result=new Map();
 for(const person of members){
  if(result.has(person.id))continue;
  const queue=[person.id],offset=new Map([[person.id,0]]);
  for(let i=0;i<queue.length;i++){
   const id=queue[i];
   for(const [to,delta] of edges.get(id)){
    const value=offset.get(id)+delta;
    if(offset.has(to)){if(offset.get(to)!==value)throw Error('Incompatible parent and partnership generations.');}
    else{offset.set(to,value);queue.push(to)}
   }
  }
  const min=Math.min(...offset.values()),max=Math.max(...offset.values());
  if(max-min>19)throw Error('The connected family exceeds 20 generations.');
  for(const [id,value] of offset)result.set(id,offset.size===1?members.find(p=>p.id===id).gen:value-min);
 }
 return result;
}
// Explicit selection only, including "unknown/no second parent". A marriage
// alone is not evidence that someone is a particular child's other parent.
export function explicitChildParentPlan(members,anchorId,otherId){
 const ids=new Set(members.map(p=>p.id));
 if(!ids.has(anchorId))throw Error('Choose a recorded parent.');
 if(otherId===undefined)throw Error('Choose a second parent or explicitly leave unknown.');
 if(otherId===null)return [anchorId];
 if(!ids.has(otherId)||anchorId===otherId)throw Error('Choose a different recorded parent.');
 return [anchorId,otherId];
}
