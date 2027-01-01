import {colorFor,initials,years,cardVariant} from '../domain/colors.js';
import {Button} from './ui/Button.jsx';
// One reusable React card for every canvas. Each projection points to the same person ID.
export function MemberCard({person,box,selected,portals=[],onSelect,onPortal,onProfile}){
 const tone=cardVariant(person);
 const photo=typeof person.photoUrl==='string'&&/^https:\/\/[^\s"'()<>\\]+$/i.test(person.photoUrl)?person.photoUrl:null;
 return <article data-variant={tone} className={'member-card'+(selected?' is-selected':'')+(portals.length?' is-linked':'')} style={{left:box.x,top:box.y,width:box.w,height:box.h,'--card-tint':colorFor(person.id)}} data-person={person.id}>
  <div className="member-card__media">
   {photo?<img src={photo} alt="" loading="lazy" referrerPolicy="no-referrer"/>:<span aria-hidden="true">{initials(person.name)}</span>}
  </div>
  <button type="button" className="member-card__hit" aria-label={person.name+', '+(person.role||'Member')} aria-pressed={selected} onClick={()=>onSelect(person.id)}/>
  {portals.length>0&&<div className="member-card__portals">{portals.map(portal=>
   <button key={portal.kind} type="button" className="portal-badge" aria-label={'Open '+(portal.kind==='parents'?'parents’ family':'other family')+' of '+person.name} onClick={()=>onPortal(portal)}>
    <span>{portal.kind==='parents'?'Parents’ family':'Other family'}</span><strong>↗ {portal.count} linked</strong>
   </button>)}</div>}
  {tone==='memorial'&&<span className="member-card__memorial">In memory</span>}
  <div className="member-card__caption"><div><strong>{person.name}</strong><small>{years(person)||person.role||'Member'}</small></div><Button variant="glass" className="member-card__open" aria-label={'View profile '+person.name} onClick={()=>onProfile(person.id)}>↗</Button></div>
 </article>;
}
