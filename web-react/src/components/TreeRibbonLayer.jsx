import {useId,useMemo} from 'react';
import {connectors} from '../domain/connectors.js';
export function TreeRibbonLayer({members,layout}){
 const id=useId().replace(/:/g,'_'),{ribbons,partnerships}=useMemo(()=>connectors(members,layout.positions),[members,layout]);
 return <svg className="ribbon-layer" width={layout.width} height={layout.height} aria-hidden="true">
  <defs>{ribbons.map(r=><linearGradient key={r.id} id={id+r.id} gradientUnits="userSpaceOnUse" x1={r.a.x} y1={r.a.y} x2={r.b.x} y2={r.b.y}><stop offset="0" stopColor={r.start}/><stop offset="1" stopColor={r.end}/></linearGradient>)}</defs>
  {ribbons.map(r=><path key={r.id} d={r.path} fill="none" stroke={'url(#'+id+r.id+')'} strokeWidth="12" strokeLinecap="round" strokeLinejoin="round"/>)}
  {partnerships.map(p=><line key={p.id} x1={p.x1} x2={p.x2} y1={p.y} y2={p.y} stroke="var(--partner-ribbon)" strokeWidth="5" strokeLinecap="round"/>)}
 </svg>;
}
