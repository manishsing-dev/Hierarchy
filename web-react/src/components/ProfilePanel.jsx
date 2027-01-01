import {useEffect,useRef} from 'react';
import {Button} from './ui/Button.jsx';
import {Panel} from './ui/Panel.jsx';
import {colorFor,initials,years} from '../domain/colors.js';
import {parentFamilyLink,partnerHomeForLink,partnerFamilyLink} from '../domain/familyGraph.js';
import {ProfileExtras} from './ProfileExtras.jsx';
export function ProfilePanel({person,members,onClose,onLocate,preview=true,onSaveLink,onForgetLink,onUseMain,onUseLineage,linked=false,partnerLinked=false}){
 const closeRef=useRef(null);
 useEffect(()=>{if(person)closeRef.current?.focus()},[person]);
 if(!person)return null;
 const link=parentFamilyLink(members,person.id),main=partnerHomeForLink(members,person.id),partnerLink=partnerFamilyLink(members,person.id);
 const related=members.filter(p=>p.id!==person.id&&((person.parents||[]).includes(p.id)||(p.parents||[]).includes(person.id)||person.spouse===p.id));
 return <div className="profile-shade" onClick={onClose}>
  <Panel className="profile-panel" role="dialog" aria-modal="true" aria-label={'Profile for '+person.name} onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape')onClose()}}>
   <div className="section-heading"><h2>Member profile</h2><button className="button" ref={closeRef} onClick={onClose} aria-label="Close profile">×</button></div>
   <header className="profile-portrait" style={{'--card-tint':colorFor(person.id)}}>{initials(person.name)}</header>
   <h2>{person.name}</h2><p className="muted">{person.role||'Member'} · Generation {person.gen+1} {years(person)}</p>
   <h3>Recorded relatives</h3>{related.map(p=><Button key={p.id} className="family-option" onClick={()=>onLocate(p.id)}>{p.name} ↗</Button>)}
   <Button onClick={()=>onUseMain(person.id)}>⌂ Use household as main family</Button>
   {(person.parents||[]).map(id=>members.find(p=>p.id===id)).filter(Boolean).map(parent=><Button key={parent.id} onClick={()=>onUseLineage(parent.id,person.id)}>⌂ {parent.name}’s family as main</Button>)}
   {partnerLink&&<section className="linked-family-preview"><h3>Link partner’s family</h3><strong>Family of {members.find(p=>p.id===partnerLink.partner)?.name}</strong><p className="muted">Shared couple remains visible; the partner’s relatives and confirmed shared children continue separately.</p><Button variant="accent" onClick={()=>onSaveLink(partnerLink.key,false)}>{partnerLinked?'Open partner family':'Link partner family'}</Button>{partnerLinked&&<Button onClick={()=>onForgetLink(partnerLink.key)}>Remove partner shortcut only</Button>}</section>}
   {link&&<section className="linked-family-preview"><h3>Link a family</h3><strong>Parents’ family of {person.name}</strong><p className="muted">Separate canvas, {link.count} people. No records are duplicated or changed. Session-only shortcut.</p><Button variant="accent" onClick={()=>onSaveLink(person.id,false)}>{linked?'Open linked family':'Save and open linked family'}</Button>{main.length>0&&<Button onClick={()=>onSaveLink(person.id,true)}>Save link and set partner’s family as main</Button>}{linked&&<Button onClick={()=>onForgetLink(person.id)}>Remove shortcut only</Button>}</section>}
   {preview&&<ProfileExtras key={person.id} person={person}/>}
   <p className="muted">{preview?'Read-only migration preview. Editing, authentication and uploads remain in the live original.':'Private read-only test. Editing and uploads remain in the live original.'}</p>
  </Panel>
 </div>;
}
