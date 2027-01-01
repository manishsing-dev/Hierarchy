import {useId,useMemo} from 'react';
import {connectors} from '../domain/connectors.js';
export function TreeRibbonLayer({members,layout,activeGroup,onHover,onToggle,onOpen,scale=1}){
 const id=useId().replace(/:/g,'_'),{ribbons,partnerships}=useMemo(()=>connectors(members,layout.positions),[members,layout]);
 const interactive=layout.overview&&onToggle;
 const hitWidth=Math.max(18,14/Math.max(.0001,scale));
 const interaction=group=>interactive?{style:{pointerEvents:'stroke',cursor:'pointer'},onPointerEnter:()=>onHover(group),onPointerLeave:()=>onHover(null),onPointerDown:e=>e.stopPropagation(),onClick:e=>{e.stopPropagation();onToggle(group)},onDoubleClick:e=>{e.stopPropagation();onOpen?.(group)}}:{};
 return <svg className="ribbon-layer" width={layout.width} height={layout.height} aria-hidden="true">
  <defs>{ribbons.map(r=><linearGradient key={r.id} id={id+r.id} gradientUnits="userSpaceOnUse" x1={r.a.x} y1={r.a.y} x2={r.b.x} y2={r.b.y}><stop offset="0" stopColor={r.start}/><stop offset="1" stopColor={r.end}/></linearGradient>)}</defs>
  {ribbons.map(r=><path key={r.id} d={r.path} fill="none" stroke={activeGroup?.key===r.group.key?'#f5b942':'url(#'+id+r.id+')'} strokeWidth={activeGroup?.key===r.group.key?Math.max(17,3/scale):12} strokeLinecap="round" strokeLinejoin="round"/>)}
  {partnerships.map(p=><line key={p.id} x1={p.x1} x2={p.x2} y1={p.y} y2={p.y} stroke={activeGroup?.key===p.group.key?"#f5b942":"var(--partner-ribbon)"} strokeWidth={activeGroup?.key===p.group.key?Math.max(8,3/scale):5} strokeLinecap="round"/>)}
  {interactive&&ribbons.map(r=><path key={'hit'+r.id} d={r.path} fill="none" stroke="transparent" strokeWidth={hitWidth} data-ribbon-hit="" {...interaction(r.group)}/>)}
  {interactive&&partnerships.map(p=><line key={'hit'+p.id} x1={p.x1} x2={p.x2} y1={p.y} y2={p.y} stroke="transparent" strokeWidth={hitWidth} data-ribbon-hit="" {...interaction(p.group)}/>)}
 </svg>;
}
