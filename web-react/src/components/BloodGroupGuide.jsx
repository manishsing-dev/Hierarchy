import {useState} from 'react';
import {BLOOD_GROUPS,theoreticalDonorTypes,theoreticalRecipientTypes} from '../domain/bloodGroups.js';
import {Panel} from './ui/Panel.jsx';
import {Badge} from './ui/Badge.jsx';
import {Button} from './ui/Button.jsx';
export function BloodGroupGuide({onClose}){
 const [type,setType]=useState('');
 return <div className="profile-shade" onClick={onClose}>
  <Panel className="profile-panel" role="dialog" aria-modal="true" aria-label="Blood group information" onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape')onClose()}}>
   <div className="section-heading"><div><span className="eyebrow">FAMILY HEALTH · EDUCATIONAL GUIDE</span><h2>Red-cell blood groups</h2></div><Button aria-label="Close blood group guide" onClick={onClose}>×</Button></div>
   <p className="muted">Informational ABO/Rh compatibility only. This does not determine who is eligible to donate, whether a specific donor is safe, or whether blood can be used for a recipient.</p>
   <label htmlFor="blood-type">Choose an example blood group</label><select id="blood-type" value={type} onChange={e=>setType(e.target.value)}><option value="">Unknown / not entered</option>{BLOOD_GROUPS.map(group=><option key={group}>{group}</option>)}</select>
   {type?<><h3>Generally compatible red-cell donor types</h3><div className="blood-tags">{theoreticalDonorTypes(type).map(g=><Badge key={g} tone="accent">{g}</Badge>)}</div><h3>Generally compatible recipient types</h3><div className="blood-tags">{theoreticalRecipientTypes(type).map(g=><Badge key={g}>{g}</Badge>)}</div></>:<p className="muted">No comparison is made for unknown types.</p>}
   <p role="note" className="medical-note"><strong>Use a licensed blood bank or hospital.</strong> Lab typing, antibody screening, crossmatch and donor eligibility are required. Directed donations from relatives may be discouraged; this guide cannot clear or recommend a person to donate. In an emergency, contact medical services, not a family matching list.</p>
   <p className="muted">Reference: <a href="https://www.redcrossblood.org/donate-blood/blood-types.html" target="_blank" rel="noreferrer">American Red Cross</a> · <a href="https://www.nhsbt.nhs.uk/what-we-do/blood-services/blood-transfusion/transfusion-faqs/" target="_blank" rel="noreferrer">NHS Blood and Transplant</a>.</p>
  </Panel>
 </div>;
}
