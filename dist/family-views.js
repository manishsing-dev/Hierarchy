/* Read-only projections of the canonical family graph. No records are copied or changed. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.HierarchyFamilyViews=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 function index(members){
  const byId=new Map(members.map(p=>[p.id,p])),children=new Map(members.map(p=>[p.id,[]]));
  for(const p of members)for(const parent of new Set(p.parents||[]))if(parent!==p.id&&children.has(parent))children.get(parent).push(p.id);
  return {byId,children};
 }
 function existing(ids,graph){return [...new Set(ids||[])].filter(id=>graph.byId.has(id))}
 function project(graph,scope){
  if(!scope)return new Set(graph.byId.keys());
  const roots=existing(scope.roots,graph);
  if(!roots.length)return new Set(graph.byId.keys());
  const stop=new Set(existing(scope.stopAt,graph)),lineage=new Set(roots);
  for(const id of lineage){
   if(stop.has(id))continue;
   for(const child of graph.children.get(id)||[])lineage.add(child);
  }
  const visible=new Set([...lineage,...existing(scope.include,graph)]);
  // Partners are boundary people, not additional descendant roots.
  for(const id of [...visible]){
   const mate=graph.byId.get(id)?.spouse;
   if(mate&&graph.byId.has(mate))visible.add(mate);
  }
  return visible;
 }
 function rootsBehind(graph,targets,visible){
  const seen=new Set(existing(targets,graph)),roots=[];
  for(const id of seen){
   const ps=existing(graph.byId.get(id)?.parents,graph).filter(p=>p!==id&&!visible.has(p));
   if(!ps.length)roots.push(id);
   for(const p of ps)seen.add(p);
  }
  // Invalid/cyclic ancestry is bounded by visited IDs; never loop or lose the bridge.
  return roots.length?roots:existing(targets,graph);
 }
 function rawRegions(graph,ids){
  const regions=[];
  for(const key of new Set(ids||[])){
   const link=familyLinkForGraph(graph,key);if(!link)continue;
   const full=project(graph,link.scope),exclusive=new Set(full);
   exclusive.delete(link.bridge);exclusive.delete(graph.byId.get(link.bridge)?.spouse);
   regions.push({link,full,exclusive});
  }
  return regions;
 }
 function coreSuggestion(graph,ids,explicit=[]){
  const chosen=existing(explicit,graph);
  if(chosen.length)return {anchors:chosen,ambiguous:false};
  const groups=new Map();
  for(const r of rawRegions(graph,ids).filter(r=>r.link.kind==='parents')){
   const id=r.link.bridge,mate=graph.byId.get(id)?.spouse;
   const anchors=existing([id,graph.byId.get(mate)?.spouse===id?mate:null],graph).sort();
   const key=anchors.join('|'),generation=Math.min(...anchors.map(x=>graph.byId.get(x).gen));
   groups.set(key,{anchors,generation});
  }
  if(!groups.size)return {anchors:[],ambiguous:false};
  const min=Math.min(...[...groups.values()].map(x=>x.generation)),candidates=[...groups.values()].filter(x=>x.generation===min);
  return candidates.length===1?{anchors:candidates[0].anchors,ambiguous:false}:{anchors:[],ambiguous:true};
 }
 function coreAnchors(graph,ids,explicit=[]){return coreSuggestion(graph,ids,explicit).anchors}
 function suggestMainHousehold(members,ids,anchors=[]){return coreSuggestion(index(members),ids,anchors)}
 function mainLineageForGraph(graph,id){
  if(!graph.byId.has(id))return null;
  const parentLink=parentFamilyLinkForGraph(graph,id),direct=existing(graph.byId.get(id).parents,graph);
  const roots=parentLink?.scope.roots.length&&parentLink.scope.roots.length<=2?parentLink.scope.roots:direct.length&&direct.length<=2?direct:[id];
  const mate=graph.byId.get(id)?.spouse;
  return {roots,anchors:existing([id,graph.byId.get(mate)?.spouse===id?mate:null],graph),lineage:id};
 }
 function mainLineageForMember(members,id){return mainLineageForGraph(index(members),id)}
 function separatedRegions(graph,ids,explicit=[],lineage=null){
  const regions=rawRegions(graph,ids),choice=coreSuggestion(graph,ids,explicit);
  const primary=mainLineageForGraph(graph,lineage);
  // An explicit primary lineage keeps its own ancestors AND descendants.
  // Ambiguous older shortcuts are navigation-only until a household is chosen.
  const protectedIds=[...choice.anchors,...(primary?.roots||[])];
  // A reversed partner shortcut must never consume the selected main household.
  return regions.filter(r=>!protectedIds.some(id=>r.exclusive.has(id))
   &&!(r.link.kind==='partner'&&protectedIds.includes(r.link.bridge)&&protectedIds.includes(r.link.partner))
   &&(r.link.kind!=='parents'||(!choice.ambiguous
   &&!(primary&&r.link.bridge===primary.lineage))));
 }
 function isBoundaryLink(members,key,ids,anchors=[],lineage=null){
  return separatedRegions(index(members),ids,anchors,lineage).some(r=>r.link.key===key);
 }
 function householdForMember(members,id){
  const graph=index(members),person=graph.byId.get(id);if(!person)return [];
  const parents=existing(person.parents,graph);if(parents.length)return parents;
  const mate=graph.byId.get(person.spouse);
  return existing([id,mate?.spouse===id?mate.id:null],graph);
 }
 // A saved home is not an ancestor-only portal. If both sides are linked,
 // replace roots swallowed by a linked region with that region's shared
 // household rather than stopping at a parent and losing their children.
 function repairedHomeRoots(graph,ids,regions){
  let roots=existing(ids,graph),seen=new Set();
  for(let step=0;step<=regions.length;step++){
   const conflict=regions.find(r=>roots.some(id=>r.exclusive.has(id)));
   if(!conflict)return roots;
   const bridge=conflict.link.bridge,mate=graph.byId.get(bridge)?.spouse;
   const next=existing([bridge,graph.byId.get(mate)?.spouse===bridge?mate:null],graph);
   const key=next.slice().sort().join('|');
   if(seen.has(key))break;
   seen.add(key);roots=next;
  }
  return roots.filter(id=>!regions.some(r=>r.exclusive.has(id)));
 }
 function mainCompatibleRegions(graph,regions,roots){
  return regions.filter(r=>{
   if(r.link.kind==='partner')return !roots.some(id=>r.exclusive.has(id))
    &&!(roots.includes(r.link.bridge)&&roots.includes(r.link.partner));
   const ancestors=new Set(existing(graph.byId.get(r.link.bridge)?.parents,graph));
   for(const id of ancestors)for(const p of existing(graph.byId.get(id)?.parents,graph))ancestors.add(p);
   // A sibling's parent shortcut cannot take over a different selected household.
   return !roots.some(id=>r.exclusive.has(id)&&!ancestors.has(id));
  });
 }
 function repairMainRoots(members,ids,linkedIds=[],anchors=[],lineage=null){
  const graph=index(members),core=coreAnchors(graph,linkedIds,anchors),eligible=mainCompatibleRegions(graph,separatedRegions(graph,linkedIds,anchors,lineage),existing(ids,graph));
  const invalid=rawRegions(graph,linkedIds).filter(r=>!eligible.some(e=>e.link.key===r.link.key));
  let roots=existing(ids,graph);
  const chosen=mainLineageForGraph(graph,lineage);if(chosen)roots=chosen.roots;
  // Repair a previous home that was accidentally replaced by a descendant
  // and their spouse when its parental branch was erroneously separated.
  if(!chosen&&core.length&&invalid.some(r=>r.link.kind==='parents'&&(roots.includes(r.link.bridge)||roots.includes(graph.byId.get(r.link.bridge)?.spouse)))
      &&!core.every(id=>project(graph,{roots}).has(id)))roots=core;
  return repairedHomeRoots(graph,roots,eligible);
 }
// Secondary household cards remain visible on an explicitly opened family.
// A recorded partner can have children whose only parent edge points to them.
// Include those actual cards and reciprocal partners, but never re-root or
// recurse into the other family's descendants or ancestors.
function retainSecondaryCards(graph,scope,visible){
 if(!scope||scope.main||scope.connection||scope.overview||scope.linkKey?.startsWith('partner:'))return;
 const stops=new Set(scope.stopAt||[]);
 if((scope.include||[]).some(id=>!stops.has(id)))return; // other-descendant portal
 const roots=(scope.roots||[]).filter(id=>visible.has(id)&&!stops.has(id));
 const retained=new Set();
 for(const id of roots){
  const mate=graph.byId.get(id)?.spouse;
  // Both root partners can have individually recorded children.
  if(mate&&visible.has(mate)&&graph.byId.get(mate)?.spouse===id&&!stops.has(mate))
   for(const child of graph.children.get(mate)||[])if(!visible.has(child)&&!(graph.children.get(id)||[]).includes(child))retained.add(child);
 }
 // A saved parent portal's named bridge must not vanish under other shortcuts.
 for(const id of scope.include||[])if(stops.has(id)&&graph.byId.has(id))retained.add(id);
 for(const id of retained){
  visible.add(id);
  const mate=graph.byId.get(id)?.spouse;
  if(mate&&graph.byId.get(mate)?.spouse===id)visible.add(mate);
 }
}
 function scopedVisible(graph,scope,regions){
  if(scope?.main){const roots=repairedHomeRoots(graph,scope.roots,regions);scope=roots.length?{...scope,roots,stopAt:[],include:[]}:null}
  const explicit=scope?.linkKey?regions.find(r=>r.link.key===scope.linkKey):regions.find(r=>r.link.kind==='parents'&&scope?.stopAt?.includes(r.link.bridge));
  const active=scope?.main?null:explicit||regions.filter(r=>scope?.roots?.length&&scope.roots.every(id=>r.exclusive.has(id))).sort((a,b)=>a.full.size-b.full.size)[0];
  const bounded=active?{...scope,stopAt:[...new Set([...(scope.stopAt||[]),active.link.bridge])]}:scope;
  const visible=project(graph,bounded);
  if(active)for(const id of [...visible])if(!active.full.has(id))visible.delete(id);
  for(const region of regions){
   if(region===active)continue;
   // An enclosing branch must not hide an explicitly opened nested branch.
   if(active&&region.exclusive.has(active.link.bridge))continue;
   for(const id of region.exclusive)visible.delete(id);
  }
  retainSecondaryCards(graph,scope,visible);
  return visible;
 }
 function scopeForMember(members,id,linkedIds=[],anchors=[],lineage=null){
  const graph=index(members);
  const match=separatedRegions(graph,linkedIds,anchors,lineage).filter(r=>r.exclusive.has(id)).sort((a,b)=>a.full.size-b.full.size)[0];
  return match?.link.scope||(linkedIds.length&&graph.byId.has(id)?{roots:[id],include:[],stopAt:[]}:null);
 }
 function connectionScope(group){
  try{
   const [kind,parents]=JSON.parse(group.key);
   if(!['parent','partner'].includes(kind)||kind!==group.kind||!Array.isArray(parents)||parents.length<1||parents.length>2||new Set(parents).size!==parents.length||parents.some(id=>typeof id!=='string'||!id)||(kind==='partner'&&parents.length!==2))return null;
   return {connection:{kind,parents:[...parents].sort()},roots:[...parents].sort(),include:[],stopAt:[]};
  }catch{return null}
 }
 function exactChild(person,parents){
 const ids=[...new Set(person.parents||[])];
 return !parents.includes(person.id)&&ids.length===parents.length&&parents.every(id=>ids.includes(id));
}
function connectionValid(members,connection){
 const parents=connection?.parents;
 if(!Array.isArray(parents)||parents.length<1||parents.length>2||new Set(parents).size!==parents.length)return false;
 const roots=parents.map(id=>members.find(p=>p.id===id));
 if(roots.some(p=>!p))return false;
 if(connection.kind==='partner')return roots.length===2&&roots[0].spouse===roots[1].id&&roots[1].spouse===roots[0].id;
 return connection.kind==='parent'&&members.some(p=>exactChild(p,parents));
}
function connectionProjection(members,connection){
  const byId=new Map(members.map(p=>[p.id,p])),children=new Map(members.map(p=>[p.id,[]]));
  const parents=Array.isArray(connection?.parents)?[...new Set(connection.parents)].sort():[];
  const valid=connectionValid(members,connection);
  const visible=new Set(valid?parents:[]),descendants=new Set();
  if(valid){
   for(const p of members){
    const ids=[...new Set(p.parents||[])].sort();
    for(const id of ids)if(id!==p.id&&children.has(id))children.get(id).push(p.id);
    if(exactChild(p,parents))descendants.add(p.id);
   }
   for(const id of descendants){if(visible.has(id))continue;visible.add(id);for(const child of children.get(id)||[])if(!visible.has(child))descendants.add(child)}
   for(const id of descendants){const mate=byId.get(id)?.spouse;if(mate&&byId.get(mate)?.spouse===id)visible.add(mate)}
  }
  return {valid,connection:true,recovered:false,visible,portals:new Map(),members:members.filter(p=>visible.has(p.id))};
 }

 function describe(members,scope,linkedIds=[],anchors=[],lineage=null){
  // Explicit combined overview bypasses navigation-only boundaries, never writes records.
  if(scope?.connection)return connectionProjection(members,scope.connection);
  if(scope?.overview===true)return {valid:true,overview:true,recovered:false,visible:new Set(members.map(p=>p.id)),portals:new Map(),members:members.slice()};
  if(scope?.main){const repaired=repairMainRoots(members,scope.roots,linkedIds,anchors,lineage);if(repaired.length)scope={...scope,roots:repaired}}
  const graph=index(members),baseRegions=separatedRegions(graph,linkedIds,anchors,lineage),regions=scope?.main?mainCompatibleRegions(graph,baseRegions,scope.roots):baseRegions,valid=!!scope&&existing(scope.roots,graph).length>0;
  let visible=scopedVisible(graph,valid?scope:null,regions);
  // Conflicting old shortcuts can overlap until no exclusive members remain.
  // Keep a real, recorded starting person visible without mixing households.
  const recovered=visible.size===0&&members.length>0;
  if(recovered){
   const fallbackIds=existing([...(valid?scope.roots:[]),...(valid?scope.include||[]:[]),...coreAnchors(graph,linkedIds,anchors),members[0].id],graph);
   const id=fallbackIds[0],mate=graph.byId.get(id)?.spouse;
   visible=new Set(existing([id,graph.byId.get(mate)?.spouse===id?mate:null],graph));
  }
  const portals=new Map();
  if(valid||regions.length){
   for(const id of visible){
    const person=graph.byId.get(id),parentIds=existing(person.parents,graph).filter(p=>!visible.has(p));
    const childIds=(graph.children.get(id)||[]).filter(c=>!visible.has(c));
    const entries=[];
    function add(kind,roots,stopAt){
     if(!roots.length)return;
     const destination={roots,include:[id],stopAt};
     const next=scopedVisible(graph,destination,regions);
     const count=[...next].filter(p=>!visible.has(p)).length;
     if(count)entries.push({kind,scope:destination,count,bridge:id});
    }
    const saved=regions.find(r=>r.link.kind==='parents'&&r.link.bridge===id);
    if(saved&&parentIds.length){
     const count=[...scopedVisible(graph,saved.link.scope,regions)].filter(x=>!visible.has(x)).length;
     if(count)entries.push({...saved.link,count});
    }else add('parents',rootsBehind(graph,parentIds,visible),[id]);
    const marital=regions.find(r=>r.link.kind==='partner'&&r.link.bridge===id);
    if(marital&&scope?.linkKey!==marital.link.key){
     const count=[...scopedVisible(graph,marital.link.scope,regions)].filter(x=>!visible.has(x)).length;
     entries.push({...marital.link,count});
     // If a child is hidden in the intentionally linked shared household, do
     // not offer a competing shortcut that expands that same branch.
     add('children',childIds.filter(child=>!marital.exclusive.has(child)),[]);
    }else add('children',childIds,[]);
    if(entries.length)portals.set(id,entries);
   }
  }
  return {valid,recovered,visible,portals,members:members.filter(p=>visible.has(p.id))};
 }
 // Suggest only when an explicitly identified self has one recorded father and
 // the father's oldest known ancestral household is unambiguous. Otherwise ask.
 function suggestedMainRoots(members){
  const graph=index(members),self=members.filter(p=>String(p.role||'').trim().toLowerCase()==='you');
  if(self.length!==1)return [];
  const direct=existing(self[0].parents,graph).map(id=>graph.byId.get(id));
  const named=direct.filter(p=>String(p.role||'').trim().toLowerCase()==='father');
  const fathers=named.length?named:direct.filter(p=>p.terms==='m');
  if(fathers.length!==1)return [];
  const seen=new Set([fathers[0].id]),roots=[];
  for(const id of seen){
   const ids=existing(graph.byId.get(id)?.parents,graph).filter(p=>p!==id);
   if(!ids.length)roots.push(id);
   for(const parent of ids)seen.add(parent);
  }
  if(roots.length===1)return roots;
  if(roots.length===2&&graph.byId.get(roots[0])?.spouse===roots[1]&&graph.byId.get(roots[1])?.spouse===roots[0])return roots;
  return [];
 }

 // Explicitly linked parental tree from any canvas, including All relatives.
 // The shared person is a boundary, never an additional descendant root.
 function parentFamilyLinkForGraph(graph,id){
  const person=graph.byId.get(id);
  if(!person)return null;
  const targets=existing(person.parents,graph).filter(p=>p!==id);
  if(!targets.length)return null;
  const roots=rootsBehind(graph,targets,new Set([id])).filter(p=>p!==id);
  if(!roots.length)return null;
  const scope={roots,include:[id],stopAt:[id],linkKey:id};
  const visible=project(graph,scope);retainSecondaryCards(graph,scope,visible);
  return {kind:'parents',key:id,bridge:id,scope,count:visible.size};
 }
 function parentFamilyLink(members,id){return parentFamilyLinkForGraph(index(members),id)}
 function partnerFamilyLinkForGraph(graph,id,expectedPartner){
  const person=graph.byId.get(id),mate=graph.byId.get(person?.spouse);
  if(!mate||mate.spouse!==id||expectedPartner&&mate.id!==expectedPartner)return null;
  const key='partner:'+id+':'+mate.id;
  const shared=new Set([id,mate.id]);
  const roots=rootsBehind(graph,existing(mate.parents,graph),shared).filter(x=>!shared.has(x));
  const partnerChildren=new Set(graph.children.get(mate.id)||[]);
  const joint=(graph.children.get(id)||[]).filter(child=>partnerChildren.has(child));
  const scope={roots:[...new Set([...(roots.length?roots:[mate.id]),...joint])],include:[id,mate.id],stopAt:[id,mate.id],linkKey:key};
  return {kind:'partner',key,bridge:id,partner:mate.id,scope,count:project(graph,scope).size};
 }
 function partnerFamilyLink(members,id){return partnerFamilyLinkForGraph(index(members),id)}
 function familyLinkForGraph(graph,key){
  if(typeof key!=='string')return null;
  if(key.startsWith('partner:')){
   const parts=key.split(':');
   return parts.length===3?partnerFamilyLinkForGraph(graph,parts[1],parts[2]):null;
  }
  return parentFamilyLinkForGraph(graph,key);
 }
 function familyLink(members,key){return familyLinkForGraph(index(members),key)}
 function primaryLineageDescendant(members,id,scope){
  const graph=index(members),roots=existing(scope?.roots,graph);
  if(!roots.length||roots.includes(id))return false;
  const lineage=new Set(roots);
  for(const ancestor of lineage)for(const child of graph.children.get(ancestor)||[])lineage.add(child);
  return lineage.has(id);
 }
 function lineageRole(members,id,scope){
  const graph=index(members),roots=existing(scope?.roots,graph),person=graph.byId.get(id);
  if(!roots.length||!person)return 'unknown';
  const lineage=new Set(roots);
  for(const ancestor of lineage)for(const child of graph.children.get(ancestor)||[])lineage.add(child);
  if(lineage.has(id))return 'lineage';
  const mate=graph.byId.get(person.spouse);
  return mate?.spouse===id&&lineage.has(mate.id)?'incoming-partner':'other';
 }
 function recommendPartnerLink(members,id,mainScope,keys=[]){
  const graph=index(members),person=graph.byId.get(id);
  if(person?.terms!=='f'||!primaryLineageDescendant(members,id,mainScope))return null;
  const link=partnerFamilyLinkForGraph(graph,id);
  if(!link||graph.byId.get(link.partner)?.terms!=='m'||primaryLineageDescendant(members,link.partner,mainScope)||keys.includes(link.key))return null;
  return link;
 }
 // A possible main view, never automatically selected: the partner's oldest
 // unambiguous household must exclude the linked parent's ancestral roots.
 function partnerHomeForLink(members,id){
  const graph=index(members),person=graph.byId.get(id),mate=graph.byId.get(person?.spouse);
  if(!mate||mate.spouse!==id)return [];
  const roots=rootsBehind(graph,[mate.id],new Set([id]));
  if(roots.length>2||!roots.length||roots.length===2&&!(graph.byId.get(roots[0])?.spouse===roots[1]&&graph.byId.get(roots[1])?.spouse===roots[0]))return [];
  const linked=parentFamilyLink(members,id);
  if(!linked)return [];
  const main=project(graph,{roots,include:[],stopAt:[]});
  return main.has(id)&&!linked.scope.roots.some(r=>main.has(r))?roots:[];
 }
 return {connectionScope,connectionValid,describe,suggestedMainRoots,parentFamilyLink,partnerHomeForLink,scopeForMember,repairMainRoots,partnerFamilyLink,familyLink,isBoundaryLink,householdForMember,mainLineageForMember,suggestMainHousehold,primaryLineageDescendant,lineageRole,recommendPartnerLink};
});
