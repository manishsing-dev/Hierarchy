import {colorFor} from './colors.js';
const connectionGroup=(kind,parents,children=[])=>{const a=[...new Set(parents)].sort(),b=[...new Set(children)].sort();return {key:JSON.stringify([kind,a,b]),kind,ids:[...new Set([...a,...b])]};};
const curve=(a,b)=>'M '+a.x+' '+a.y+' C '+a.x+' '+(a.y+(b.y-a.y)*.54)+', '+b.x+' '+(b.y-(b.y-a.y)*.54)+', '+b.x+' '+b.y;
export function connectors(members,positions){
 const groups=new Map(),ribbons=[],partnerships=[];
 for(const p of members){
  if(!positions.has(p.id))continue;
  const ids=(p.parents||[]).filter(id=>positions.has(id)).sort();
  if(ids.length){
   const key=ids.join('|');
   if(!groups.has(key))groups.set(key,{ids,children:[]});
   groups.get(key).children.push(p.id);
  }
  if(p.spouse&&p.id<p.spouse&&positions.has(p.spouse)){
   const a=positions.get(p.id),b=positions.get(p.spouse);
   if(a.g===b.g){
    const [l,r]=a.x<b.x?[a,b]:[b,a];
    if(r.x-l.x-l.w<=104)partnerships.push({id:'pair:'+p.id,group:connectionGroup('partner',[p.id,p.spouse]),x1:l.x+l.w,x2:r.x,y:l.cy});
   }
  }
 }
 let n=0,group=null;
 const add=(a,b,start,end)=>ribbons.push({id:'r'+n++,path:curve(a,b),a,b,start,end,group});
 for(const {ids,children} of groups.values()){
  group=connectionGroup("parent",ids,children);
  const ps=ids.map(id=>positions.get(id)),ks=children.map(id=>positions.get(id));
  const py=Math.max(...ps.map(p=>p.y+p.h)),ky=Math.min(...ks.map(k=>k.y));
  if(ps.length===1&&ks.length===1||ky<=py){
   for(const p of ps)for(const k of ks)add({x:p.cx,y:p.y+p.h},{x:k.cx,y:k.y},colorFor(p.id),colorFor(k.id));
   continue;
  }
  const pc=ps.reduce((v,p)=>v+p.cx,0)/ps.length,kc=(Math.min(...ks.map(k=>k.cx))+Math.max(...ks.map(k=>k.cx)))/2;
  const waistX=ps.length===2?pc:pc*.45+kc*.55;
  const top={x:waistX,y:py+(ky-py)*.35},bottom={x:waistX,y:py+(ky-py)*.51};
  const merge=ps.length>1?'#7858e7':colorFor(ps[0].id);
  for(const p of ps)add({x:p.cx,y:p.y+p.h},ps.length>1?top:bottom,colorFor(p.id),merge);
  if(ps.length>1&&ks.length>1)add(top,bottom,merge,merge);
  for(const k of ks)add(ks.length>1?bottom:top,{x:k.cx,y:k.y},merge,colorFor(k.id));
 }
 return {ribbons,partnerships};
}
