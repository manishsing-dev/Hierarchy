import {useState} from 'react';
import {BLOOD_GROUPS} from '../domain/bloodGroups.js';
import {parse,impossibleOrder} from '../domain/lifeDates.js';
import {Button} from './ui/Button.jsx';
const blank={preferredName:'',occupation:'',email:'',mobile:'',bloodGroup:'',shareBloodGroup:false,birth:'',death:''};
export function ProfileExtras({person}){
 const [editing,setEditing]=useState(false);
 const [draft,setDraft]=useState({...blank});
 function update(e){const {name,type,value,checked}=e.target;setDraft(p=>({...p,[name]:type==='checkbox'?checked:value}))}
 return <section className="profile-extras">
  <div className="section-heading"><h3>Optional profile details</h3><Button onClick={()=>setEditing(v=>!v)}>{editing?'Close':'Preview fields'}</Button></div>
  {editing?<form className="profile-extras__form" onSubmit={e=>{e.preventDefault();setEditing(false);setDraft({...blank})}}>
   <p className="muted">Fictional design preview. Please do not enter real contact or health details. Nothing is saved or transmitted.</p>
   <label>Date of birth (date or year)<input name="birth" placeholder="YYYY-MM-DD or YYYY" maxLength={10} value={draft.birth} onChange={update}/></label>
   <label>Death date / year (optional)<input name="death" placeholder="YYYY-MM-DD or YYYY" maxLength={10} value={draft.death} onChange={update}/></label>
   {(!parse(draft.birth).valid||!parse(draft.death).valid||impossibleOrder(draft.birth,draft.death))&&<p role="alert" className="medical-note">Check both dates and their chronological order.</p>}
   <label>Preferred name<input name="preferredName" value={draft.preferredName} maxLength={80} onChange={update}/></label>
   <label>Occupation<input name="occupation" value={draft.occupation} maxLength={100} onChange={update}/></label>
   <label>Contact email (private by default)<input name="email" type="email" value={draft.email} onChange={update}/></label>
   <label>Mobile number (private by default)<input name="mobile" type="tel" value={draft.mobile} onChange={update}/></label>
   <label>Blood group (optional)<select name="bloodGroup" value={draft.bloodGroup} onChange={update}><option value="">Unknown / not entered</option>{BLOOD_GROUPS.map(group=><option key={group}>{group}</option>)}</select></label>
   <label className="share-check"><input name="shareBloodGroup" type="checkbox" checked={draft.shareBloodGroup} disabled={!draft.bloodGroup} onChange={update}/> Share blood group with authorized family members only, with consent.</label>
   <button className="button button--accent" type="submit">Finish preview (discard)</button>
  </form>:<p className="muted">Preferred name, occupation, contact email, mobile number and blood group. No additional fields in the live database yet.</p>}
 </section>;
}
