import {useEffect,useMemo} from 'react';
import {layoutTree} from '../domain/treeLayout.js';
import {useViewport} from '../hooks/useViewport.js';
import {MemberCard} from './MemberCard.jsx';
import {TreeRibbonLayer} from './TreeRibbonLayer.jsx';
import {Button} from './ui/Button.jsx';
import {Badge} from './ui/Badge.jsx';
import {Panel} from './ui/Panel.jsx';
export function TreeCanvas({title,total,projection,selected,onSelect,onPortal,onProfile,onOverview}){
 const layout=useMemo(()=>layoutTree(projection.members,projection.overview===true),[projection]);
 const viewport=useViewport(layout);
 useEffect(()=>{if(selected)viewport.focus(selected)},[selected,layout]);
 const {x,y,scale}=viewport.transform;
 return <Panel className="tree-panel" aria-label={title}>
  <header className="tree-panel__head"><div><h2>{title}</h2><p><Badge tone="accent">{projection.members.length} of {total} people</Badge></p></div>
   <div className="tree-controls">{onOverview&&<Button onClick={onOverview}>{projection.overview?"Exit overview":"Super Canvas"}</Button>}<Button onClick={viewport.fit}>⌗ Fit</Button><Button aria-label="Zoom out" onClick={()=>viewport.zoom(.8)}>−</Button><span>{scale<.01?(scale*100).toFixed(2):Math.round(scale*100)}%</span><Button aria-label="Zoom in" onClick={()=>viewport.zoom(1.2)}>＋</Button></div>
  </header>
  <div className="tree-viewport" ref={viewport.ref} {...viewport.events}>
   <div className="tree-stage" style={{width:layout.width,height:layout.height,transform:'translate3d('+x+'px,'+y+'px,0) scale('+scale+')'}}>
    <TreeRibbonLayer members={projection.members} layout={layout}/>
    {layout.generations.map(g=><span className="generation-label" key={g.generation} style={{top:g.y}}>Gen {g.generation+1}</span>)}
    {projection.members.map(p=><MemberCard key={p.id} person={p} box={layout.positions.get(p.id)} selected={selected===p.id} portals={projection.portals.get(p.id)} onSelect={onSelect} onPortal={onPortal} onProfile={onProfile}/>)}
   </div>
   {!projection.members.length&&<p className="tree-empty">Nothing to show in this family.</p>}
  </div>
  <footer className="tree-hint">{projection.overview?"One combined view · recorded connections only · zoom or search to inspect a person":"Drag to explore · Pinch or scroll to zoom · Click a linked-family badge"}</footer>
 </Panel>;
}
