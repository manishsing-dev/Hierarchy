import {useEffect,useMemo,useState} from 'react';
import {SuperNavigator} from './SuperNavigator.jsx';
import {layoutTree} from '../domain/treeLayout.js';
import {useViewport} from '../hooks/useViewport.js';
import {MemberCard} from './MemberCard.jsx';
import {TreeRibbonLayer} from './TreeRibbonLayer.jsx';
import {Button} from './ui/Button.jsx';
import {Badge} from './ui/Badge.jsx';
import {Panel} from './ui/Panel.jsx';
export function TreeCanvas({title,total,projection,selected,onSelect,onPortal,onProfile,onOverview,onLinkParents,roleForMember,cardStyle,onOpenBranch}){
 const layout=useMemo(()=>layoutTree(projection.members,projection.overview===true),[projection]);
 const viewport=useViewport(layout);
 const mobile=()=>globalThis.matchMedia?.('(max-width: 850px)').matches??false;
 const [explorer,setExplorer]=useState(false);const [pinned,setPinned]=useState(null),[hovered,setHovered]=useState(null);
 const active=projection.overview?(hovered||pinned):null;
 const linkedIds=new Set(active?.ids||[]);
 useEffect(()=>{setExplorer(projection.overview===true&&!mobile());setPinned(null);setHovered(null)},[projection.overview]);
 function locate(id){if(mobile())setExplorer(false);onSelect(id);if(selected===id)viewport.focus(id)}
 function jump(g){if(mobile())setExplorer(false);viewport.jumpGeneration(g)}
 useEffect(()=>{if(selected)viewport.focus(selected)},[selected,layout]);
 const {x,y,scale}=viewport.transform;
 return <Panel className="tree-panel" aria-label={title}>
  <header className="tree-panel__head"><div><h2>{title}</h2><p><Badge tone="accent">{projection.members.length} of {total} people</Badge></p></div>
   <div className="tree-controls">{onOverview&&<Button onClick={onOverview}>{projection.overview?"Exit overview":projection.connection?"‹ Super Canvas":"Super Canvas"}</Button>}{projection.overview&&<Button aria-expanded={explorer} onClick={()=>setExplorer(v=>!v)}>{explorer?"Hide explorer":"Explore"}</Button>}<Button onClick={viewport.fit}>⌗ Fit</Button><Button aria-label="Zoom out" onClick={()=>viewport.zoom(.8)}>−</Button><span>{scale<.01?(scale*100).toFixed(2):Math.round(scale*100)}%</span><Button aria-label="Zoom in" onClick={()=>viewport.zoom(1.2)}>＋</Button></div>
  </header>
  <div className="tree-canvas-body">{projection.overview&&explorer&&<SuperNavigator members={projection.members} selected={selected} onClose={()=>setExplorer(false)} onExit={onOverview} onFit={viewport.fit} onSelect={locate} onGeneration={jump}/>}<div className="tree-viewport" ref={viewport.ref} {...viewport.events} onClick={e=>{if(!e.target.closest("button,[data-ribbon-hit],.member-card")){setPinned(null);setHovered(null)}}}>
   <div className="tree-stage" style={{width:layout.width,height:layout.height,transform:'translate3d('+x+'px,'+y+'px,0) scale('+scale+')'}}>
    <TreeRibbonLayer members={projection.members} layout={layout} activeGroup={active} scale={scale} onHover={setHovered} onOpen={onOpenBranch} onToggle={group=>{setHovered(null);setPinned(prev=>prev?.key===group.key?null:group)}}/>
    {layout.generations.map(g=><span className="generation-label" key={g.generation} style={{top:g.y}}>Gen {g.generation+1}</span>)}
    {projection.members.map(p=><MemberCard cardStyle={cardStyle} key={p.id} person={p} box={layout.positions.get(p.id)} selected={selected===p.id} portals={projection.portals.get(p.id)} onSelect={onSelect} onPortal={onPortal} onProfile={onProfile} highlighted={linkedIds.has(p.id)} muted={!!active&&!linkedIds.has(p.id)} onLinkParents={!projection.overview&&!projection.connection&&roleForMember?.(p.id)==="incoming-partner"&&!(p.parents||[]).length?onLinkParents:null}/>)}
   </div>
   {active&&<div className="super-highlight-status"><span role="status">{active.kind==="partner"?"Partners":"Parents & children"} · {active.ids.length} connected people</span>{onOpenBranch&&<Button onClick={()=>onOpenBranch(active)}>Open branch</Button>}<Button onClick={()=>{setPinned(null);setHovered(null)}}>Clear</Button></div>}
   {!projection.members.length&&<p className="tree-empty">Nothing to show in this family.</p>}
  </div>
  </div><footer className="tree-hint">{projection.overview?"One combined view · recorded connections only · zoom or search to inspect a person":"Drag to explore · Pinch or scroll to zoom · Click a linked-family badge"}</footer>
 </Panel>;
}
