import {useEffect,useRef,useState} from 'react';
import {Button} from './ui/Button.jsx';
import {Panel} from './ui/Panel.jsx';
import {scopeName,rootScope} from '../domain/familyGraph.js';
export function FamilySidebar({members,navigation,mobile,onClose,preview=true}){
 const [query,setQuery]=useState('');const input=useRef(null),panel=useRef(null);useEffect(()=>{const previous=document.activeElement;input.current?.focus();return()=>{queueMicrotask(()=>{if(previous?.isConnected&&!previous.closest('[inert]'))previous.focus()})}},[]);
 const byId=new Map(members.map(p=>[p.id,p]));
 const entries=[...navigation.primary.portals.values()].flat();
 const matching=members.filter(p=>(p.name+' '+(p.role||'')).toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>a.gen-b.gen||a.name.localeCompare(b.name));
 return <div className="family-nav-overlay" ref={panel} onKeyDown={e=>{if(e.key==='Escape'){onClose();return}if(e.key!=='Tab')return;const nodes=[...panel.current.querySelectorAll('.family-nav-drawer button,.family-nav-drawer input')].filter(el=>!el.disabled&&!el.closest('[hidden]'));if(!nodes.length)return;if(e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===nodes.at(-1)){e.preventDefault();nodes[0].focus()}}}><button className="family-nav-backdrop" aria-hidden="true" tabIndex={-1} onClick={onClose}/><Panel as="aside" className="family-sidebar family-nav-drawer" role="dialog" aria-modal="true" aria-label="Family views">
  <div className="section-heading"><div><span className="eyebrow">CONNECTED TREES</span><h2>Families</h2></div><Button variant="glass" aria-label="Close families" onClick={onClose}>×</Button></div>
  <div className="family-current"><strong>{scopeName(members,navigation.main.scope)}</strong><small>{navigation.primary.visible.size} of {members.length} people · {preview?'fictional preview':'private read-only QA'}</small></div>
  <Button variant="accent" onClick={()=>{navigation.home();onClose()}}>⌂ Main family</Button>
  <Button onClick={()=>{navigation.all();onClose()}}>{navigation.links.length?'⌘ Main canvas':'⌘ All relatives'}</Button>
  <Button onClick={()=>{navigation.superCanvas();onClose()}}>⌘ Super Canvas · all families</Button>
  <Button onClick={()=>{navigation.back();onClose()}} disabled={!navigation.canBack}>‹ Previous tree</Button><Button onClick={()=>{navigation.forward();onClose()}} disabled={!navigation.canForward}>Next tree ›</Button>
  <Button onClick={navigation.setHome} disabled={!navigation.main.scope||navigation.main.scope.overview||!!navigation.main.scope.connection||!!navigation.main.scope.include?.length}>★ Set as main family</Button>
  {navigation.ambiguous&&<p className="muted">Choose your main household from a member profile. Older ambiguous shortcuts won’t hide people.</p>}
  {navigation.main.scope?.linkKey&&!navigation.main.scope.linkKey.startsWith('partner:')&&<Button variant="accent" onClick={()=>{navigation.useLineageMain(navigation.main.scope.linkKey);onClose()}}>★ Make this lineage main</Button>}
  <h3>Open linked family</h3>
  <div className="segmented" role="group" aria-label="Family opening mode">
   <button aria-pressed={mobile||navigation.openMode==='full'} type="button" onClick={()=>navigation.setOpenMode('full')}>Full canvas</button>
   <button aria-pressed={!mobile&&navigation.openMode==='drawer'} type="button" disabled={mobile} onClick={()=>navigation.setOpenMode('drawer')}>Side drawer</button>
  </div>
  <h3>Saved family links</h3>
  {navigation.links.length?navigation.links.map(p=><div className="saved-family-row" key={p.bridge}><Button className="family-option" onClick={()=>{navigation.openPortal(p,{mobile});onClose()}}><span>{p.kind==='partner'?'Family of '+byId.get(p.partner)?.name+' · linked through '+byId.get(p.bridge)?.name:'Parents’ family of '+byId.get(p.bridge)?.name}<small>{p.count} people · shared member</small></span><span>↗</span></Button><Button aria-label="Remove family shortcut" onClick={()=>navigation.forgetLink(p.key)}>×</Button></div>):<p className="muted">Save a family link through a member profile.</p>}
  <h3>Linked branches</h3>
  {entries.length?entries.map(p=><Button key={p.bridge+':'+p.kind} className="family-option" onClick={()=>{navigation.openPortal(p,{mobile});onClose()}}><span>{byId.get(p.bridge)?.name}<small>{p.kind==='parents'?'Parents’ family':p.kind==='partner'?'Partner’s family':'Children’s family'} · {p.count} linked</small></span><span>↗</span></Button>):<p className="muted">Focus a family to find connected branches.</p>}
  <h3>Find or start a family view</h3>
  <label className="screen-reader" htmlFor="family-search">Search names or roles</label>
  <input ref={input} id="family-search" type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search names or roles"/>
  {matching.map(p=><div key={p.id} className="family-person"><button type="button" onClick={()=>{navigation.openFull(rootScope([p.id]),p.id);onClose()}}><strong>{p.name}</strong><small>Gen {p.gen+1} · {p.role||'Member'}</small></button><Button aria-label={'Locate '+p.name} onClick={()=>{navigation.select(p.id);onClose()}}>◎</Button></div>)}
  {!matching.length&&<p className="muted">No matching members.</p>}
 </Panel></div>;
}
