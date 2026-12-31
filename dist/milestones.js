'use strict';
(() => {
 const kinds={birthday:'Birthday',anniversary:'Anniversary',memorial:'Remembrance',milestone:'Milestone'};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const isoDay=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 function nextDate(event,today=isoDay()){
   const date=String(event.event_date||'');
   if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
   if(!event.repeats_annual)return date>=today?date:null;
   const [original,m,d]=date.split('-').map(Number);
   for(let y=Math.max(original,Number(today.slice(0,4)));y<=2100;y++){
     const trial=new Date(Date.UTC(y,m-1,d));
     if(trial.getUTCMonth()!==m-1||trial.getUTCDate()!==d)continue;
     const result=trial.toISOString().slice(0,10);if(result>=today)return result;
   }
   return null;
 }
 function sortEvents(events,today=isoDay()){
   return [...events].sort((a,b)=>{
     const aNext=nextDate(a,today),bNext=nextDate(b,today);
     if(aNext&&bNext)return aNext.localeCompare(bNext)||String(a.title).localeCompare(String(b.title));
     if(aNext)return -1;if(bNext)return 1;
     return String(b.event_date).localeCompare(String(a.event_date));
   });
 }
 function formatDate(date){return new Intl.DateTimeFormat(undefined,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'))}
 function open({openModal,members,isOwner,list,save,remove,onToast}){
   let events=[],total=0,active=true;const $=id=>document.getElementById(id);
   openModal('Family milestones','<div id="milestonesPanel"><p class="modal-note">Private family dates, birthdays and anniversaries. Choose exact dates; nothing is guessed.</p><div id="milestoneFormHost"></div><div id="milestoneSummary" class="modal-note" role="status">Loading…</div><div id="milestoneList"></div></div>','milestones');
   const host=$('milestonesPanel');
   function visible(){return active&&host?.isConnected&&$('milestonesPanel')===host&&!$('modal')?.hidden}
   function form(event=null){
     if(!isOwner||!visible())return;
     $('milestoneFormHost').innerHTML='<form id="milestoneForm" class="form-grid"><div class="form-field wide"><label for="milestoneMember">Family member</label><select id="milestoneMember" required>'+members.map(m=>'<option value="'+esc(m.id)+'" '+(event?.member_id===m.id?'selected':'')+'>'+esc(m.name)+'</option>').join('')+'</select></div><div class="form-field"><label for="milestoneKind">Type</label><select id="milestoneKind">'+Object.entries(kinds).map(([k,v])=>'<option value="'+k+'" '+(event?.kind===k?'selected':'')+'>'+v+'</option>').join('')+'</select></div><div class="form-field"><label for="milestoneDate">Exact date</label><input id="milestoneDate" required type="date" min="1000-01-01" max="2100-12-31" value="'+esc(event?.event_date||'')+'"></div><div class="form-field wide"><label for="milestoneTitle">Label</label><input id="milestoneTitle" required maxlength="100" placeholder="e.g. Wedding anniversary" value="'+esc(event?.title||'')+'"></div><label class="form-field wide"><input id="milestoneAnnual" type="checkbox" '+(event?.repeats_annual||!event?'checked':'')+'> Repeat annually</label><div class="form-actions wide">'+(event?'<button id="milestoneCancel" class="subtle-btn" type="button">Cancel edit</button>':'')+'<button class="primary" id="milestoneSaveBtn" type="submit">'+(event?'Update date':'Add milestone')+'</button></div></form>';
     if(!members.length){$('milestoneFormHost').innerHTML='<p class="modal-note">Add a family member first.</p>';return}
     if(event)$('milestoneCancel').onclick=()=>form();
     $('milestoneForm').onsubmit=async e=>{
       e.preventDefault();const btn=$('milestoneSaveBtn');btn.disabled=true;
       try{const saved=await save({id:event?.id,member_id:$('milestoneMember').value,kind:$('milestoneKind').value,title:$('milestoneTitle').value.trim(),event_date:$('milestoneDate').value,repeats_annual:$('milestoneAnnual').checked});
         if(!visible())return;if(!event)total++;events=[...events.filter(x=>x.id!==saved.id),saved];form();render();onToast?.('Milestone saved');
       }catch(error){if(visible()){btn.disabled=false;onToast?.(error.message||'Could not save milestone')}}
     };
   }
   function render(){
     if(!visible())return;const ordered=sortEvents(events);
     $('milestoneSummary').textContent=events.length?total+' dates'+(total>events.length?' · displaying '+events.length:'')+' · upcoming first':'No family dates recorded yet.';
     $('milestoneList').innerHTML=ordered.map(event=>{const person=members.find(m=>m.id===event.member_id),next=nextDate(event);return '<div class="settings-row"><div><h3>'+esc(event.title)+'</h3><p>'+esc(person?.name||'Member')+' · '+esc(kinds[event.kind]||'Milestone')+' · '+esc(formatDate(event.event_date))+(event.repeats_annual?' · annual':'')+'</p><p>'+esc(next?'Next: '+formatDate(next):'Past event')+'</p></div>'+(isOwner?'<div><button class="subtle-btn" data-milestone-edit="'+esc(event.id)+'" type="button">Edit</button><button class="subtle-btn danger" data-milestone-delete="'+esc(event.id)+'" type="button">Remove</button></div>':'')+'</div>'}).join('');
     if(isOwner){$('milestoneList').querySelectorAll('[data-milestone-edit]').forEach(b=>b.onclick=()=>form(events.find(x=>x.id===b.dataset.milestoneEdit)));$('milestoneList').querySelectorAll('[data-milestone-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Remove this milestone? This does not remove the family member.'))return;b.disabled=true;try{await remove(b.dataset.milestoneDelete);if(!visible())return;events=events.filter(x=>x.id!==b.dataset.milestoneDelete);total--;form();render();onToast?.('Milestone removed')}catch(error){if(visible()){b.disabled=false;onToast?.(error.message||'Could not remove milestone')}}});}
   }
   list().then(result=>{if(!visible())return;events=result.events||[];total=result.total??events.length;form();render()}).catch(error=>{if(visible())$('milestoneSummary').textContent=error.message||'Unable to load family dates.'});
 }
 const api={open,nextDate,sortEvents};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else window.HierarchyMilestones=api;
})();
