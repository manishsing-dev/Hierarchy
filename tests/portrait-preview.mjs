import fs from 'node:fs';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
const dist=new URL('../dist/',import.meta.url);
const read=name=>fs.readFileSync(new URL(name,dist),'utf8');
const dom=new JSDOM(read('index.html'),{url:'https://example.invalid/Hierarchy/',runScripts:'outside-only',pretendToBeVisual:true});
const {window:w}=dom,d=w.document;
w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
w.requestAnimationFrame=()=>1;w.cancelAnimationFrame=()=>{};w.Path2D=class{moveTo(){}lineTo(){}quadraticCurveTo(){}bezierCurveTo(){}};w.structuredClone=structuredClone;
const people=[{id:'partner-a',name:'Alex Morgan',role:'Father',gen:1,terms:'m',spouse:'partner-b',parents:['pa'],birth:'1978-01-15'}, {id:'partner-b',name:'Jordan Taylor',role:'Mother',gen:1,terms:'f',spouse:'partner-a',parents:['pb'],birth:'1980'}, {id:'pa',name:'Evelyn Morgan',role:'Grandmother',gen:0,terms:'f',parents:[],birth:'1949',death:'2020'},{id:'pb',name:'Sam Taylor',role:'Grandfather',gen:0,parents:[]},{id:'child',name:'Casey Morgan',role:'You',gen:2,parents:['partner-a','partner-b']}];
const state={configured:true,status:'live',user:{id:'fictional-owner'},role:'owner',isOwner:true,canView:true,canContribute:true,pendingCounts:{}};
w.HierarchyCloud={getState:()=>state,isOwner:()=>true,canView:()=>true,canContribute:()=>true,canEdit:()=>true,getPendingInvite:()=>'',init:async()=>({loaded:true,state,members:people})};
const ctx=dom.getInternalVMContext();
for(const file of ['journey.js','hierarchy-relationships.js','history.js','milestones.js','duplicate-merge.js','partnerships.js','family-views.js','life-dates.js','relationship-highlight.js','app.js'])vm.runInContext(read(file),ctx,{filename:file});
await new Promise(r=>setTimeout(r,0));
const syntheticPortrait='<svg xmlns="http://www.w3.org/2000/svg" width="300" height="370" viewBox="0 0 300 370"><rect width="300" height="370" rx="22" fill="#e2e6ef"/><circle cx="150" cy="118" r="59" fill="#a9adc3"/><path d="M30 338v-34c0-70 52-112 120-112s120 42 120 112v34" fill="#6b7294"/><rect x="10" y="10" width="280" height="350" rx="18" fill="none" stroke="#f9fafc" stroke-width="2"/></svg>';
let cards=[];
for(const id of ['partner-a','partner-b','pa']){
 const card=d.querySelector('#nodes article[data-node="'+id+'"]').cloneNode(true);
 card.classList.remove('out','selected');card.style.removeProperty('left');card.style.removeProperty('top');

 const slot=card.querySelector('.portrait-slot');
 slot.innerHTML=vm.runInContext('cardMedia(get('+JSON.stringify(id)+'))',ctx);
 if(id==='partner-b'){const photo=d.createElement('div');photo.className='avatar card-photo';photo.style.backgroundImage='url("data:image/svg+xml;base64,'+Buffer.from(syntheticPortrait).toString('base64')+'")';slot.replaceChildren(photo)}
 cards.push(card.outerHTML);
}
const out='<!doctype html><html lang="en" data-theme="light" data-card-style="gallery"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hierarchy card preview (fictional)</title><style>'+read('style.css')+'\n'+read('member-cards.css')+'\n'+read('card-theme-tokens.css')+'\nbody{overflow:auto;min-height:100vh}.preview{max-width:1100px;margin:0 auto;padding:32px 20px}.preview h1{font-size:28px;margin:0 0 8px}.preview p{color:var(--muted);line-height:1.4}.preview-grid{display:flex;gap:34px;flex-wrap:wrap;margin-top:28px}.preview-grid .node{position:relative;flex:none}.theme-preview{padding:9px 15px;border:1px solid var(--line);border-radius:12px;margin:12px 0;background:var(--panel);color:var(--text)}.node-hit{pointer-events:none!important}</style></head><body><main class="preview"><h1>Portrait-first family cards</h1><p>Fictional display preview; no account, personal records, network access or editing. Choose Album View for a larger portrait. The link icon opens a fictional preview of the linked-family controls.</p><button class="theme-preview" onclick="document.documentElement.dataset.theme=document.documentElement.dataset.theme===\'light\'?\'dark\':\'light\'">Switch light / dark</button> <label>Card style <select class="theme-preview" onchange="setPreviewStyle(this.value)"><option value="gallery">Gallery</option><option value="ticket">Heritage ticket</option><option value="certificate">Certificate</option><option value="minimal">Minimal</option><option value="album">Album View</option></select></label><div class="preview-grid">'+cards.join('')+'</div></main><script>function setPreviewStyle(style){document.documentElement.dataset.cardStyle=style;for(const card of document.querySelectorAll(".node")){const portal=card.querySelector(".family-portals"),slot=card.querySelector(".album-family-slot");if(portal&&slot)(style==="album"?slot:card.querySelector(".node-card-info")).append(portal);card.classList.remove("selected");const expand=card.querySelector(".node-expand");expand?.setAttribute("inert","");expand?.setAttribute("aria-hidden","true");card.querySelector(".album-link-trigger")?.setAttribute("aria-expanded","false")}}document.addEventListener("click",e=>{const trigger=e.target.closest(".album-link-trigger");if(!trigger)return;const card=trigger.closest(".node"),expand=card.querySelector(".node-expand");card.classList.add("selected");expand.removeAttribute("inert");expand.setAttribute("aria-hidden","false");trigger.setAttribute("aria-expanded","true")});</script></body></html>';
fs.writeFileSync(process.argv[2],out);
dom.window.close();
