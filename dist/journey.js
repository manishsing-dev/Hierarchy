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
const traceRates=[0.5,0.75,1,1.25,1.5,2];
const rateKey='hierarchy.trace.speed';
let traceSpeed=1;
try{const saved=Number(localStorage.getItem(rateKey));if(traceRates.includes(saved))traceSpeed=saved}catch{}
function speedControls(){
 return '<div class="speedRow" role="group" aria-label="Trace speed">'+traceRates.map(rate=>'<button type="button" data-rate="'+rate+'" aria-label="Trace speed '+rate+' times" aria-pressed="'+(rate===traceSpeed)+'">'+rate+'×</button>').join('')+'</div>';
}
function changeRate(rate){
 if(!traceRates.includes(rate))return;
 traceSpeed=rate;
 try{localStorage.setItem(rateKey,String(rate))}catch{}
 for(const btn of document.querySelectorAll('[data-rate]'))btn.setAttribute('aria-pressed',String(Number(btn.dataset.rate)===rate));
}
function advanceTrace(delta,rate){
 return Math.min(64,Math.max(0,delta))*rate;
}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-rate]');
 if(button)changeRate(Number(button.dataset.rate));
});
function choosePath(){
 if(members.length<2){toast('Add at least two people to trace a connection.');return}
 const a=route[0]?.id||selected||members[0].id;
 const b=route.at(-1)?.id||pathBetween(a,null)?.at(-1)?.id||a;
 function field(label,id,value){return '<div class="form-field"><label for="'+id+'">'+label+'</label><select id="'+id+'">'+members.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===value?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></div>'}
 openModal('Trace a connection','<div class="pathFields">'+field('From','fromPerson',a)+field('To','toPerson',b)+'</div><div id="pathPreview" aria-live="polite"></div>'+ (reduceMotion.matches?'':'<div class="speedLabel">Trace speed</div>'+speedControls())+'<button class="primary" id="traceNow">'+(reduceMotion.matches?'Show path':'Animate path')+'</button>','path');
 let result,crossesBoundary=false;
 function preview(){
  result=pathBetween($('fromPerson').value,$('toPerson').value);
  $('traceNow').disabled=result.length<2;
  const visible=HierarchyFamilyViews.describe(members,familyScope,savedFamilyLinks,familyMainAnchors,familyMainLineage).visible;
  crossesBoundary=savedFamilyLinks.length>0&&result.some(q=>!visible.has(q.id));
  $('traceNow').textContent=crossesBoundary?'Open destination family':reduceMotion.matches?'Show path':'Animate path';
  $('pathPreview').innerHTML=result.length<2?'<p class="modal-note">'+(result.length?'Choose two different people.':'No recorded connection yet. Add a parent or partner in Edit profile.')+'</p>':'<div class="kinTitle">'+esc(describePath(result))+'</div>'+result.map(({id,via})=>'<div class="hop">'+avatar(get(id))+'<strong>'+esc(get(id).name)+'</strong><small>'+via+'</small></div>').join('');
  if(crossesBoundary)$('pathPreview').insertAdjacentHTML('beforeend','<p class="modal-note">This path crosses separate families. Review the steps above, then open the destination without combining canvases.</p>');
 }
 $('fromPerson').onchange=$('toPerson').onchange=preview;preview();
 $('traceNow').onclick=()=>{
  closeModal();
  if(crossesBoundary){select(result.at(-1).id,false,true);return}
  if(!savedFamilyLinks.length&&familyScope)familyAll();
  if(view!=='tree')setView('tree');
  if(result.some(q=>!positions[q.id])){toast('Open a family to trace its visible connections.');return}
  route=result;step=0;showStep(true);replayTrace();
 };
}
function showStep(overview=false,automatic=false){
 if(!automatic)stopTour();
 const current=route[step];if(!current)return;
 selected=current.id;profileTab='Details';
 const headline=step?describePath(route.slice(0,step+1)):'Starting with '+get(current.id).name;
 const via=step?(kinship(route[step-1].id,current.id)||current.via)+' of '+get(route[step-1].id).name:'Start';
 if(!$('liveSpeed')){
   const panel=document.createElement('div');panel.id='liveSpeed';panel.innerHTML=speedControls();$('trip').before(panel);
 }
 $('liveSpeed').hidden=reduceMotion.matches;
 $('trip').hidden=false;$('pickerOpen').hidden=true;
 $('trip').innerHTML='<button id="backHop" aria-label="Previous relative" '+(step===0?'disabled':'')+'>‹</button><button id="overview" title="Fit connection">'+avatar(get(selected))+'<span><small>'+ (step+1)+' / '+route.length+' · '+esc(via)+'</small><strong>'+esc(get(selected).name)+'</strong></span></button><button id="nextHop" aria-label="Next relative" '+(step===route.length-1?'disabled':'')+'>›</button><button id="endTrip" aria-label="Exit path">×</button>';
 $('trip').insertAdjacentHTML('afterbegin','<div class="kinTitle">'+esc(headline)+'</div><button id="playTrace" title="Replay path" aria-label="Replay path">↻</button>');
 $('playTrace').onclick=()=>{
  if(tourFrame)return pauseTour();
  if(paused)return resumeTour();
  step=0;showStep(true);replayTrace()
 };
 setTransport();
 $('backHop').onclick=()=>{step--;showStep()};$('nextHop').onclick=()=>{step++;showStep()};$('overview').onclick=()=>showStep(true);$('endTrip').onclick=()=>endPath(true);
 for(const el of document.querySelectorAll('#nodes .node')){
  const id=el.dataset.node;
  el.classList.toggle('dimmed',!route.some(q=>q.id===id));
  el.classList.toggle('energized',id===selected);el.classList.toggle('selected',id===selected);el.querySelector('.node-dot')?.remove();
  el.querySelector('.node-hit')?.setAttribute('aria-expanded',String(id===selected));
  el.querySelector('.node-expand')?.setAttribute('aria-hidden',String(id!==selected));el.querySelector('.node-expand')?.toggleAttribute('inert',id!==selected);
  if(id===selected)(el.querySelector('.node-card-info')||el.querySelector('.node-shell')||el).insertAdjacentHTML('afterbegin','<i class="node-dot"></i>');
 }
 renderInspector();if(automatic)return;prepareConnections();updateTransform();
 const v=$('viewport'),pts=(overview?route:[current]).map(q=>positions[q.id]);
 const l=Math.min(...pts.map(p=>p.x)),r=Math.max(...pts.map(p=>p.x+p.w)),t=Math.min(...pts.map(p=>p.y)),b=Math.max(...pts.map(p=>p.y+p.h));
 const s=Math.min(overview?1.1:1.38,(v.clientWidth-32)/(r-l),(v.clientHeight-48)/(b-t));
 cameraTo((v.clientWidth-(l+r)*s)/2,(v.clientHeight-20-(t+b)*s)/2,s);
}
function endPath(reset=false){
 if(!route.length)return;
 document.querySelectorAll('#nodes .energized').forEach(el=>el.classList.remove('energized'));stopTour();$('liveSpeed')?.remove();route=[];$('trip').hidden=true;$('pickerOpen').hidden=false;
 document.querySelectorAll('#nodes .dimmed').forEach(el=>el.classList.remove('dimmed'));
 prepareConnections();updateTransform();if(reset)initialFit();
}
document.getElementById('trace').onclick=choosePath;
document.addEventListener('keydown',e=>{if(!route.length||!$('modal').hidden||!$('picker').hidden)return;if(e.key==='Escape')endPath(true);if(e.key==='ArrowLeft')$('backHop').click();if(e.key==='ArrowRight')$('nextHop').click()});
const expandControl=document.getElementById('expandTree');
function immersive(enable){
 document.body.classList.toggle('immersive',enable);
 expandControl.title=enable?'Restore layout':'Expand tree';
 expandControl.setAttribute('aria-label',expandControl.title);
 expandControl.innerHTML=enable?'<span>×</span><b class="mobile-tool-label">Restore layout</b>':'<span>⛶</span><b class="mobile-tool-label">Expand tree</b>';
 if(view==='tree')route.length?showStep(true):initialFit();
}
expandControl.onclick=()=>immersive(!document.body.classList.contains('immersive'));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('immersive')&&$('modal').hidden&&$('picker').hidden)immersive(false)});

// Family terms describe the destination relative to the starting member.
function kinTerm(person,male,female,neutral){
 let form=person.terms;
 if(!form){
  const role=String(person.role||'').toLowerCase().trim();
  if(/\b(father|grandfather|brother|son|uncle|nephew|husband|grandson)\b/.test(role))form='m';
  if(/\b(mother|grandmother|sister|daughter|aunt|niece|wife|granddaughter)\b/.test(role))form='f';
 }
 return form==='m'?male:form==='f'?female:neutral;
}
function ancestorsOf(id){
 const distances=new Map([[id,0]]);
 for(const [child,d] of distances)for(const parent of get(child)?.parents||[]){
  if(get(parent)&&!distances.has(parent))distances.set(parent,d+1);
 }
 return distances;
}
function kinship(a,b){
 const target=get(b),term=(...args)=>kinTerm(target,...args);
 if(a===b)return 'self';
 if(get(a).spouse===b||target.spouse===a)return term('husband','wife','partner');
 const up=ancestorsOf(a),down=ancestorsOf(b);
 const shared=[...up.keys()].filter(k=>down.has(k)).sort((x,y)=>up.get(x)+down.get(x)-up.get(y)-down.get(y))[0];
 if(shared===undefined)return null;
 const u=up.get(shared),d=down.get(shared),great=n=>'great-'.repeat(Math.max(0,n));
 if(!d)return u===1?term('father','mother','parent'):great(u-2)+term('grandfather','grandmother','grandparent');
 if(!u)return d===1?term('son','daughter','child'):great(d-2)+term('grandson','granddaughter','grandchild');
 if(u===1&&d===1){
  const ps=parents(get(a)),qs=parents(target);
  const half=ps.length===2&&qs.length===2&&ps.filter(p=>qs.includes(p)).length===1;
  return (half?'half-':'')+term('brother','sister','sibling');
 }
 if(d===1)return term(great(u-2)+'uncle',great(u-2)+'aunt',u===2?'parent’s sibling':great(u-3)+'grandparent’s sibling');
 if(u===1)return term(great(d-2)+'nephew',great(d-2)+'niece',d===2?'sibling’s child':'sibling’s '+great(d-3)+'grandchild');
 const degree=Math.min(u,d)-1,removed=Math.abs(u-d);
 const ord=['','first','second','third','fourth','fifth','sixth','seventh','eighth','ninth','tenth'][degree]||degree+'th';
 return ord+' cousin'+(removed?', '+(['','once','twice'][removed]||removed+' times')+' removed':'');
}
function describePath(path){
 const a=path[0].id,b=path.at(-1).id;
 let relation=kinship(a,b);
 if(!relation){
  const chain=[];
  for(let i=0;i<path.length-1;){
   let j=i+1;
   if(path[j].via!=='Partner')while(j+1<path.length&&path[j+1].via!=='Partner'&&kinship(path[i].id,path[j+1].id))j++;
   chain.push(kinship(path[i].id,path[j].id)||path[j].via.toLowerCase());i=j;
  }
  relation=chain.join('’s ');
 }
 return get(b).name+' is '+get(a).name+'’s '+relation+'.';
}
let tourFrame=0,flight=null,paused=false,elapsed=0,previousTime=0;
const lead=900,rest=1350,travel=1850,period=rest+travel;
const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*x*(10+x*(-15+6*x))};
const lerp=(a,b,t)=>a+(b-a)*t;
function frameFor(points,limit){
 const v=$('viewport');
 const l=Math.min(...points.map(p=>p.x)),r=Math.max(...points.map(p=>p.x+p.w));
 const t=Math.min(...points.map(p=>p.y)),b=Math.max(...points.map(p=>p.y+p.h));
 return {x:(l+r)/2,y:(t+b)/2,s:Math.min(limit,(v.clientWidth-36)/(r-l),(v.clientHeight-56)/(b-t))};
}
function betweenFrames(a,b,f){return {x:lerp(a.x,b.x,f),y:lerp(a.y,b.y,f),s:lerp(a.s,b.s,f)}}
function pointOnCord(c,t){
 const d=c.length*t,pts=c.samples,j=Math.max(1,pts.findIndex(p=>p.d>=d));
 const a=pts[j-1],b=pts[j],f=(d-a.d)/Math.max(.001,b.d-a.d);
 return {x:lerp(a.x,b.x,f),y:lerp(a.y,b.y,f)};
}
function tourPose(ms,initial,points,wide){
 const last=points.length-1;
 if(ms<lead)return {step:0,pose:betweenFrames(initial,points[0],smooth(ms/lead))};
 const clock=ms-lead,i=Math.min(last,Math.floor(clock/period)),local=clock-i*period;
 if(i===last){
  const progress=smooth((local-rest)/1150);
  return {step:i,pose:betweenFrames(points[i],wide,progress),done:progress>=1};
 }
 if(local<=rest)return {step:i,pose:points[i]};
 const t=smooth((local-rest)/travel),a=points[i],b=points[i+1],c=cords[i];
 const pos=pointOnCord(c,t);
 // Move from the card center to the ribbon, then settle on the next portrait.
 const posX=pos.x+(a.x-c.a.x)*(1-t)+(b.x-c.b.x)*t;
 const posY=pos.y+(a.y-c.a.y)*(1-t)+(b.y-c.b.y)*t;
 const s=lerp(a.s,b.s,t)*(1-.23*Math.sin(Math.PI*t)**2);
 return {step:t>=.96?i+1:i,pose:{x:posX,y:posY,s},pulse:{index:i,t}};
}
function setTransport(){
 const btn=$('playTrace');if(!btn)return;
 const label=tourFrame?'Pause trace':paused?'Resume trace':'Replay path';
 btn.textContent=tourFrame?'Ⅱ':paused?'▶':'↻';
 btn.title=label;btn.setAttribute('aria-label',label);
}
function stopTour(){
 cancelAnimationFrame(tourFrame);tourFrame=0;flight=null;paused=false;setTransport();
}
function pauseTour(){
 if(!tourFrame)return;
 cancelAnimationFrame(tourFrame);tourFrame=0;paused=true;setTransport();
}
let origin,tourGeometry;
function replayTrace(){
 stopTour();cancelCamera();
 if(reduceMotion.matches){step=0;showStep(true);return}
 const v=$('viewport');
 origin={x:(v.clientWidth/2-tx)/scale,y:((v.clientHeight-20)/2-ty)/scale,s:scale};
 elapsed=0;tourGeometry=null;resumeTour();
}
function resumeTour(){
 paused=false;previousTime=performance.now();tourFrame=requestAnimationFrame(follow);setTransport();
}
function follow(now){
 if(!route.length||view!=='tree'||reduceMotion.matches){stopTour();return}
 if(document.hidden||!$('modal').hidden||!$('picker').hidden){previousTime=now;tourFrame=requestAnimationFrame(follow);return}
 elapsed+=advanceTrace(now-previousTime,traceSpeed);previousTime=now;
 const v=$('viewport'),w=v.clientWidth,h=v.clientHeight;
 if(!tourGeometry||tourGeometry.w!==w||tourGeometry.h!==h){
  const all=route.map(q=>positions[q.id]);
  tourGeometry={w,h,points:all.map(p=>frameFor([p],1.48)),wide:frameFor(all,1.08)};
 }
 const state=tourPose(elapsed,origin,tourGeometry.points,tourGeometry.wide);
 const arrived=state.step!==step;
 if(arrived){step=state.step;showStep(false,true)}
 const needsPaint=flight||state.pulse||arrived;
 flight=state.pulse||null;
 const x=w/2-state.pose.x*state.pose.s,y=(h-20)/2-state.pose.y*state.pose.s;
 if(needsPaint||x!==tx||y!==ty||state.pose.s!==scale){
   scale=state.pose.s;tx=x;ty=y;updateTransform(true);
 }
 if(state.done){stopTour();return}
 tourFrame=requestAnimationFrame(follow);
}
function interruptTour(){if(tourFrame||paused)stopTour()}
for(const type of ['pointerdown','wheel'])document.getElementById('viewport').addEventListener(type,interruptTour,{capture:true,passive:true});
for(const id of ['fit','focus','zoomIn','zoomOut'])document.getElementById(id).addEventListener('click',interruptTour,true);
function animateTrace(ctx,now){
 if(!flight||!route.length||reduceMotion.matches)return;
 const {index,t}=flight;
 const c=cords[index];
 if(!c||t<=0||t>=1)return;
 const head=t*c.length,tail=Math.min(105,c.length*.65);
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 const points=c.samples;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],x=(head-a.d)/tail;
  if(x<0||x>1)continue;
  const f=Math.pow(1-x,1.6);
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
  ctx.strokeStyle='rgba(255,255,255,'+(.84*f)+')';ctx.lineWidth=3+6*f;ctx.stroke();
 }
 const j=Math.max(1,points.findIndex(p=>p.d>=head)),a=points[j-1],b=points[j],f=(head-a.d)/Math.max(.001,b.d-a.d);
 const x=a.x+(b.x-a.x)*f,y=a.y+(b.y-a.y)*f;
 const glow=ctx.createRadialGradient(x,y,0,x,y,22);
 glow.addColorStop(0,'#ffffff');glow.addColorStop(.2,'#fffdf2e0');glow.addColorStop(.55,'#bffbff57');glow.addColorStop(1,'#a8dfff00');
 ctx.fillStyle=glow;ctx.fillRect(x-22,y-22,44,44);ctx.restore();
}
