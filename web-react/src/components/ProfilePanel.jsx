import {useEffect,useRef} from 'react';
import {Button} from './ui/Button.jsx';
import {Panel} from './ui/Panel.jsx';
import {colorFor,initials,years} from '../domain/colors.js';
import {ProfileExtras} from './ProfileExtras.jsx';
export function ProfilePanel({person,members,onClose,onLocate,preview=true}){
 const closeRef=useRef(null);
 useEffect(()=>{if(person)closeRef.current?.focus()},[person]);
 if(!person)return null;
 const related=members.filter(p=>p.id!==person.id&&((person.parents||[]).includes(p.id)||(p.parents||[]).includes(person.id)||person.spouse===p.id));
 return <div className="profile-shade" onClick={onClose}>
  <Panel className="profile-panel" role="dialog" aria-modal="true" aria-label={'Profile for '+person.name} onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape')onClose()}}>
   <div className="section-heading"><h2>Member profile</h2><button className="button" ref={closeRef} onClick={onClose} aria-label="Close profile">×</button></div>
   <header className="profile-portrait" style={{'--card-tint':colorFor(person.id)}}>{initials(person.name)}</header>
   <h2>{person.name}</h2><p className="muted">{person.role||'Member'} · Generation {person.gen+1} {years(person)}</p>
   <h3>Recorded relatives</h3>{related.map(p=><Button key={p.id} className="family-option" onClick={()=>onLocate(p.id)}>{p.name} ↗</Button>)}
   {preview&&<ProfileExtras key={person.id} person={person}/>}
   <p className="muted">{preview?'Read-only migration preview. Editing, authentication and uploads remain in the live original.':'Private read-only test. Editing and uploads remain in the live original.'}</p>
  </Panel>
 </div>;
}
