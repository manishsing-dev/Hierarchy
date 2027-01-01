import {useEffect,useRef} from 'react';
import {scopeName} from '../domain/familyGraph.js';
import {Button} from './ui/Button.jsx';
import {TreeCanvas} from './TreeCanvas.jsx';
export function FamilyDrawer({members,navigation,onProfile,mobile,cardStyle}){
 const closeRef=useRef(null);
 useEffect(()=>{if(navigation.drawer)closeRef.current?.focus()},[!!navigation.drawer]);
 if(!navigation.drawer)return null;
 return <aside className="family-drawer" role="dialog" aria-modal="true" aria-label="Linked family drawer" onKeyDown={e=>{if(e.key==='Escape')navigation.closeDrawer()}}>
  <header className="section-heading"><div><span className="eyebrow">LINKED FAMILY</span><h2>{scopeName(members,navigation.drawer.scope)}</h2></div><div className="drawer-actions"><Button onClick={navigation.drawerBack}>‹ Back</Button><Button onClick={navigation.drawerForward} disabled={!navigation.canDrawerForward}>Forward ›</Button><Button variant="accent" onClick={navigation.promoteDrawer}>Full canvas ↗</Button><button type="button" ref={closeRef} aria-label="Close linked family drawer" className="button" onClick={navigation.closeDrawer}>×</button></div></header>
  <TreeCanvas cardStyle={cardStyle} title={scopeName(members,navigation.drawer.scope)} total={members.length} projection={navigation.secondary} selected={navigation.drawer.selected} onSelect={id=>navigation.select(id,true)} onPortal={p=>navigation.openPortal(p,{mobile,fromDrawer:true})} onProfile={onProfile}/>
 </aside>;
}
