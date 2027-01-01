import {useEffect,useRef,useState} from 'react';
import {colorFor,years,cardVariant} from '../domain/colors.js';
import {Button} from './ui/Button.jsx';
import {CardIcon} from './ui/CardIcon.jsx';
// The photo is never used as a surface for text or action overlays.
export function MemberCard({person,box,selected,portals=[],onSelect,onPortal,onProfile,highlighted=false,muted=false,onLinkParents,cardStyle='gallery'}){
 const tone=cardVariant(person),album=cardStyle==='album',hasLinks=!!onLinkParents||portals.length>0;
 const linksRef=useRef(null),[focusLinks,setFocusLinks]=useState(false);
 useEffect(()=>{if(focusLinks&&selected&&album){linksRef.current?.querySelector('button')?.focus();setFocusLinks(false)}else if(focusLinks&&!album)setFocusLinks(false)},[focusLinks,selected,album]);
 const photo=typeof person.photoUrl==='string'&&/^https:\/\/[^\s"'()<>\\]+$/i.test(person.photoUrl)?person.photoUrl:null;
 return <article data-variant={tone} className={'member-card'+(selected?' is-selected':'')+(portals.length?' is-linked':'')+(highlighted?' super-connected':'')+(muted?' super-muted':'')} style={{left:box.x,top:box.y,width:box.w,height:box.h,'--card-tint':colorFor(person.id)}} data-person={person.id}>
  <div className={'member-card__media'+(photo?' has-photo':'')}>
   {photo?<img src={photo} alt="" loading="lazy" referrerPolicy="no-referrer"/>:<CardIcon name="person" className="portrait-empty"/>}
  </div>
  <button type="button" className="member-card__hit" aria-label={person.name+', '+(person.role||'Member')} aria-pressed={selected} onClick={()=>onSelect(person.id)}/>
  <div className="member-card__info">
   <div className="member-card__caption">
    <div><strong title={person.name}>{person.name}</strong><small>{person.role||'Member'}</small>{years(person)&&<small>{years(person)}</small>}</div>
    {tone==='memorial'&&<span className="member-card__memorial">In memory</span>}
   </div>
   <div className="member-card__tools"><Button className="member-card__open" aria-label={'View profile '+person.name} onClick={()=>onProfile(person.id)}><CardIcon name="profile"/><span>Profile</span></Button><Button className="member-card__open" aria-label={'Focus '+person.name} onClick={()=>onSelect(person.id)}><CardIcon name="focus"/><span>Focus</span></Button>{album&&hasLinks&&<Button className="member-card__open album-link-trigger" aria-label={'Linked families of '+person.name} aria-expanded={selected} onClick={()=>{setFocusLinks(true);onSelect(person.id)}}><CardIcon name="link"/></Button>}</div>
   {hasLinks&&(!album||selected)&&<div ref={linksRef} className="member-card__portals">
   {onLinkParents&&<button type="button" className="portal-badge" onClick={()=>onLinkParents(person.id)}><span>Parents’ family</span><strong><CardIcon name="link"/> Link family</strong></button>}
   {portals.map(portal=><button key={portal.kind} type="button" className="portal-badge" aria-label={'Open '+(portal.kind==='parents'?'parents’ family':portal.kind==='partner'?'partner’s family':'children’s family')+' of '+person.name} onClick={()=>onPortal(portal)}>
    <span>{portal.kind==='parents'?'Parents’ family':portal.kind==='partner'?'Partner’s family':'Children’s family'}</span><strong><CardIcon name="link"/> {portal.count} linked</strong>
   </button>)}
   </div>}
  </div>
 </article>;
}
