import {colorFor,years,cardVariant} from '../domain/colors.js';
import {Button} from './ui/Button.jsx';
import {CardIcon} from './ui/CardIcon.jsx';
// The photo is never used as a surface for text or action overlays.
export function MemberCard({person,box,selected,portals=[],onSelect,onPortal,onProfile,highlighted=false,muted=false,onLinkParents}){
 const tone=cardVariant(person);
 const photo=typeof person.photoUrl==='string'&&/^https:\/\/[^\s"'()<>\\]+$/i.test(person.photoUrl)?person.photoUrl:null;
 return <article data-variant={tone} className={'member-card'+(selected?' is-selected':'')+(portals.length?' is-linked':'')+(highlighted?' super-connected':'')+(muted?' super-muted':'')} style={{left:box.x,top:box.y,width:box.w,height:box.h,'--card-tint':colorFor(person.id)}} data-person={person.id}>
  <div className={'member-card__media'+(photo?' has-photo':'')}>
   {photo?<img src={photo} alt="" loading="lazy" referrerPolicy="no-referrer"/>:<CardIcon name="person" className="portrait-empty"/>}
  </div>
  <button type="button" className="member-card__hit" aria-label={person.name+', '+(person.role||'Member')} aria-pressed={selected} onClick={()=>onSelect(person.id)}/>
  <div className="member-card__info">
   <div className="member-card__caption">
    <div><strong>{person.name}</strong><small>{person.role||'Member'}</small>{years(person)&&<small>{years(person)}</small>}</div>
    {tone==='memorial'&&<span className="member-card__memorial">In memory</span>}
   </div>
   <div className="member-card__tools"><Button className="member-card__open" aria-label={'View profile '+person.name} onClick={()=>onProfile(person.id)}><CardIcon name="profile"/>Profile</Button><Button className="member-card__open" aria-label={'Focus '+person.name} onClick={()=>onSelect(person.id)}><CardIcon name="focus"/>Focus</Button></div>
   {onLinkParents&&<button type="button" className="portal-badge" onClick={()=>onLinkParents(person.id)}><span>Parents’ family</span><strong><CardIcon name="link"/> Link family</strong></button>}
   {portals.length>0&&<div className="member-card__portals">{portals.map(portal=><button key={portal.kind} type="button" className="portal-badge" aria-label={'Open '+(portal.kind==='parents'?'parents’ family':portal.kind==='partner'?'partner’s family':'children’s family')+' of '+person.name} onClick={()=>onPortal(portal)}>
    <span>{portal.kind==='parents'?'Parents’ family':portal.kind==='partner'?'Partner’s family':'Children’s family'}</span><strong><CardIcon name="link"/> {portal.count} linked</strong>
   </button>)}</div>}
  </div>
 </article>;
}
