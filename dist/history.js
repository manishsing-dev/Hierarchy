/* Owner-only history UI. The database enforces permissions and stale-edit checks. */
window.HierarchyHistory = (() => {
  'use strict';
  const fieldNames = {
    name:'Name',role:'Role',birth:'Birth year',death:'Death year',terms:'Family terms',
    location:'Location',bio:'About',connection_color:'Connection color',sort_order:'Order',
    gen:'Generation',spouse_id:'Partner',portrait:'Portrait',id:'Identifier',
  };
  function make(tag, text, cls){
    const el=document.createElement(tag);
    if(text!==undefined)el.textContent=String(text);
    if(cls)el.className=cls;
    return el;
  }
  function formatTime(value){
    const d=new Date(value);
    return Number.isNaN(d.getTime())?'Time unavailable':d.toLocaleString();
  }
  function open({openModal,list,undo,onRestored}){
    if([openModal,list,undo].some(fn=>typeof fn!=='function'))return;
    openModal('Family history','<div id="hierarchyHistory"></div>','history');
    const host=document.getElementById('hierarchyHistory');
    if(!host)return;
    const intro=make('p','Approved family-tree changes appear here from the date this feature was enabled. Only the latest single profile edit can be undone; additions, removals, portraits, and structural changes are kept for review.','modal-note');
    const actions=make('div',undefined,'admin-actions');
    const refreshBtn=make('button','Refresh','subtle-btn');refreshBtn.type='button';
    const moreBtn=make('button','Load older changes','subtle-btn');moreBtn.type='button';moreBtn.hidden=true;
    const status=make('p','', 'modal-note');status.setAttribute('role','status');
    const items=make('div',undefined,'admin-list');
    actions.append(refreshBtn,moreBtn); host.append(intro,actions,status,items);
    let cursor=null, busy=false, rows=[];
    const connected=()=>host.isConnected;
    const setBusy=(value)=>{
      busy=value;refreshBtn.disabled=value;moreBtn.disabled=value;
      for(const button of items.querySelectorAll('button'))button.disabled=value;
    };
    function render(){
      items.replaceChildren();
      if(!rows.length){
        items.append(make('p','No approved changes recorded yet.','modal-note'));
      }
      for(const entry of rows){
        const card=make('article',undefined,'admin-card');
        const header=make('div',undefined,'admin-card-head');
        header.append(make('h3',entry.action||'Family tree updated'));
        header.append(make('small',formatTime(entry.occurred_at),'admin-card-meta'));
        card.append(header);
        const labels=Array.isArray(entry.labels)?entry.labels.filter(Boolean):[];
        if(labels.length)card.append(make('p',labels.join(' · ')));
        card.append(make('p',String(entry.actor||'Administrator or system')+' · '+Number(entry.change_count||0)+' row change(s)','modal-note'));
        if(Array.isArray(entry.changed_fields)&&entry.changed_fields.length){
          card.append(make('p','Fields: '+entry.changed_fields.map(x=>fieldNames[x]||x).join(', '),'modal-note'));
        }
        // Button appears only for the newest revision, and server rechecks it.
        if(entry.can_undo&&/^\d+$/.test(String(entry.id))){
          const button=make('button','Review & undo','subtle-btn');button.type='button';
          button.onclick=async()=>{
            if(busy)return;
            if(!confirm('Undo this latest profile edit? This restores only the changed profile fields for '+(labels[0]||'this member')+'. No members, connections or portraits will be removed.'))return;
            setBusy(true);status.textContent='Restoring profile fields…';
            let fresh;
            try{
              fresh=await undo(String(entry.id));
            }catch(err){
              if(connected()){status.textContent=err?.message||'Undo refused. No changes were made.';setBusy(false);}
              return;
            }
            // The server has committed. Rendering errors after this point must not
            // mislead the user into replaying a completed reversal.
            try{onRestored?.(fresh);}
            catch(err){if(connected())status.textContent='Saved; refresh the tree to see the updated profile.';}
            if(connected()){
              setBusy(false);
              await load(true,'Profile restored. The reversal is part of the history.');
            }
          };
          const group=make('div',undefined,'admin-actions');group.append(button);card.append(group);
        }
        items.append(card);
      }
    }
    async function load(replace,message){
      if(busy||!connected())return;
      setBusy(true);status.textContent='Loading history…';
      try{
        const result=await list(replace?null:cursor,30);
        if(!connected())return;
        const incoming=Array.isArray(result?.entries)?result.entries:[];
        rows=replace?incoming:rows.concat(incoming.map(r=>({...r,can_undo:false})));
        cursor=result?.next_before||null;moreBtn.hidden=!cursor;render();
        status.textContent=message||'';
      }catch(err){
        if(connected())status.textContent=message?message+' History refresh failed. Use Refresh to retry.':err?.message||'Unable to load history.';
      }finally{if(connected())setBusy(false);}
    }
    refreshBtn.onclick=()=>load(true);
    moreBtn.onclick=()=>load(false);
    load(true);
  }
  return {open};
})();
