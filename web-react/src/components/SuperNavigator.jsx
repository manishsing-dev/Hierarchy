import {useMemo,useState} from 'react';
import {Button} from './ui/Button.jsx';
export function SuperNavigator({members,selected,onClose,onExit,onFit,onSelect,onGeneration}){
 const [query,setQuery]=useState('');
 const generations=useMemo(()=>[...new Set(members.map(p=>p.gen))].sort((a,b)=>a-b),[members]);
 const matches=useMemo(()=>members.filter(p=>((p.name||'')+' '+(p.role||'')).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  .sort((a,b)=>a.gen-b.gen||String(a.name).localeCompare(String(b.name))||String(a.id).localeCompare(String(b.id))),[members,query]);
 return <aside className="super-explorer" aria-label="Super Canvas navigator">
  <header><div><small>COMPLETE FAMILY</small><h3>Explore tree</h3></div><Button aria-label="Hide tree navigator" onClick={onClose}>×</Button></header>
  <p className="muted">{members.length} people · {generations.length} generations</p>
  <div className="super-explorer-actions"><Button onClick={onFit}>⌗ Fit all</Button><Button onClick={onExit}>⌂ Exit overview</Button></div>
  <h4>Jump to generation</h4>
  <div className="super-explorer-actions">{generations.map(g=><Button key={g} onClick={()=>onGeneration(g)}>Gen {g+1}</Button>)}</div>
  <label htmlFor="super-explorer-search">Find a member</label><input id="super-explorer-search" type="search" value={query} placeholder="Name or role" onChange={e=>setQuery(e.target.value)}/>
  <p className="muted" aria-live="polite">{matches.length} of {members.length} people</p>
  <div className="super-explorer-members">{matches.map(p=><button key={p.id} type="button" aria-current={selected===p.id?'true':'false'} onClick={()=>onSelect(p.id)}><span><strong>{p.name}</strong><small>Gen {p.gen+1} · {p.role||'Member'}</small></span><span aria-hidden="true">◎</span></button>)}</div>
  {!matches.length&&<p className="muted">No matching people.</p>}
 </aside>;
}
