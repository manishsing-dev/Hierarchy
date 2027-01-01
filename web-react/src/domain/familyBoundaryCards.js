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

export {retainSecondaryCards};
