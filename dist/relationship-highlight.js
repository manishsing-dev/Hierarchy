/* Exact ribbon groups and world-coordinate hit testing; no record mutations. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HierarchyRibbonHighlight=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 function group(kind,parents,children=[]){
  const a=[...new Set(parents)].sort(),b=[...new Set(children)].sort();
  return {key:JSON.stringify([kind,a,b]),kind,ids:[...new Set([...a,...b])]};
 }
 function distanceSquared(x,y,a,b){
  const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;
  const t=l?Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/l)):0;
  return (x-a.x-dx*t)**2+(y-a.y-dy*t)**2;
 }
 function hit(cords,partners,x,y,tolerance){
  if(![x,y,tolerance].every(Number.isFinite)||tolerance<0)return null;
  let closest=null,best=tolerance*tolerance;
  const check=(g,a,b)=>{if(!g)return;const d=distanceSquared(x,y,a,b);if(d<=best){closest=g;best=d}};
  for(const c of cords){
   if(!c.group||x<c.minX-tolerance||x>c.maxX+tolerance||y<c.minY-tolerance||y>c.maxY+tolerance)continue;
   for(let i=1;i<c.samples.length;i++)check(c.group,c.samples[i-1],c.samples[i]);
  }
  for(const p of partners)if(Math.abs(p.y-y)<=tolerance&&x>=p.x1-tolerance&&x<=p.x2+tolerance)check(p.group,{x:p.x1,y:p.y},{x:p.x2,y:p.y});
  return closest;
 }
 return {group,distanceSquared,hit};
});
