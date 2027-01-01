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
 function separatedRegions(graph,ids){
  const regions=[];
  for(const id of existing(ids,graph)){
   const link=parentFamilyLinkForGraph(graph,id);if(!link)continue;
   const full=project(graph,link.scope),exclusive=new Set(full);
   exclusive.delete(id);exclusive.delete(graph.byId.get(id)?.spouse);
   regions.push({link,full,exclusive});
  }
  return regions;
 }
 function scopedVisible(graph,scope,regions){
  const explicit=regions.find(r=>scope?.stopAt?.includes(r.link.bridge));
  const active=explicit||regions.filter(r=>scope?.roots?.length&&scope.roots.every(id=>r.exclusive.has(id))).sort((a,b)=>a.full.size-b.full.size)[0];
  const bounded=active?{...scope,stopAt:[...new Set([...(scope.stopAt||[]),active.link.bridge])]}:scope;
  const visible=project(graph,bounded);
  if(active)for(const id of [...visible])if(!active.full.has(id))visible.delete(id);
  for(const region of regions){
   if(region===active)continue;
   // An enclosing branch must not hide an explicitly opened nested branch.
   if(active&&region.exclusive.has(active.link.bridge))continue;
   for(const id of region.exclusive)visible.delete(id);
  }
  return visible;
 }
 function scopeForMember(members,id,linkedIds=[]){
  const graph=index(members);
  const match=separatedRegions(graph,linkedIds).filter(r=>r.exclusive.has(id)).sort((a,b)=>a.full.size-b.full.size)[0];
  return match?.link.scope||(linkedIds.length&&graph.byId.has(id)?{roots:[id],include:[],stopAt:[]}:null);
 }
 function describe(members,scope,linkedIds=[]){
  const graph=index(members),regions=separatedRegions(graph,linkedIds),valid=!!scope&&existing(scope.roots,graph).length>0;
  const visible=scopedVisible(graph,valid?scope:null,regions),portals=new Map();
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
    const saved=regions.find(r=>r.link.bridge===id);
    if(saved&&parentIds.length){
     const count=[...scopedVisible(graph,saved.link.scope,regions)].filter(x=>!visible.has(x)).length;
     if(count)entries.push({...saved.link,count});
    }else add('parents',rootsBehind(graph,parentIds,visible),[id]);
    add('children',childIds,[]);
    if(entries.length)portals.set(id,entries);
   }
  }
  return {valid,visible,portals,members:members.filter(p=>visible.has(p.id))};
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
  const scope={roots,include:[id],stopAt:[id]};
  const visible=project(graph,scope);
  return {kind:'parents',bridge:id,scope,count:visible.size};
 }
 function parentFamilyLink(members,id){return parentFamilyLinkForGraph(index(members),id)}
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

export {describe,suggestedMainRoots,parentFamilyLink,partnerHomeForLink,scopeForMember};
export function rootScope(roots){return {roots:[...roots],include:[],stopAt:[]}}
export function scopeName(members,scope){
 if(!scope)return "All relatives";
 const byId=new Map(members.map(person=>[person.id,person]));
 const bridge=byId.get(scope.include?.[0]);
 if(bridge)return (scope.stopAt?.includes(bridge.id)?"Parents’ family of ":"Other descendants of ")+bridge.name;
 const names=scope.roots.map(id=>byId.get(id)?.name).filter(Boolean);
 return names.length?"Family of "+names.join(" & "):"All relatives";
}
