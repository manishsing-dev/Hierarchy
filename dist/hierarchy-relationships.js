/* Pure relationship planning helpers shared by browser and fixture tests. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.HierarchyRelationships=api;
})(globalThis,function(){
 'use strict';
 const uniq=values=>[...new Set(values||[])];
 function normalizedName(name){
  // Keep all script marks (e.g. Devanagari vowels); normalize Unicode width,
  // casing and whitespace, not culturally meaningful characters.
  return String(name||'').normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase();
 }
 function duplicates(list,name,excludeId=null){
  const key=normalizedName(name);
  return key?list.filter(p=>p&&p.id!==excludeId&&normalizedName(p.name)===key):[];
 }
 function knownParents(list,person){
  const index=new Map(list.map(p=>[p.id,p]));
  return uniq(person?.parents).map(id=>index.get(id)).filter(Boolean);
 }
 function hasAncestor(list,personId,targetId){
  const index=new Map(list.map(p=>[p.id,p])),seen=new Set(),todo=[...(index.get(personId)?.parents||[])];
  while(todo.length){
   const id=todo.pop();
   if(id===targetId)return true;
   if(seen.has(id))continue;
   seen.add(id);
   todo.push(...(index.get(id)?.parents||[]));
  }
  return false;
 }
 function siblingPlan(list,anchorId,selectedParents,targetId=null){
  const index=new Map(list.map(p=>[p.id,p])),anchor=index.get(anchorId),target=targetId?index.get(targetId):null;
  if(!anchor||targetId&&!target||targetId===anchorId)return {ok:false,reason:'Select two different existing people.'};
  const known=new Set(knownParents(list,anchor).map(p=>p.id));
  const picked=uniq(selectedParents);
  if(!picked.length||picked.some(id=>!known.has(id)))return {ok:false,reason:'Choose at least one known shared parent.'};
  if(target&&(anchor.spouse===targetId||target.spouse===anchorId))return {ok:false,reason:'A connected partner cannot also be linked as a sibling.'};
  if(target&&(hasAncestor(list,anchorId,targetId)||hasAncestor(list,targetId,anchorId)))
   return {ok:false,reason:'An ancestor or descendant cannot be linked as a sibling.'};
  if(target&&picked.some(id=>id===targetId||hasAncestor(list,id,targetId)))
   return {ok:false,reason:'This would create an ancestry cycle.'};
  const prior=uniq(target?.parents);
  if(prior.some(id=>!index.has(id)))return {ok:false,reason:'The existing person has a missing parent record. Refresh before linking.'};
  const next=uniq([...prior,...picked]);
  if(next.length>2)return {ok:false,reason:'This person already has other parents. No relationship can be silently replaced.'};
  return {ok:true,parents:next,addedParents:picked.filter(id=>!prior.includes(id)),alreadyLinked:!!target&&!picked.some(id=>!prior.includes(id))};
 }
 return Object.freeze({normalizedName,duplicates,knownParents,hasAncestor,siblingPlan});
});
