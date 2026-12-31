'use strict';
window.HierarchyPartnerships=(()=>{
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function open({openModal,person,members,isOwner,list,end,link,onChanged,onToast}){
   const partner=members.find(m=>m.id===person.spouse),$=id=>document.getElementById(id);
   const missing=partner?members.flatMap(child=>{
     const parents=child.parents||[];
     if(parents.length!==1)return [];
     if(parents[0]===person.id&&child.id!==partner.id)return [{child,parent:partner}];
     if(parents[0]===partner.id&&child.id!==person.id)return [{child,parent:person}];
     return [];
   }):[];
   openModal('Partnerships · '+person.name,'<p class="modal-note">Current and former partners are separate from parent–child connections. A divorce or separation does not remove a parent from their children.</p>'+
    (partner?'<div class="settings-row"><div><h3>Current partner</h3><p>'+esc(partner.name)+'</p></div></div>':'<p class="modal-note">No current partner.</p>')+
    (isOwner&&partner?'<form id="endPartnershipForm" class="form-grid"><div class="form-field"><label for="endPartnershipStatus">End partnership</label><select id="endPartnershipStatus"><option value="divorced">Divorced</option><option value="separated">Separated</option></select></div><div class="form-field"><label for="endPartnershipDate">Date (optional)</label><input id="endPartnershipDate" type="date" min="1000-01-01" max="2100-12-31"></div><div class="form-actions wide"><button id="endPartnershipBtn" class="subtle-btn danger" type="submit">Review &amp; end partnership</button></div></form>':'')+
    (isOwner&&missing.length?'<h3>Review shared children</h3><p class="modal-note">One parent is already linked. Add the other only if that relationship is correct.</p>'+missing.map(({child,parent},i)=>'<div class="settings-row"><div><h3>'+esc(child.name)+'</h3><p>Link '+esc(parent.name)+' as second parent?</p></div><button class="subtle-btn" type="button" data-coparent-index="'+i+'">Confirm</button></div>').join(''):'')+
    '<h3>Former partners</h3><div id="formerPartnerships" role="status" class="modal-note">Loading…</div>','partnerships');
   const host=$('formerPartnerships');const visible=()=>host.isConnected&&!$('modal')?.hidden;
   list(person.id).then(rows=>{if(!visible())return;host.innerHTML=rows.length?rows.map(r=>{const id=r.member_a===person.id?r.member_b:r.member_a,other=members.find(m=>m.id===id);return '<div class="settings-row"><div><h3>'+esc(other?.name||'Family member')+'</h3><p>'+esc(r.status==='divorced'?'Divorced':'Separated')+' · '+esc(r.ended_on||'Date not recorded')+'</p></div><button class="subtle-btn" type="button" data-jump="'+esc(id)+'">View</button></div>'}).join(''):'No former partnership recorded.'}).catch(err=>{if(visible())host.textContent=err.message||'Unable to load partnership history.';});
   if(isOwner&&partner){
     $('endPartnershipForm').onsubmit=async e=>{e.preventDefault();const status=$('endPartnershipStatus').value,date=$('endPartnershipDate').value||null,btn=$('endPartnershipBtn');
       if(!confirm('Mark '+person.name+' and '+partner.name+' as '+status+'? All children and parent links will remain.'))return;
       btn.disabled=true;try{const fresh=await end(person.id,partner.id,status,date);onChanged(fresh);onToast?.('Former partnership recorded. Children are unchanged.')}catch(err){if(visible())btn.disabled=false;onToast?.(err.message||'Could not update partnership')}};
     $('modalBody').querySelectorAll('[data-coparent-index]').forEach(btn=>btn.onclick=async()=>{const {child,parent}=missing[Number(btn.dataset.coparentIndex)];
       if(!confirm('Confirm '+parent.name+' is a parent of '+child.name+'?'))return;btn.disabled=true;try{const fresh=await link(child.id,parent.id);onChanged(fresh);onToast?.('Both parents are now connected.')}catch(err){if(visible())btn.disabled=false;onToast?.(err.message||'Could not link parent')}});
   }
 }
 return {open};
})();
