'use strict';
let route=[],step=0;
function pathBetween(a,b){
 const edges=new Map(members.map(p=>[p.id,[]]));
 for(const [p,q,type] of pairs()){
  const partner=type==='Partners';
  edges.get(p.id).push([q.id,partner?'Partner':'Child']);
  edges.get(q.id).push([p.id,partner?'Partner':'Parent']);
 }
 const queue=[[{id:a,via:'Start'}]],seen=new Set([a]);
 for(const path of queue){
  const from=path.at(-1).id;
  if(from===b)return path;
  for(const [id,via] of edges.get(from)||[])if(!seen.has(id)){
   seen.add(id);queue.push([...path,{id,via}]);
  }
 }
 return b===null?queue.at(-1):[];
}
function routeEdge(a,b){
 return route.some((q,i)=>i&&((q.id===a&&route[i-1].id===b)||(q.id===b&&route[i-1].id===a)));
}
function choosePath(){
 const a=route[0]?.id||selected;
 const b=route.at(-1)?.id||pathBetween(a,null)?.at(-1)?.id||a;
 function field(label,id,value){return '<div class="form-field"><label for="'+id+'">'+label+'</label><select id="'+id+'">'+members.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===value?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></div>'}
 openModal('Trace a connection','<div class="pathFields">'+field('From','fromPerson',a)+field('To','toPerson',b)+'</div><div id="pathPreview" aria-live="polite"></div><button class="primary" id="traceNow">Show on tree</button>','path');
 let result;
 function preview(){
  result=pathBetween($('fromPerson').value,$('toPerson').value);
  $('traceNow').disabled=result.length<2;
  $('pathPreview').innerHTML=result.length<2?'<p class="modal-note">'+(result.length?'Choose two different people.':'No recorded connection yet. Add a parent or partner in Edit profile.')+'</p>':result.map(({id,via})=>'<div class="hop">'+avatar(get(id))+'<strong>'+esc(get(id).name)+'</strong><small>'+via+'</small></div>').join('');
 }
 $('fromPerson').onchange=$('toPerson').onchange=preview;preview();
 $('traceNow').onclick=()=>{closeModal();route=result;step=0;showStep(true)};
}
function showStep(overview=false){
 const current=route[step];if(!current)return;
 selected=current.id;profileTab='Details';
 $('trip').hidden=false;$('pickerOpen').hidden=true;
 $('trip').innerHTML='<button id="backHop" aria-label="Previous relative" '+(step===0?'disabled':'')+'>‹</button><button id="overview" title="Fit connection">'+avatar(get(selected))+'<span><small>'+ (step+1)+' / '+route.length+' · '+current.via+'</small><strong>'+esc(get(selected).name)+'</strong></span></button><button id="nextHop" aria-label="Next relative" '+(step===route.length-1?'disabled':'')+'>›</button><button id="endTrip" aria-label="Exit path">×</button>';
 $('backHop').onclick=()=>{step--;showStep()};$('nextHop').onclick=()=>{step++;showStep()};$('overview').onclick=()=>showStep(true);$('endTrip').onclick=()=>endPath(true);
 for(const el of document.querySelectorAll('.node')){
  const id=el.dataset.node;
  el.classList.toggle('dimmed',!route.some(q=>q.id===id));
  el.classList.toggle('selected',id===selected);el.querySelector('.node-dot')?.remove();
  if(id===selected)el.insertAdjacentHTML('afterbegin','<i class="node-dot"></i>');
 }
 renderInspector();prepareConnections();updateTransform();
 const v=$('viewport'),pts=(overview?route:[current]).map(q=>positions[q.id]);
 const l=Math.min(...pts.map(p=>p.x)),r=Math.max(...pts.map(p=>p.x+p.w)),t=Math.min(...pts.map(p=>p.y)),b=Math.max(...pts.map(p=>p.y+p.h));
 const s=Math.min(overview?1.1:1.38,(v.clientWidth-32)/(r-l),(v.clientHeight-48)/(b-t));
 cameraTo((v.clientWidth-(l+r)*s)/2,(v.clientHeight-20-(t+b)*s)/2,s);
}
function endPath(reset=false){
 if(!route.length)return;
 route=[];$('trip').hidden=true;$('pickerOpen').hidden=false;
 document.querySelectorAll('.dimmed').forEach(el=>el.classList.remove('dimmed'));
 prepareConnections();updateTransform();if(reset)initialFit();
}
document.getElementById('trace').onclick=choosePath;
document.addEventListener('keydown',e=>{if(!route.length||!$('modal').hidden||!$('picker').hidden)return;if(e.key==='Escape')endPath(true);if(e.key==='ArrowLeft')$('backHop').click();if(e.key==='ArrowRight')$('nextHop').click()});
const expandControl=document.getElementById('expandTree');
function immersive(enable){
 document.body.classList.toggle('immersive',enable);
 expandControl.title=enable?'Restore layout':'Expand tree';
 expandControl.setAttribute('aria-label',expandControl.title);
 expandControl.textContent=enable?'×':'⛶';
 if(view==='tree')route.length?showStep(true):initialFit();
}
expandControl.onclick=()=>immersive(!document.body.classList.contains('immersive'));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('immersive')&&$('modal').hidden&&$('picker').hidden)immersive(false)});
