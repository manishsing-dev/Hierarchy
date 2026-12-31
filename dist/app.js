'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STORAGE_BASE='https://xdawimqyoyuodadqhrxr.supabase.co/storage/v1/object/public/portraits/seed/';
const safePhotoUrl=u=>typeof u==='string'&&/^https:\/\/[^\s"'()<>\\]+$/i.test(u);
const seed=[
{id:'ram',name:'Ram Prasad Tiwari',role:'Grandfather',gen:0,birth:'1928',death:'2004',terms:'m',photoUrl:STORAGE_BASE+'ram.png',photoPath:'seed/ram.png',crop:[465,128,66],parents:[],spouse:'kamla'},
{id:'kamla',name:'Kamla Tiwari',role:'Grandmother',gen:0,birth:'1932',death:'2010',terms:'f',photoUrl:STORAGE_BASE+'kamla.png',photoPath:'seed/kamla.png',crop:[676,128,65],parents:[],spouse:'ram'},
{id:'shiv',name:'Shiv Kumar Sharma',role:'Grandfather',gen:0,birth:'1930',death:'2001',terms:'m',photoUrl:STORAGE_BASE+'shiv.png',photoPath:'seed/shiv.png',crop:[921,128,63],parents:[],spouse:'sushila'},
{id:'sushila',name:'Sushila Sharma',role:'Grandmother',gen:0,birth:'1935',death:'2012',terms:'f',photoUrl:STORAGE_BASE+'sushila.png',photoPath:'seed/sushila.png',crop:[1133,128,65],parents:[],spouse:'shiv'},
{id:'amit',name:'Amit Tiwari',role:'Father',gen:1,birth:'1965',terms:'m',photoUrl:STORAGE_BASE+'amit.png',photoPath:'seed/amit.png',crop:[557,348,78],parents:['ram','kamla'],spouse:'neeta'},
{id:'neeta',name:'Neeta Tiwari',role:'Mother',gen:1,birth:'1968',terms:'f',photoUrl:STORAGE_BASE+'neeta.png',photoPath:'seed/neeta.png',crop:[889,349,79],parents:['shiv','sushila'],spouse:'amit'},
{id:'rohit',name:'Rohit Tiwari',role:'Brother',gen:2,birth:'1998',terms:'m',photoUrl:STORAGE_BASE+'rohit.png',photoPath:'seed/rohit.png',crop:[386,572,53],parents:['amit','neeta']},
{id:'pooja',name:'Pooja Tiwari',role:'Sister',gen:2,birth:'2004',terms:'f',photoUrl:STORAGE_BASE+'pooja.png',photoPath:'seed/pooja.png',crop:[548,572,53],parents:['amit','neeta']},
{id:'nitesh',name:'Nitesh Tiwari',role:'You',gen:2,birth:'2001',terms:'m',photoUrl:STORAGE_BASE+'nitesh.png',photoPath:'seed/nitesh.png',crop:[722,548,103],parents:['amit','neeta'],spouse:'ananya',bio:'Our family story starts with a single connection.'},
{id:'ananya',name:'Ananya Singh',role:'Spouse',gen:2,birth:'2002',terms:'f',photoUrl:STORAGE_BASE+'ananya.png',photoPath:'seed/ananya.png',crop:[1063,562,79],parents:[],spouse:'nitesh'},
{id:'aarav',name:'Aarav Tiwari',role:'Son',gen:3,birth:'2020',terms:'m',photoUrl:STORAGE_BASE+'aarav.png',photoPath:'seed/aarav.png',crop:[640,778,64],parents:['nitesh','ananya']},
{id:'myra',name:'Myra Tiwari',role:'Daughter',gen:3,birth:'2022',terms:'f',photoUrl:STORAGE_BASE+'myra.png',photoPath:'seed/myra.png',crop:[903,778,63],parents:['nitesh','ananya']}
];
const STORE='tiwari-tree-v1';let members;try{const saved=JSON.parse(localStorage.getItem(STORE));members=Array.isArray(saved)&&saved.length?saved:structuredClone(seed)}catch{members=structuredClone(seed)}
const PREFS='tiwari-appearance-v1';
const defaultAppearance={theme:'dark',palette:'rainbow'};
let appearancePrefs={...defaultAppearance};
try{const p=JSON.parse(localStorage.getItem(PREFS));if(p&&['dark','light','system'].includes(p.theme))appearancePrefs.theme=p.theme;if(p&&['rainbow','members','ocean','sunset','forest'].includes(p.palette))appearancePrefs.palette=p.palette}catch{}
const prefersLight=matchMedia('(prefers-color-scheme: light)');
function activeTheme(){return appearancePrefs.theme==='system'?(prefersLight.matches?'light':'dark'):appearancePrefs.theme}
function setThemeAttribute(){document.documentElement.dataset.theme=activeTheme();document.querySelector('meta[name="theme-color"]').content=activeTheme()==='light'?'#f3f1fa':'#10101c';$('appearanceOpen').textContent=activeTheme()==='light'?'☀':'◐'}
setThemeAttribute();
function saveAppearance(){try{localStorage.setItem(PREFS,JSON.stringify(appearancePrefs))}catch{toast('Appearance will reset when the page closes.')}}
let selected=members.find(m=>m.id==='nitesh')?.id||members[0].id,view='tree',profileTab='Details',pickerIndex=0,positions={},stageW=920,stageH=760,scale=1,tx=0,ty=0,raf=0,toastTimer,modalType='',lastFocus=null,pendingRemote=null;
const get=id=>members.find(p=>p.id===id),gens=()=>[...new Set(members.map(m=>m.gen))].sort((a,b)=>a-b),names=['Grandparents','Parents','You & siblings','Children','Grandchildren'];
const mobile=()=>matchMedia('(max-width:850px)').matches;
function save(){try{localStorage.setItem(STORE,JSON.stringify(members));return true}catch{return false}}
function avatar(p,extra=''){let style='',initials=p?.name?.split(' ').slice(0,2).map(x=>x[0]).join('')||'?';if(safePhotoUrl(p?.photoUrl))style='background-image:url('+esc(p.photoUrl)+')';else if(p?.photo&&/^data:image\/(png|jpeg|webp|gif);base64,/.test(p.photo))style='background-image:url('+p.photo+')';else if(p?.crop){let [x,y,w]=p.crop;style='background-image:url(assets/portraits.png);background-size:'+(1672/w*100)+'% '+(941/w*100)+'%;background-position:'+(x/(1672-w)*100)+'% '+(y/(941-w)*100)+'%'}return '<div class="avatar '+extra+'" style="'+style+'" aria-hidden="true">'+(style?'':esc(initials))+'</div>'}
function years(p){return p.birth?(p.death?p.birth+' – '+p.death:p.birth+' – Present'):(p.death?'Until '+p.death:'')}
function parents(p){return (p.parents||[]).map(get).filter(Boolean)}
function children(p){return members.filter(q=>(q.parents||[]).includes(p.id))}
function sibling(p){return members.filter(q=>q.id!==p.id&&(p.parents||[]).some(id=>(q.parents||[]).includes(id)))}
function related(p){let out=[];parents(p).forEach(q=>out.push([q,'Parent']));sibling(p).forEach(q=>out.push([q,'Sibling']));if(get(p.spouse))out.push([get(p.spouse),'Partner']);children(p).forEach(q=>out.push([q,'Child']));return out}
function pairs(){let edges=[];members.forEach(p=>{parents(p).forEach(q=>edges.push([q,p,'Parent & child']));if(get(p.spouse)&&p.id<p.spouse)edges.push([p,get(p.spouse),'Partners'])});return edges}
function toast(s){$('toast').textContent=s;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2800)}
function stats(){const stats=[['◉',members.length,'Members'],['⌘',gens().length,'Generations'],['♧',pairs().length,'Connections'],['▧',members.filter(m=>m.photoUrl||m.photo||m.crop).length,'Portraits']];$('stats').innerHTML=stats.map(([icon,n,label])=>'<div class="stat"><span class="stat-icon">'+icon+'</span><div><b>'+n+'</b><small>'+label+'</small></div></div>').join('');$('generationSummary').textContent=gens().length+' generations · '+members.length+' people';$('mainProfile').innerHTML=avatar(get('nitesh')||members[0]);$('miniAvatars').innerHTML=members.slice(0,3).map(p=>avatar(p)).join('')}
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
let cords=[],partnerships=[],cameraFrame=0,flowFrame=0,baseFrame=0,inertiaFrame=0,visibleCords=[],visiblePartners=[],canvasW=0,canvasH=0,canvasDpr=1,memberSwatches=new Map();
function layout(){
  cancelCamera();const gs=gens(),max=Math.max(...gs.map(g=>members.filter(p=>p.gen===g).length));stageW=Math.max(880,max*170+144);positions={};
  let html='';
  gs.forEach(g=>{const row=members.filter(p=>p.gen===g),space=stageW-104,gap=Math.min(row.length<=2?258:204,space/row.length),total=gap*row.length,start=104+(space-total)/2+gap/2;
    html+='<div class="gen-label" data-gen="'+g+'"><strong>Gen '+(g+1)+'</strong>'+esc(names[g+2-(members.find(q=>q.role==='You')?.gen??2)]||'Generation '+(g+1))+'</div>';
    let centers=row.map((p,i)=>start+i*gap);
    if(row.length<=2){
      const anchor=row.map(p=>{const ps=(p.parents||[]).map(id=>positions[id]).filter(Boolean);return ps.length?ps.reduce((sum,q)=>sum+q.cx,0)/ps.length:null});
      const minCenter=104+111,maxCenter=stageW-111-18,clamp=v=>Math.max(minCenter,Math.min(maxCenter,v));
      if(row.length===1&&anchor[0]!==null)centers=[clamp(anchor[0])];
      if(row.length===2&&anchor.every(x=>x!==null)){
        const desiredGap=Math.abs(anchor[1]-anchor[0]),mid=(anchor[0]+anchor[1])/2;
        const pairGap=Math.max(254,Math.min(desiredGap,maxCenter-minCenter)),m=Math.max(minCenter+pairGap/2,Math.min(maxCenter-pairGap/2,mid));
        centers=anchor[0]<=anchor[1]?[m-pairGap/2,m+pairGap/2]:[m+pairGap/2,m-pairGap/2];
      }
    }
    row.forEach((p,i)=>{const compact=row.length<=2,w=compact?222:row.length>3?150:176,x=centers[i]-w/2;positions[p.id]={id:p.id,x,w,g,cx:x+w/2};
    html+='<button class="node gen-'+g+(compact?' horizontal':'')+(p.id===selected?' selected':'')+'" data-node="'+esc(p.id)+'" style="left:'+x+'px;width:'+w+'px" aria-label="'+esc(p.name+', '+p.role)+'">'+(p.id===selected?'<i class="node-dot"></i>':'')+'<div class="portrait-slot"></div><span class="node-name">'+esc(p.name)+'</span><span class="node-role">'+esc(p.role||'Family member')+'</span>'+(years(p)?'<span class="node-years">'+esc(years(p))+'</span>':'')+'</button>'})});
  $('nodes').innerHTML=html;
  // Measure the unscaled text and portrait slots before setting the row height.
  let y=24;const all=[...$('nodes').querySelectorAll('.node')];
  for(const g of gs){const row=all.filter(el=>positions[el.dataset.node].g===g),h=Math.max(row.length<=2?108:165,...row.map(el=>Math.ceil(el.offsetHeight)));
    const label=$('nodes').querySelector('[data-gen="'+g+'"]');label.style.top=(y+(h-40)/2)+'px';
    for(const el of row){const pos=positions[el.dataset.node];Object.assign(pos,{y,h,cy:y+h/2});el.style.top=y+'px';el.style.height=h+'px'}
    y+=h+113;
  }
  stageH=Math.max(680,y-89);$('stage').style.width=stageW+'px';$('stage').style.height=stageH+'px';
  prepareConnections();updateTransform();
}
// Each branch uses a coherent palette; converging and branching streams share
// the same color at their junction rather than changing abruptly.
const themes=[
  {in:['#9c25ff','#364eff'],merge:'#6946f8',out:['#397cfb']},
  {in:['#ffce2b','#ee3eac'],merge:'#ffac35',out:['#fcb52c']},
  {in:['#04a9f3','#f2cd23'],merge:'#84e743',out:['#8f2af9','#4164ef','#14b9e9']},
  {in:['#20b7ee','#ff9a34'],merge:'#9ddd37',out:['#10b7e6','#ffa334']}
];
const paletteColors={rainbow:['#9c25ff','#397cfb','#14b9e9','#84e743','#ffce2b','#ee3eac'],members:['#ee3eac','#20b7ee','#ff9a34','#6946f8','#84e743','#364eff'],ocean:['#2447b5','#1478de','#00accb','#10cdb0','#56e5d5'],sunset:['#a92fd0','#e33b91','#eb6152','#f79039','#f2c038'],forest:['#197253','#22986a','#31bb7f','#91cd42','#d1d246']};
const paletteLabels={rainbow:'Rainbow',members:'By member · Auto',ocean:'Ocean',sunset:'Sunset',forest:'Forest'};
const memberColors=['#8752ee','#de3f93','#f08032','#33b2e4','#23b88d','#e6be2c','#3b60ec','#b751d9','#55ba49','#df5368','#2e9bc7','#bc7838'];
function validColor(c){return typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)}
function rgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))}
function hex(v){return '#'+v.map(x=>Math.min(255,Math.max(0,Math.round(x))).toString(16).padStart(2,'0')).join('')}
function autoColor(id){let h=0x811c9dc5;for(const ch of String(id)){h=Math.imul(h^ch.charCodeAt(0),16777619)}return memberColors[(h>>>0)%memberColors.length]}
function memberColor(p,fallback=null){if(validColor(p?.connectionColor))return p.connectionColor;return appearancePrefs.palette==='members'||!fallback?autoColor(p?.id):fallback}
function displayedMemberColor(p){return validColor(p?.connectionColor)?p.connectionColor:memberSwatches.get(p?.id)||memberColor(p)}
function adaptColor(color){if(activeTheme()!=='light')return color;let a=rgb(color);const lum=.2126*a[0]+.7152*a[1]+.0722*a[2];return hex(a.map(x=>x*(lum>155?Math.max(.67,155/lum):.94)))}
function paletteTheme(n){if(['rainbow','members'].includes(appearancePrefs.palette))return themes[n%themes.length];const c=paletteColors[appearancePrefs.palette],i=n%c.length;return {in:[c[i],c[(i+1)%c.length]],merge:c[(i+1)%c.length],out:[c[(i+2)%c.length],c[(i+3)%c.length],c[(i+4)%c.length]]}}
function mixColors(colors){const a=colors.map(rgb);return hex([0,1,2].map(i=>a.reduce((v,c)=>v+c[i],0)/a.length))}
function updateAppearance(){setThemeAttribute();saveAppearance();const colors=paletteColors[appearancePrefs.palette];document.documentElement.style.setProperty('--ribbon-swatch','linear-gradient(90deg,'+colors.join(',')+')');prepareConnections();updateTransform();renderInspector();if(view==='tree')wakeFlow()}
prefersLight.addEventListener('change',()=>{if(appearancePrefs.theme==='system')updateAppearance()});
function prepareConnections(){
  cords=[];partnerships=[];memberSwatches=new Map();let groups=new Map();
  members.forEach(p=>{let ids=(p.parents||[]).filter(id=>positions[id]).sort();if(ids.length){const key=ids.join('|');if(!groups.has(key))groups.set(key,{ids,kids:[]});groups.get(key).kids.push(p.id)}});
  function cord(a,b,colors,phase,weight=1,lit=true){if(route.length&&!lit)return;
    let dy=b.y-a.y;
    const c1={x:a.x,y:a.y+dy*.53},c2={x:b.x,y:b.y-dy*.53};
    const path=new Path2D();path.moveTo(a.x,a.y);path.bezierCurveTo(c1.x,c1.y,c2.x,c2.y,b.x,b.y);
    const c={a,b,c1,c2,path,colors:colors.map(adaptColor),phase,weight,minX:Math.min(a.x,b.x,c1.x,c2.x),maxX:Math.max(a.x,b.x,c1.x,c2.x),minY:Math.min(a.y,b.y,c1.y,c2.y),maxY:Math.max(a.y,b.y,c1.y,c2.y)};
    // Equal-distance points keep the flowing texture traveling at a steady rate.
    let samples=[{...a,d:0}],length=0,prev=a;
    for(let i=1;i<=50;i++){const p=bezier(c,i/50);length+=Math.hypot(p.x-prev.x,p.y-prev.y);samples.push({...p,d:length});prev=p}
    c.length=Math.max(1,length);c.samples=samples;cords.push(c);
  }
  if(route.length>1){
    route.slice(1).forEach((hop,i)=>{
      const a=positions[route[i].id],b=positions[hop.id],side=hop.via==='Partner',forward=b.cx>a.cx,down=b.cy>a.cy;
      const start=side?{x:forward?a.x+a.w:a.x,y:a.cy}:{x:a.cx,y:down?a.y+a.h:a.y};
      const end=side?{x:forward?b.x:b.x+b.w,y:b.cy}:{x:b.cx,y:down?b.y:b.y+b.h};
      const theme=paletteTheme(i);
      cord(start,end,[memberColor(get(a.id),theme.in[0]),memberColor(get(b.id),theme.out[0])],i*.4);
    });
    return;
  }
  let n=0;groups.forEach(({ids,kids})=>{const ps=ids.map(id=>positions[id]).sort((a,b)=>a.cx-b.cx),ks=kids.map(id=>positions[id]).sort((a,b)=>a.cx-b.cx),py=Math.max(...ps.map(p=>p.y+p.h)),ky=Math.min(...ks.map(p=>p.y)),theme=paletteTheme(n);
    const incoming=ps.map((p,i)=>memberColor(get(p.id),theme.in[i%theme.in.length])),outgoing=ks.map((k,i)=>memberColor(get(k.id),theme.out[i%theme.out.length]));
    ps.forEach((p,i)=>memberSwatches.set(p.id,incoming[i]));ks.forEach((p,i)=>{if(!memberSwatches.has(p.id))memberSwatches.set(p.id,outgoing[i])});
    const personalized=appearancePrefs.palette==='members'||[...ps,...ks].some(p=>validColor(get(p.id)?.connectionColor));
    const merge=personalized?(ks.length===1?outgoing[0]:mixColors([...incoming,...outgoing])):theme.merge;
    const linked=(p,k)=>routeEdge(p.id,k.id);if(route.length&&!ps.some(p=>ks.some(k=>linked(p,k))))return;const parentCenter=ps.reduce((a,p)=>a+p.cx,0)/ps.length,childCenter=ks.reduce((a,p)=>a+p.cx,0)/ks.length,gap=ky-py;
    const rootX=ks.length===1?childCenter:parentCenter*.48+childCenter*.52;
    if(ky<=py){ps.forEach((p,i)=>ks.forEach((k,j)=>cord({x:p.cx,y:p.y+p.h},{x:k.cx,y:k.y},[incoming[i],outgoing[j]],n*.3)))}
    else if(ps.length===1&&ks.length===1){cord({x:ps[0].cx,y:ps[0].y+ps[0].h},{x:ks[0].cx,y:ks[0].y},[incoming[0],outgoing[0]],n*.3)}
    else{
      const join={x:rootX,y:py+gap*(ks.length===1?.63:.42)},split={x:rootX,y:py+gap*(ks.length===1?.73:.60)};
      ps.forEach((p,i)=>cord({x:p.cx,y:p.y+p.h},join,[incoming[i],merge],n*.4,1,ks.some(k=>linked(p,k))));
      cord(join,split,[merge,merge],n*.4,1.22);
      ks.forEach((k,i)=>cord(split,{x:k.cx,y:k.y},[merge,outgoing[i]],n*.4,1,ps.some(p=>linked(p,k))));
    }n++;
  });
  members.forEach(p=>{if(!p.spouse||p.id>p.spouse)return;const a=positions[p.id],b=positions[p.spouse];if(!a||!b||a.g!==b.g)return;const left=a.x<b.x?a:b,right=a.x<b.x?b:a;if(route.length?!routeEdge(left.id,right.id):right.x-left.x-left.w>70)return;partnerships.push({x1:left.x+left.w,x2:right.x,y:left.cy,mid:(left.x+left.w+right.x)/2,colors:[adaptColor(memberColor(get(left.id),'#ab72d6')),adaptColor(memberColor(get(right.id),'#ab72d6'))]})});
}
function setupCanvases(){const v=$('viewport'),w=v.clientWidth,h=v.clientHeight;if(!w||!h)return false;const dpr=Math.min(devicePixelRatio||1,mobile()?1.35:2);
  if(w!==canvasW||h!==canvasH||dpr!==canvasDpr){canvasW=w;canvasH=h;canvasDpr=dpr;for(const id of ['connections','flowCanvas']){const c=$(id);c.width=Math.ceil(w*dpr);c.height=Math.ceil(h*dpr);c.style.width=w+'px';c.style.height=h+'px'}}
  return true;
}
function screenContext(id){const ctx=$(id).getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,$(id).width,$(id).height);ctx.setTransform(canvasDpr*scale,0,0,canvasDpr*scale,canvasDpr*tx,canvasDpr*ty);ctx.lineCap='round';ctx.lineJoin='round';return ctx}
function drawBase(){
  if(view!=='tree'||!setupCanvases())return;
  const ctx=screenContext('connections'), margin=48/scale,left=-tx/scale-margin,right=(canvasW-tx)/scale+margin,top=-ty/scale-margin,bottom=(canvasH-ty)/scale+margin;
  visibleCords=cords.filter(c=>c.maxX>=left&&c.minX<=right&&c.maxY>=top&&c.minY<=bottom);
  visiblePartners=partnerships.filter(p=>p.x2>=left&&p.x1<=right&&p.y>=top&&p.y<=bottom);
  for(const c of visibleCords){
    const gradient=ctx.createLinearGradient(c.a.x,c.a.y,c.b.x+.0001,c.b.y+.0001);gradient.addColorStop(0,c.colors[0]);gradient.addColorStop(1,c.colors[1]);
    // Matte color ribbons: broad solid bodies, softly feathered at the edges.
    ctx.strokeStyle=gradient;ctx.lineWidth=27*c.weight;ctx.globalAlpha=.04;ctx.stroke(c.path);
    ctx.lineWidth=20*c.weight;ctx.globalAlpha=.085;ctx.stroke(c.path);
    ctx.lineWidth=14.8*c.weight;ctx.globalAlpha=.96;ctx.shadowColor=c.colors[0];ctx.shadowBlur=10*scale*canvasDpr;ctx.stroke(c.path);
    ctx.shadowBlur=0;ctx.globalAlpha=1;
  }
  for(const p of visiblePartners){const g=ctx.createLinearGradient(p.x1,p.y,p.x2+.001,p.y);g.addColorStop(0,p.colors[0]);g.addColorStop(1,p.colors[1]);ctx.strokeStyle=g;ctx.shadowColor=p.colors[0];ctx.shadowBlur=5*scale*canvasDpr;ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(p.x1,p.y);ctx.lineTo(p.x2,p.y);ctx.stroke();ctx.shadowBlur=0;ctx.strokeStyle=activeTheme()==='light'?'#8862a5':'#d1b1e9';ctx.lineWidth=1.8;ctx.beginPath();ctx.arc(p.mid-5,p.y,6,0,Math.PI*2);ctx.moveTo(p.mid+11,p.y);ctx.arc(p.mid+5,p.y,6,0,Math.PI*2);ctx.stroke()}
}
function bezier(c,t){const u=1-t;return {x:u*u*u*c.a.x+3*u*u*t*c.c1.x+3*u*t*t*c.c2.x+t*t*t*c.b.x,y:u*u*u*c.a.y+3*u*u*t*c.c1.y+3*u*t*t*c.c2.y+t*t*t*c.b.y}}
function ribbonGradient(ctx,c,now){
  const g=ctx.createLinearGradient(c.a.x,c.a.y,c.b.x+.0001,c.b.y+.0001),a=rgb(c.colors[0]),b=rgb(c.colors[1]);
  // Shade changes are deliberately low contrast, with a continuous flow.
  for(let i=0;i<=14;i++){const t=i/14,dist=t*c.length+c.a.y*.6;
    const wave=.5+.5*Math.sin(dist*.037-now*.00195+c.phase);
    const slow=.5+.5*Math.sin(dist*.017-now*.0011+c.phase*1.4);
    const gain=.85+.17*wave+.08*slow,subtle=2+4*wave;
    const values=a.map((v,k)=>Math.min(255,Math.round((v+(b[k]-v)*t)*gain+subtle)));
    g.addColorStop(t,'rgb('+values.join(',')+')');
  }return g;
}
let grainTexture=null,lastFlowPaint=0;
function noiseTile(){if(grainTexture)return grainTexture;const tile=document.createElement('canvas');tile.width=160;tile.height=160;const ctx=tile.getContext('2d'),img=ctx.createImageData(160,160);let seed=742871;
  for(let i=0;i<img.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const n=(seed>>>8)&255;const value=n>132?255:0;img.data[i]=value;img.data[i+1]=value;img.data[i+2]=value;img.data[i+3]=Math.round(Math.abs(n-128)*.9)}
  ctx.putImageData(img,0,0);return grainTexture=tile;
}
function paintFlow(now){
  if(view!=='tree'||document.hidden||!setupCanvases())return;
  const motion=!reduceMotion.matches;
  lastFlowPaint=now;const t=motion?now:0,ctx=screenContext('flowCanvas');
  // A smooth gradient moves through each full-width ribbon. The grain is
  // composited only inside the ribbon, never across the background or cards.
  for(const c of visibleCords){ctx.strokeStyle=ribbonGradient(ctx,c,t);ctx.globalAlpha=1;ctx.lineWidth=13.3*c.weight;ctx.stroke(c.path)}
  animateTrace(ctx,now);
  ctx.setTransform(canvasDpr,0,0,canvasDpr,0,0);
  const pattern=ctx.grainPattern||(ctx.grainPattern=ctx.createPattern(noiseTile(),'repeat'));
  if(pattern){const grainScale=Math.max(.7,Math.min(1.25,scale));const drift=motion?Math.floor(t*.009)%160:0;
    pattern.setTransform(new DOMMatrix().translate(0,drift).scale(grainScale));
    ctx.globalCompositeOperation='source-atop';ctx.globalAlpha=.72;ctx.fillStyle=pattern;ctx.fillRect(0,0,canvasW,canvasH);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over'}
}
function drawFlow(now){flowFrame=0;if(view!=='tree'||document.hidden||document.body.classList.contains('picker-open'))return;if(!baseFrame&&!(tourFrame&&flight)&&now-lastFlowPaint>8&&(!mobile()||now-lastFlowPaint>=28))paintFlow(now);if(!reduceMotion.matches)flowFrame=requestAnimationFrame(drawFlow)}

function wakeFlow(){if(!flowFrame&&view==='tree'&&!document.hidden&&!document.body.classList.contains('picker-open'))flowFrame=requestAnimationFrame(drawFlow)}
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(flowFrame);flowFrame=0}else wakeFlow()});
reduceMotion.addEventListener('change',()=>{cancelAnimationFrame(flowFrame);flowFrame=0;wakeFlow()});
function updateTransform(sync=false){
  const stage=$('stage');stage.style.transform='translate3d('+tx+'px,'+ty+'px,0) scale('+scale+')';const zoomText=Math.round(scale*100)+'%';if($('zoomLabel').textContent!==zoomText)$('zoomLabel').textContent=zoomText;
  if(sync===true){
    if(baseFrame){cancelAnimationFrame(baseFrame);baseFrame=0}
    drawBase();paintFlow(performance.now());wakeFlow();
  }else if(!baseFrame)baseFrame=requestAnimationFrame(()=>{baseFrame=0;drawBase();paintFlow(performance.now());wakeFlow()});
  if(!raf)raf=requestAnimationFrame(()=>{raf=0;const v=$('viewport'),w=v.clientWidth,h=v.clientHeight;
    document.querySelectorAll('.node').forEach(el=>{const p=positions[el.dataset.node];if(!p)return;const visible=p.x*scale+tx+p.w*scale>-24&&p.x*scale+tx<w+24&&p.y*scale+ty+p.h*scale>-24&&p.y*scale+ty<h+24;
      if(visible&&!el.querySelector('.avatar')){el.querySelector('.portrait-slot').innerHTML=avatar(get(el.dataset.node));el.classList.add('out');requestAnimationFrame(()=>{if(el.isConnected)el.classList.remove('out')})}else el.classList.toggle('out',!visible);
    })
  })
}
function cancelCamera(){if(cameraFrame){cancelAnimationFrame(cameraFrame);cameraFrame=0}if(inertiaFrame){cancelAnimationFrame(inertiaFrame);inertiaFrame=0}}
function cameraTo(x,y,s,animate=true){cancelCamera();const from={x:tx,y:ty,s:scale};if(!animate||reduceMotion.matches){tx=x;ty=y;scale=s;updateTransform();return}
  const begin=performance.now(),duration=630;function step(now){const a=Math.min(1,(now-begin)/duration),e=1-Math.pow(1-a,3);tx=from.x+(x-from.x)*e;ty=from.y+(y-from.y)*e;scale=from.s+(s-from.s)*e;updateTransform();if(a<1)cameraFrame=requestAnimationFrame(step);else cameraFrame=0}cameraFrame=requestAnimationFrame(step);
}
function fit(animate=true){let v=$('viewport');if(!v.clientWidth)return;const s=Math.max(.22,Math.min(1.16,(v.clientWidth-18)/stageW,(v.clientHeight-28)/stageH));cameraTo((v.clientWidth-stageW*s)/2,Math.max(0,(v.clientHeight-stageH*s)/2),s,animate)}
function initialFit(){fit(false);if(mobile()){let v=$('viewport'),s=Math.min(.87,Math.max(.74,(v.clientHeight-18)/stageH)),p=positions[selected];cameraTo(v.clientWidth/2-(p?.cx||stageW/2)*s,v.clientHeight*.52-(p?.cy||stageH/2)*s,s,false)}}
function zoom(f,x=$('viewport').clientWidth/2,y=$('viewport').clientHeight/2){cancelCamera();let ns=Math.max(.22,Math.min(2.1,scale*f));tx=x-(x-tx)*ns/scale;ty=y-(y-ty)*ns/scale;scale=ns;updateTransform()}
function focus(id,animate=true){let p=positions[id],v=$('viewport');if(!p||!v.clientWidth)return;const ns=mobile()&&scale<.72?.78:scale;cameraTo(v.clientWidth/2-p.cx*ns,v.clientHeight/2-p.cy*ns,ns,animate)}
function select(id,openDetails=false,center=true){endPath();if(!get(id))return;selected=id;profileTab='Details';if(view!=='tree'){setView('tree',false);layout()}document.querySelectorAll('.node').forEach(el=>{el.classList.toggle('selected',el.dataset.node===id);el.querySelector('.node-dot')?.remove();if(el.dataset.node===id)el.insertAdjacentHTML('afterbegin','<i class="node-dot"></i>')});renderInspector();$('inspector').scrollTop=0;if(center)focus(id);if(openDetails&&(mobile()||document.body.classList.contains('immersive')))showProfile(id)}
function info(icon,label,value){return '<div class="info-row"><span class="info-icon">'+icon+'</span><div><strong>'+esc(label)+'</strong><p>'+esc(value||'Not added')+'</p></div></div>'}
function profileContent(p,tab=profileTab,withTabs=true){const rel=related(p);let body='';if(tab==='Details')body=info('♙','Role',p.role||'Family member')+info('◷','Born',p.birth||'Not added')+(p.death?info('◷','Passed away',p.death):'')+info('⌖','Location',p.location)+info('◈','About',p.bio);else if(tab==='Timeline')body=(p.birth?info('◷','Born',p.birth):'')+(p.death?info('◷','Passed away',p.death):'')||'<p class="modal-note">No dates have been added.</p>';else if(tab==='Media')body='<div class="gallery-item">'+avatar(p)+'</div>';return '<div class="profile-top">'+avatar(p)+'<div><h2>'+esc(p.name)+'</h2><span class="tag '+(p.role==='You'?'you':'')+'">'+esc(p.role||'Family member')+'</span><p>'+esc(years(p))+'</p></div></div><button class="primary quick-connect" data-connect="'+esc(p.id)+'">＋ Add connection</button>'+(withTabs?'<div class="profile-tabs">'+['Details','Relations','Timeline','Media'].map(t=>'<button data-tab="'+t+'" class="'+(t===tab?'active':'')+'">'+t+'</button>').join('')+'</div>':'')+body+((tab==='Details'||tab==='Relations')?'<div class="section-title"><h3>Family connections</h3><span>'+rel.length+' people</span></div>'+(rel.length?rel.map(([q,r])=>'<button class="relation-row" data-jump="'+esc(q.id)+'">'+avatar(q)+'<div><strong>'+esc(q.name)+'</strong><small>'+esc(r)+'</small></div><span class="chev">›</span></button>').join(''):'<p class="modal-note">No connections yet.</p>'):'')+'<button class="edit-btn color-profile" data-appearance="'+esc(p.id)+'"><i style="background:'+esc(displayedMemberColor(p))+'"></i> Connection color</button><button class="edit-btn" data-edit="'+esc(p.id)+'">Edit profile</button>'}
function renderInspector(){let p=get(selected);if(p)$('inspector').innerHTML=profileContent(p)}
function showProfile(id){let p=get(id);if(!p)return;openModal('Family member',profileContent(p,'Details',false),'profile')}
function setView(v,render=true){endPath();view=v;document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===v));$('treeView').hidden=v!=='tree';$('otherView').hidden=v==='tree';if(v==='tree'){if(render){layout();renderInspector();requestAnimationFrame(initialFit)}}else{cancelCamera();cancelAnimationFrame(flowFrame);flowFrame=0;renderView()}}
function renderView(){let el=$('otherView'),title={members:'Family members',relations:'Family relations',timeline:'Family timeline',gallery:'Family gallery'}[view],desc={members:'Explore and manage every member of your family.',relations:'See how everyone is connected across generations.',timeline:'Follow the milestones in your family history.',gallery:'A collection of familiar faces.'}[view];el.innerHTML='<div class="view-header"><div><h1>'+title+'</h1><p>'+desc+'</p></div>'+(view==='members'?'<button class="primary" id="viewAdd">＋ Add member</button>':'')+'</div><div id="viewContent"></div>';if(view==='members'){el.querySelector('#viewAdd').onclick=()=>quickConnect(selected);$('viewContent').innerHTML='<div class="filter-bar"><input id="memberSearch" type="search" placeholder="Search by name or relationship" aria-label="Search family members"><select id="genFilter" aria-label="Generation"><option value="">All generations</option>'+gens().map(g=>'<option value="'+g+'">Generation '+(g+1)+'</option>').join('')+'</select></div><div class="member-grid" id="memberGrid"></div>';$('memberSearch').oninput=memberList;$('genFilter').onchange=memberList;memberList()}else if(view==='relations'){$('viewContent').innerHTML='<div class="relation-grid">'+pairs().map(([a,b,r])=>'<button class="relation-box" data-jump="'+esc(b.id)+'">'+avatar(a)+'<span class="connector">⌁</span>'+avatar(b)+'<p>'+esc(a.name.split(' ')[0])+' & '+esc(b.name.split(' ')[0])+'<small>'+esc(r)+'</small></p></button>').join('')+'</div>'}else if(view==='timeline'){let events=members.flatMap(p=>[p.birth?[p,p.birth,'Born']:null,p.death?[p,p.death,'Remembering']:null].filter(Boolean)).sort((a,b)=>parseInt(a[1])-parseInt(b[1]));$('viewContent').innerHTML=events.length?'<div class="timeline">'+events.map(([p,y,t])=>'<button data-jump="'+esc(p.id)+'" class="event" style="width:100%;text-align:left">'+avatar(p)+'<div><p>'+esc(y)+'</p><h3>'+esc(p.name)+'</h3><p>'+t+'</p></div></button>').join('')+'</div>':'<div class="empty">Add birth years to start your family timeline.</div>'}else if(view==='gallery'){$('viewContent').innerHTML='<div class="gallery-grid">'+members.filter(p=>p.photoUrl||p.photo||p.crop).map(p=>'<button class="gallery-item" data-gallery="'+esc(p.id)+'">'+avatar(p)+'<span>'+esc(p.name)+'</span></button>').join('')+'</div>'}}
function memberList(){const query=$('memberSearch').value.toLowerCase(),g=$('genFilter').value;const list=members.filter(p=>(g===''||p.gen===+g)&&(p.name+' '+p.role).toLowerCase().includes(query));$('memberGrid').innerHTML=list.length?list.map(p=>'<button class="member-card" data-jump="'+esc(p.id)+'">'+avatar(p)+'<h3>'+esc(p.name)+'</h3><p>'+esc(p.role||'Family member')+' · Gen '+(p.gen+1)+'</p><p>'+esc(years(p))+'</p><span class="open-link">View in tree</span></button>').join(''):'<div class="empty">No members match your search.</div>'}
function openModal(title,html,type=''){lastFocus=document.activeElement;modalType=type;$('modalTitle').textContent=title;$('modalBody').innerHTML=html;$('modal').hidden=false;$('closeModal').focus()}
function closeModal(){$('modal').hidden=true;modalType='';lastFocus?.focus?.();if(pendingRemote&&!route.length){const next=pendingRemote;pendingRemote=null;applyRemoteData(next)}}
function search(){openModal('Find a family member','<input id="searchInput" class="field" type="search" placeholder="Name or relationship" style="width:100%" aria-label="Search members"><div class="search-results" id="searchResults"></div>','search');function results(){let q=$('searchInput').value.toLowerCase();$('searchResults').innerHTML=members.filter(p=>(p.name+' '+p.role).toLowerCase().includes(q)).map(p=>'<button data-jump="'+esc(p.id)+'">'+avatar(p)+'<div><strong>'+esc(p.name)+'</strong><small>'+esc(p.role)+'</small></div></button>').join('')||'<p class="modal-note">No matching members.</p>'}$('searchInput').oninput=results;results();$('searchInput').focus()}
const connections={
 Son:['child','m'],Daughter:['child','f'],
 Father:['parent','m'],Mother:['parent','f'],
 Husband:['partner','m'],Wife:['partner','f']
};
function choicesFor(p){
 const known=parents(p);
 return Object.keys(connections).filter(label=>{
  const [type,terms]=connections[label];
  if(type==='partner')return !get(p.spouse);
  if(type==='child')return p.gen<19;
  return known.length<2 && (p.gen>0||members.every(q=>q.gen<19)) &&
   !known.some(q=>kinTerm(q,'m','f','')===terms);
 });
}
function linkRelative(p,label,name,includePartner){
 if(!name.trim()||!choicesFor(p).includes(label))return;
 const [type,terms]=connections[label],id=crypto.randomUUID();
 const next={id,name:name.trim(),role:p.role==='You'?label:label+' of '+p.name,terms,gen:p.gen,parents:[],birth:'',death:''};
 if(type==='parent'){
  if(!p.gen)members.forEach(q=>q.gen++);
  next.gen=p.gen-1;
  p.parents=[...(p.parents||[]),id];
 }else if(type==='child'){
  next.gen++;
  next.parents=[p.id];
  if(includePartner&&get(p.spouse))next.parents.push(p.spouse);
 }else{
  p.spouse=id;
  next.spouse=p.id;
 }
 members.splice(type==='partner'?members.indexOf(p)+1:members.length,0,next);
 const root=members.find(q=>q.role==="You");
 const role=root&&kinship(root.id,id);
 if(role)next.role=role[0].toUpperCase()+role.slice(1);
 return id;
}
function canLinkExisting(p,label,q,includePartner=false){
 if(!p||!q||p.id===q.id||!choicesFor(p).includes(label))return false;
 const [type,terms]=connections[label];
 if(kinTerm(q,'m','f',terms)!==terms)return false;
 if(type==='partner')return q.gen===p.gen&&!get(q.spouse)&&
  !ancestorsOf(p.id).has(q.id)&&!ancestorsOf(q.id).has(p.id)&&
  !sibling(p).some(s=>s.id===q.id);
 const parent=type==='parent'?q:p,child=type==='parent'?p:q;
 if(parent.gen>=child.gen||ancestorsOf(parent.id).has(child.id))return false;
 const ids=new Set(child.parents||[]);
 if(ids.has(parent.id))return false;
 ids.add(parent.id);
 if(type==='child'&&includePartner&&get(p.spouse)){
  const other=get(p.spouse);
  if(other.id===child.id||other.gen>=child.gen||ancestorsOf(other.id).has(child.id))return false;
  ids.add(other.id);
 }
 return ids.size<=2;
}
function linkExisting(p,label,q,includePartner){
 if(!canLinkExisting(p,label,q,includePartner))return;
 const [type,terms]=connections[label];
 if(type==='partner'){p.spouse=q.id;q.spouse=p.id;members.splice(members.indexOf(q),1);members.splice(members.indexOf(p)+1,0,q)}
 else{
  const parent=type==='parent'?q:p,child=type==='parent'?p:q;
  child.parents=[...new Set([...(child.parents||[]),parent.id,...(type==='child'&&includePartner&&get(p.spouse)?[p.spouse]:[])])];
 }
 if(!kinTerm(q,'m','f',''))q.terms=terms;
 const root=members.find(m=>m.role==='You');
 if(root&&(!q.role||q.role==='Family member')){
  const relation=kinship(root.id,q.id);
  if(relation)q.role=relation[0].toUpperCase()+relation.slice(1);
 }
 return q.id;
}
const cloud=window.FamilyCloud;
function updateCloudUI(state=cloud?.getState?.()||{}){
 const badge=$('liveBadge');
 if(badge){
  const st=state.status||'offline';
  badge.dataset.status=st;
  badge.textContent=st==='live'?'Live':st==='connecting'?'Connecting':'Offline';
 }
 const btn=$('authOpen'),lbl=$('authLabel'),foot=$('workspaceFootnote');
 if(btn&&lbl){
  const signed=Boolean(state.user),editor=Boolean(state.isEditor);
  btn.dataset.signedIn=String(signed);
  btn.dataset.editor=String(editor);
  btn.title=editor?'Signed in as editor ('+(state.user?.email||'')+')':signed?'Signed in (view only)':'Sign in to edit';
  btn.setAttribute('aria-label',btn.title);
  lbl.textContent=editor?'Editing':signed?'Account':'Sign in';
 }
 if(foot){
  foot.textContent=state.isEditor?'Live Supabase · Editor mode':state.status==='live'?'Live Supabase · View only':'Offline cache · Reconnecting';
 }
}
function requireEditor(action='make changes'){
 if(cloud?.canEdit?.())return true;
 const st=cloud?.getState?.()||{};
 if(st.user){
  openAuthModal('You are signed in as '+st.user.email+', which is currently view-only. Add this user to public.family_editors in Supabase to '+action+'.');
 }else{
  openAuthModal('Viewing the family tree is public. Sign in with an authorized editor account to '+action+'.');
 }
 return false;
}
function applyRemoteData(data){
 if(!data||!Array.isArray(data.members)||!data.members.length)return;
 members=data.members;
 if(!get(selected))selected=members.find(m=>m.id==='nitesh')?.id||members[0].id;
 save();
 if(view==='tree'){stats();layout();renderInspector();if(!$('picker').hidden)renderArc()}
 else{stats();renderView()}
}
function openAuthModal(notice=''){
 const st=cloud?.getState?.()||{};
 if(st.user){
  const email=esc(st.user.email||'');
  const sql=`insert into public.family_editors (user_id, email, role)\nselect id, email, 'editor' from auth.users\nwhere lower(email) = lower('${String(st.user.email||'').replace(/'/g,"''")}');`;
  const statusHtml=st.isEditor
   ?'<div class="auth-status ok"><strong>Editor access active</strong><br>Signed in as '+email+(st.editorRole?' ('+esc(st.editorRole)+')':'')+'. All edits and portrait uploads save live to Supabase.</div>'
   :'<div class="auth-status"><strong>Signed in (view only)</strong><br>'+email+' does not have edit permissions yet.'+(notice?'<br>'+esc(notice):'')+'<br>To grant edit access, run this in Supabase SQL Editor:<code class="code-snippet">'+esc(sql)+'</code></div>';
  openModal('Family account',
   statusHtml+
   '<div class="cloud-meta"><span>Database: <b>'+esc(st.status==='live'?'Connected (Live)':'Offline')+'</b></span><span>·</span><span>Bucket: <b>'+esc(st.bucket||'portraits')+'</b></span></div>'+
   '<div class="form-actions"><button type="button" class="subtle-btn" id="recheckEditor">Refresh access</button><button type="button" class="primary" id="signOutBtn">Sign out</button></div>','auth');
  $('recheckEditor').onclick=async()=>{
   try{
    $('recheckEditor').disabled=true;
    const res=await cloud.refreshEditorRole();
    updateCloudUI(cloud.getState());
    openAuthModal(res.isEditor?'':'Still view-only — add this account in public.family_editors first.');
    if(res.isEditor)toast('Editor access enabled');
   }catch(err){toast(err.message||'Could not refresh access.')}
  };
  $('signOutBtn').onclick=async()=>{
   try{await cloud.signOut();updateCloudUI(cloud.getState());closeModal();toast('Signed out')}
   catch(err){toast(err.message||'Could not sign out.')}
  };
  return;
 }
 let mode='signin';
 function render(){
  const isSignup=mode==='signup';
  openModal(isSignup?'Create family account':'Sign in to edit',
   (notice?'<div class="auth-notice">'+esc(notice)+'</div>':'')+
   '<form id="authForm" class="auth-form" method="post">'+
   '<div class="form-field"><label for="authEmail">Email</label><input id="authEmail" name="email" type="email" autocomplete="username" spellcheck="false" enterkeyhint="next" required></div>'+
   '<div class="form-field"><label for="authPassword">Password</label><div class="auth-password-wrap"><input id="authPassword" name="password" type="password" autocomplete="'+(isSignup?'new-password':'current-password')+'" minlength="6" enterkeyhint="done" required><button type="button" class="pw-toggle" id="toggleAuthPw" aria-pressed="false" aria-label="Show password">Show</button></div></div>'+
   '<div id="authMsg" class="auth-status" role="status" aria-live="polite" hidden></div>'+
   '<button class="primary" id="authSubmit" type="submit">'+(isSignup?'Create account':'Sign in')+'</button>'+
   '<div class="auth-links"><button type="button" class="link-btn" id="switchAuthMode">'+(isSignup?'Already have an account? Sign in':'Need an account? Create one')+'</button>'+
   (isSignup?'':'<button type="button" class="link-btn" id="forgotPwBtn">Forgot password?</button>')+'</div>'+
   '<p class="modal-note">Public viewers can browse the tree without signing in. Authorized family editors can add, edit, delete, and upload portraits live.</p></form>','auth');
  $('toggleAuthPw').onclick=()=>{
   const inp=$('authPassword'),show=inp.type==='password';
   inp.type=show?'text':'password';
   $('toggleAuthPw').setAttribute('aria-pressed',String(show));
   $('toggleAuthPw').textContent=show?'Hide':'Show';
   $('toggleAuthPw').setAttribute('aria-label',show?'Hide password':'Show password');
  };
  $('switchAuthMode').onclick=()=>{mode=isSignup?'signin':'signup';render()};
  if($('forgotPwBtn'))$('forgotPwBtn').onclick=async()=>{
   const email=$('authEmail').value.trim(),msg=$('authMsg');
   if(!email){msg.hidden=false;msg.className='auth-status err';msg.textContent='Enter your email address first, then click Forgot password.';$('authEmail').focus();return}
   try{
    await cloud.resetPassword(email);
    msg.hidden=false;msg.className='auth-status ok';msg.textContent='Password reset email sent to '+email+'.';
   }catch(err){msg.hidden=false;msg.className='auth-status err';msg.textContent=err.message||'Could not send reset email.'}
  };
  $('authForm').onsubmit=async e=>{
   e.preventDefault();
   const email=$('authEmail').value.trim(),pw=$('authPassword').value,btn=$('authSubmit'),msg=$('authMsg');
   btn.disabled=true;btn.textContent=isSignup?'Creating...':'Signing in...';msg.hidden=true;
   try{
    if(isSignup){
     const res=await cloud.signUp(email,pw);
     updateCloudUI(cloud.getState());
     if(res.needsConfirmation){
      msg.hidden=false;msg.className='auth-status ok';msg.textContent='Account created! Check '+email+' to confirm your email, then sign in.';
      btn.disabled=false;btn.textContent='Create account';
     }else{
      openAuthModal();toast('Account created');
     }
    }else{
     const state=await cloud.signIn(email,pw);
     updateCloudUI(state);
     if(state.isEditor){closeModal();toast('Signed in · Live editing enabled')}
     else openAuthModal();
    }
   }catch(err){
    msg.hidden=false;msg.className='auth-status err';msg.textContent=err.message||'Authentication failed.';
    btn.disabled=false;btn.textContent=isSignup?'Create account':'Sign in';
   }
  };
  $('authEmail').focus();
 }
 render();
}
function quickConnect(id){
 if(!requireEditor('add or link family connections'))return;
 const p=get(id),partner=get(p.spouse),options=choicesFor(p);
 openModal('Add connection','<form id="quickForm"><p>Who would you like to connect to <strong>'+esc(p.name)+'</strong>?</p>'+
 '<div class="quick-grid">'+options.map(label=>'<button type="button" aria-pressed="false">'+label+'</button>').join('')+'</div>'+
 (options.length?'':'<p>No more direct connections available for this card.</p>')+
 '<section id="quickFields" hidden><div class="quick-mode" role="group" aria-label="Choose member source"><button type="button" id="newConnect" aria-pressed="true">New member</button><button type="button" id="existingConnect" aria-pressed="false">Existing member</button></div>'+
 '<div class="form-field" id="quickNew"><label for="quickName">Full name</label><input id="quickName" required maxlength="80" autocomplete="off"></div>'+
 '<div id="quickExisting" hidden><div class="form-field"><label for="quickSearch">Find family member</label><input id="quickSearch" type="search" placeholder="Search name or role" autocomplete="off"></div>'+
 '<div class="quick-results" role="group" aria-label="Matching members" id="quickResults"></div><p class="modal-note" id="quickHint"></p></div>'+
 '<label id="coParent" hidden><input type="checkbox" id="includePartner"> Also link '+esc(partner?.name)+' as a parent</label>'+
 '<button class="primary" id="quickSave" type="submit"></button></section>'+
 '<button type="button" id="advancedAdd">Open full member form</button></form>','connect');
 document.querySelector('.modal-card').scrollTop=0;
 let label,existing=false,chosen=null;
 const buttons=$('quickForm').querySelectorAll('.quick-grid button');
 function updateResults(){
  if(!existing||!label)return;
  const eligible=members.filter(q=>canLinkExisting(p,label,q,$('includePartner').checked));
  if(!eligible.some(q=>q.id===chosen))chosen=null;
  const query=$('quickSearch').value.trim().toLowerCase();
  const results=eligible.filter(q=>(q.name+' '+(q.role||'')).toLowerCase().includes(query));
  $('quickResults').innerHTML=results.map(q=>'<button type="button" data-link-existing="'+esc(q.id)+'" aria-pressed="'+(q.id===chosen)+'">'+avatar(q)+'<span><strong>'+esc(q.name)+'</strong><small>'+esc(q.role||'Family member')+' · Gen '+(q.gen+1)+'</small></span></button>').join('');
  $('quickHint').textContent=!eligible.length?'No eligible members. Existing links, family generation and parent or partner limits are checked.':!results.length?'No matching names. Try another search.':chosen?'Selected: '+get(chosen).name:eligible.length+' eligible '+(eligible.length===1?'member':'members');
  $('quickResults').querySelectorAll('button').forEach(b=>b.onclick=()=>{chosen=b.dataset.linkExisting;updateResults()});
  $('quickSave').disabled=!chosen;
 }
 function setMode(value){
  existing=value;
  $('newConnect').setAttribute('aria-pressed',String(!existing));
  $('existingConnect').setAttribute('aria-pressed',String(existing));
  $('quickNew').hidden=existing;$('quickName').required=!existing;
  $('quickExisting').hidden=!existing;
  $('quickSave').textContent=(existing?'Connect ':'Add ')+label.toLowerCase();
  $('quickSave').disabled=existing&&!chosen;
  if(existing)updateResults();
 }
 buttons.forEach(button=>button.onclick=()=>{
  label=button.textContent;chosen=null;
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  $('quickFields').hidden=false;
  $('coParent').hidden=!partner||connections[label][0]!=='child';
  if($('coParent').hidden)$('includePartner').checked=false;
  setMode(existing);
 });
 $('newConnect').onclick=()=>setMode(false);
 $('existingConnect').onclick=()=>{setMode(true);$('quickSearch').focus()};
 $('quickSearch').oninput=updateResults;$('includePartner').onchange=updateResults;
 $('advancedAdd').onclick=()=>editMember();
 $('quickForm').onsubmit=async e=>{
  e.preventDefault();
  if(!requireEditor('save connections'))return;
  const previous=structuredClone(members);
  const saveBtn=$('quickSave'),includePartner=$('includePartner').checked;
  const [type]=connections[label];
  const wasGenZero=type==='parent'&&p.gen===0;
  const prevTarget=existing?structuredClone(get(chosen)):null;
  const added=existing?linkExisting(p,label,get(chosen),includePartner):linkRelative(p,label,$('quickName').value,includePartner);
  if(!added)return toast(existing?'Choose an eligible family member.':'Please enter a name.');
  saveBtn.disabled=true;saveBtn.textContent='Saving...';
  try{
   const fresh=existing
    ?await cloud.linkExistingRelation({
     anchorId:p.id,
     targetId:added,
     type,
     includePartner,
     partnerId:partner?.id,
     allMembers:members,
     targetTerms:get(added).terms!==prevTarget?.terms?get(added).terms:undefined,
     targetRole:get(added).role!==prevTarget?.role?get(added).role:undefined,
    })
    :await cloud.createMemberWithLinks({
     member:get(added),
     allMembers:members,
     type,
     anchorId:p.id,
     shiftGens:wasGenZero,
     includePartner,
    });
   members=fresh.members;save();
   selected=added;profileTab='Details';closeModal();
   if(view!=='tree')setView('tree',false);
   refresh();toast(existing?get(added).name+' connected as '+label.toLowerCase()+' of '+p.name:label+' added for '+p.name);
  }catch(err){
   members=previous;
   saveBtn.disabled=false;setMode(existing);
   toast(err.message||'Could not save connection.');
  }
 };
}
function editMember(id){
 if(!requireEditor('edit family profiles'))return;
 let p=get(id)||{name:'',role:'',gen:Math.max(0,...gens()),birth:'',death:'',parents:[]};
 let opts=(value,filter)=>'<option value="">None</option>'+members.filter(filter).map(q=>'<option value="'+esc(q.id)+'" '+(q.id===value?'selected':'')+'>'+esc(q.name)+'</option>').join('');
 openModal(id?'Edit family member':'Add family member','<form id="memberForm"><div class="form-grid"><div class="form-field wide"><label for="name">Full name</label><input id="name" required maxlength="80" value="'+esc(p.name)+'"></div><div class="form-field"><label for="role">Relationship / role</label><input id="role" maxlength="80" placeholder="e.g. Mother" value="'+esc(p.role)+'"></div><div class="form-field"><label for="gen">Generation</label><input type="number" id="gen" min="1" max="20" value="'+(p.gen+1)+'" required></div><div class="form-field"><label for="birth">Birth year</label><input id="birth" type="number" min="1000" max="2100" value="'+esc(p.birth)+'"></div><div class="form-field"><label for="death">Death year (optional)</label><input id="death" type="number" min="1000" max="2100" value="'+esc(p.death)+'"></div><div class="form-field"><label for="terms">Family terms</label><select id="terms">'+[['','From role'],['m','Uncle, father, son'],['f','Aunt, mother, daughter'],['n','Neutral']].map(([k,v])=>'<option value="'+k+'" '+(p.terms===k?'selected':'')+'>'+v+'</option>').join('')+'</select></div><div class="form-field"><label for="parent1">Parent 1</label><select id="parent1">'+opts(p.parents?.[0],q=>q.id!==id)+'</select></div><div class="form-field"><label for="parent2">Parent 2</label><select id="parent2">'+opts(p.parents?.[1],q=>q.id!==id)+'</select></div><div class="form-field wide"><label for="partner">Partner</label><select id="partner">'+opts(p.spouse,q=>q.id!==id)+'</select></div><div class="form-field wide"><label for="location">Location</label><input id="location" maxlength="100" value="'+esc(p.location)+'" placeholder="City, country"></div><div class="form-field wide"><label for="bio">About</label><textarea id="bio" rows="3" maxlength="500" placeholder="A little about this person">'+esc(p.bio)+'</textarea></div><div class="form-field wide"><label for="photo">Portrait (optional)</label><input id="photo" type="file" accept="image/png,image/jpeg,image/webp,image/gif"><span class="modal-note">Uploaded live to Supabase Storage. Up to 700 KB per image.</span></div></div><div class="form-actions">'+(id?'<button type="button" class="subtle-btn danger" id="deleteMember">Delete</button>':'')+'<button type="button" class="subtle-btn" id="cancelEdit">Cancel</button><button class="primary" id="saveMemberBtn" type="submit">Save member</button></div></form>','edit');
 $('cancelEdit').onclick=closeModal;
 if(id)$('deleteMember').onclick=async()=>{
  if(!requireEditor('delete members'))return;
  if(members.length===1){toast('Keep at least one member in the tree.');return}
  if(!confirm('Delete '+p.name+' and their connections from this tree?'))return;
  $('deleteMember').disabled=true;
  try{
   const fresh=await cloud.deleteMember(id,p.photoPath);
   members=fresh.members;
   if(selected===id||!get(selected))selected=members[0].id;
   save();closeModal();refresh();toast('Member removed');
  }catch(err){
   $('deleteMember').disabled=false;
   toast(err.message||'Could not delete member.');
  }
 };
 $('memberForm').onsubmit=async e=>{
  e.preventDefault();
  if(!requireEditor('save member profiles'))return;
  let gen=+$('gen').value-1,pa=[...new Set([$('parent1').value,$('parent2').value].filter(Boolean))],sp=$('partner').value,birth=$('birth').value,death=$('death').value;
  let name=$('name').value.trim();
  if(!name)return toast('Please enter a name.');
  if(pa.some(x=>get(x).gen>=gen))return toast('Parents must be in an earlier generation.');
  if(id&&members.some(q=>(q.parents||[]).includes(id)&&q.gen<=gen))return toast('A child must be in a later generation.');
  if(sp&&get(sp).gen!==gen)return toast('Partners must share a generation.');
  if(sp&&get(sp).spouse&&get(sp).spouse!==id)return toast('That member already has a partner.');
  if(birth&&death&&+death<+birth)return toast('Death year cannot be before birth year.');
  let file=$('photo').files[0];
  if(file){
   if(file.size>700*1024)return toast('Please select a portrait under 700 KB.');
   if(!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type))return toast('Please select a PNG, JPEG, WebP or GIF.');
  }
  const btn=$('saveMemberBtn');btn.disabled=true;btn.textContent='Saving...';
  const previous=structuredClone(members);
  const oldSpouseId=p.spouse||null;
  const oldSpouseOfNewSpouseId=sp?members.find(q=>q.spouse===(id||'')&&q.id!==sp)?.id||null:null;
  let newId=id||crypto.randomUUID(),photoUrl=p.photoUrl||'',photoPath=p.photoPath||'',oldPhotoToDelete=null;
  try{
   if(file){
    const uploaded=await cloud.uploadPortrait(newId,file);
    oldPhotoToDelete=photoPath;
    photoUrl=uploaded.photoUrl;
    photoPath=uploaded.photoPath;
   }
   let next={...p,id:newId,name,terms:$('terms').value,role:$('role').value.trim()||'Family member',gen,birth,death,parents:pa,spouse:sp||undefined,location:$('location').value.trim(),bio:$('bio').value.trim(),photoUrl,photoPath,photo:undefined};
   members.forEach(q=>{if(q.spouse===newId&&q.id!==sp)delete q.spouse;if(q.id===sp)q.spouse=newId});
   if(id)members=members.map(q=>q.id===id?next:q);else members.push(next);
   const fresh=await cloud.saveMember({member:next,isNew:!id,oldSpouseId,oldSpouseOfNewSpouseId,allMembers:members});
   if(oldPhotoToDelete)await cloud.deletePortrait(oldPhotoToDelete);
   members=fresh.members;selected=newId;save();closeModal();refresh();toast('Family member saved');
  }catch(err){
   members=previous;
   btn.disabled=false;btn.textContent='Save member';
   toast(err.message||'Could not save member.');
  }
 };
}
function refresh(){endPath();stats();if(view==='tree'){layout();renderInspector();initialFit();focus(selected)}else renderView()}
function showAppearance(id=selected){
  const current=get(id)||get(selected)||members[0];
  const editor=cloud?.canEdit?.();
  openModal('Appearance',
    '<div class="appearance-group"><h3>Theme</h3><div class="theme-options">'+
    [['dark','Dark','◐'],['light','Light','☀'],['system','System','◉']].map(([value,label,icon])=>'<button type="button" class="theme-option '+(appearancePrefs.theme===value?'chosen':'')+'" data-theme-choice="'+value+'" aria-pressed="'+(appearancePrefs.theme===value)+'"><span class="theme-preview '+value+'"><i></i><b></b><i></i></span><span>'+icon+' '+label+'</span></button>').join('')+
    '</div></div><div class="appearance-group"><h3>Connection palette</h3><p class="modal-note">Choose a ribbon palette, or assign a stable color to every family member automatically.</p><div class="palette-options">'+Object.entries(paletteLabels).map(([key,label])=>'<button class="palette-option '+(appearancePrefs.palette===key?'chosen':'')+'" data-palette-choice="'+key+'" aria-pressed="'+(appearancePrefs.palette===key)+'"><span class="palette-preview" style="background:linear-gradient(95deg,'+paletteColors[key].join(',')+')"></span><span>'+label+'</span></button>').join('')+'</div></div>'+
    '<div class="appearance-group"><h3>Personal connection color</h3><p class="modal-note">Set a member’s own color to override the palette. Their incoming and outgoing ribbons blend naturally into it.'+(editor?' Saved live for everyone.':' Sign in as an editor to save permanently.')+'</p><div class="form-field"><label for="appearanceMember">Family member</label><select id="appearanceMember">'+members.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===current.id?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></div><div class="custom-color-row"><label for="memberColorInput">Connection color</label><input type="color" id="memberColorInput" aria-label="Member connection color"><span id="colorHex"></span><button class="subtle-btn" id="autoMemberColor">Automatic</button></div><div id="customRibbonPreview" class="custom-ribbon-preview"></div><p class="modal-note" id="colorStatus"></p></div><div class="form-actions"><button class="subtle-btn" id="resetAppearance">Reset appearance</button><button class="primary" id="doneAppearance">Done</button></div>','appearance');
  let colorTimer;
  function updateSwatches(){const p=get($('appearanceMember').value),c=displayedMemberColor(p);$('memberColorInput').value=c;$('colorHex').textContent=c.toUpperCase();$('customRibbonPreview').style.background='linear-gradient(95deg,'+paletteColors[appearancePrefs.palette][0]+','+c+','+paletteColors[appearancePrefs.palette].at(-1)+')';$('colorStatus').textContent=validColor(p.connectionColor)?'Using a custom color for '+p.name+'.':'No personal override — using the selected palette.'}
  function markChoices(){document.querySelectorAll('[data-theme-choice]').forEach(b=>{const active=b.dataset.themeChoice===appearancePrefs.theme;b.classList.toggle('chosen',active);b.setAttribute('aria-pressed',active)});document.querySelectorAll('[data-palette-choice]').forEach(b=>{const active=b.dataset.paletteChoice===appearancePrefs.palette;b.classList.toggle('chosen',active);b.setAttribute('aria-pressed',active)});updateSwatches()}
  $('modalBody').querySelectorAll('[data-theme-choice]').forEach(b=>b.onclick=()=>{appearancePrefs.theme=b.dataset.themeChoice;updateAppearance();markChoices()});
  $('modalBody').querySelectorAll('[data-palette-choice]').forEach(b=>b.onclick=()=>{appearancePrefs.palette=b.dataset.paletteChoice;updateAppearance();markChoices()});
  $('appearanceMember').onchange=updateSwatches;
  $('memberColorInput').oninput=()=>{const p=get($('appearanceMember').value),col=$('memberColorInput').value;p.connectionColor=col;save();updateAppearance();updateSwatches();if(cloud?.canEdit?.()){clearTimeout(colorTimer);colorTimer=setTimeout(()=>cloud.updateColor(p.id,col).catch(err=>toast(err.message||'Could not save color.')),260)}};
  $('autoMemberColor').onclick=async()=>{const p=get($('appearanceMember').value);delete p.connectionColor;save();updateAppearance();updateSwatches();if(cloud?.canEdit?.()){try{await cloud.updateColor(p.id,null)}catch(err){toast(err.message||'Could not clear color.')}}else toast('Preview only — sign in to save for everyone.')};
  $('resetAppearance').onclick=async()=>{if(confirm('Reset theme, palette and custom member colors?')){appearancePrefs={...defaultAppearance};members.forEach(p=>delete p.connectionColor);save();updateAppearance();markChoices();if(cloud?.canEdit?.()){try{await Promise.all(members.map(p=>cloud.updateColor(p.id,null)))}catch(err){toast(err.message||'Could not reset saved colors.')}}toast('Appearance restored')}};
  $('doneAppearance').onclick=closeModal;updateSwatches();
}
function settings(){
 const st=cloud?.getState?.()||{};
 openModal('Settings',
  '<p class="modal-note">Connected live to Supabase ('+esc(st.projectRef||'unconfigured')+'). Everyone with the link can view; signed-in editors can add, edit, delete, and upload portraits to Supabase Storage.</p>'+
  '<div class="settings-row"><div><h3>Family account</h3><p>'+(st.isEditor?'Signed in as '+esc(st.user?.email||'')+' (Editor)':st.user?'Signed in as '+esc(st.user?.email||'')+' (View only)':'Sign in to edit members and upload portraits.')+'</p></div><button class="subtle-btn" id="settingsAuth">'+(st.user?'Account':'Sign in')+'</button></div>'+
  '<div class="settings-row"><div><h3>Appearance</h3><p>Choose a theme and personalize ribbon colors.</p></div><button class="subtle-btn" data-appearance>Customize</button></div>'+
  '<div class="settings-row"><div><h3>Export family data</h3><p>Download a backup of members and relationships.</p></div><button class="subtle-btn" id="export">Export</button></div>'+
  '<div class="settings-row"><div><h3>Import family data</h3><p>Restore a JSON backup, replacing the live tree.</p></div><button class="subtle-btn" id="import">Import</button><input id="importFile" type="file" accept="application/json,.json" hidden></div>'+
  '<div class="settings-row"><div><h3>Reset demo</h3><p>Restore the 12 sample family members and live portraits.</p></div><button class="subtle-btn danger" id="reset">Reset</button></div>','settings');
 $('settingsAuth').onclick=()=>openAuthModal();
 $('export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(members,null,2)],{type:'application/json'}));let a=document.createElement('a');a.href=url;a.download='tiwari-family-tree.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Backup exported')};
 $('reset').onclick=async()=>{
  if(!requireEditor('reset the live family tree'))return;
  if(!confirm('Reset the live Supabase tree and restore the sample family?'))return;
  try{
   const fresh=await cloud.replaceAllMembers(structuredClone(seed));
   members=fresh.members;selected='nitesh';save();closeModal();refresh();toast('Demo restored');
  }catch(err){toast(err.message||'Could not reset tree.')}
 };
 $('import').onclick=()=>{if(!requireEditor('import a backup to Supabase'))return;$('importFile').click()};
 $('importFile').onchange=async()=>{
  if(!requireEditor('import a backup to Supabase'))return;
  try{
   let data=JSON.parse(await $('importFile').files[0].text());
   if(!Array.isArray(data)||!data.length||data.length>1000)throw Error();
   const ids=new Set(data.map(p=>p.id));
   if(ids.size!==data.length||data.some(p=>typeof p.id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(p.id)||typeof p.name!=='string'||!p.name.trim()||!Number.isInteger(p.gen)||p.gen<0||p.gen>19||!Array.isArray(p.parents)||p.parents.some(id=>!ids.has(id)||id===p.id)||p.spouse&&!ids.has(p.spouse)))throw Error();
   if(!confirm('Replace the live family tree in Supabase with the imported backup?'))return;
   const cleaned=data.map(p=>({...p,photoUrl:safePhotoUrl(p.photoUrl)?p.photoUrl:'',crop:Array.isArray(p.crop)&&p.crop.length===3&&p.crop.every(Number.isFinite)&&p.crop[2]>0?p.crop:undefined,photo:undefined}));
   const fresh=await cloud.replaceAllMembers(cleaned);
   members=fresh.members;selected=members[0].id;save();closeModal();refresh();toast('Backup restored live');
  }catch(err){toast(err?.message||'Invalid family tree backup.')}
 };
}
let pickerCloseTimer;
function openPicker(){endPath();clearTimeout(pickerCloseTimer);$('picker').classList.remove('closing');if(view!=='tree')setView('tree');pickerIndex=Math.max(0,members.findIndex(p=>p.id===selected));$('arcCards').replaceChildren();$('picker').hidden=false;document.body.classList.add('picker-open');renderArc();$('pickerClose').focus()}
function closePicker(){document.body.classList.remove('picker-open');wakeFlow();if(reduceMotion.matches){$('picker').hidden=true}else{$('picker').classList.add('closing');clearTimeout(pickerCloseTimer);pickerCloseTimer=setTimeout(()=>{$('picker').hidden=true;$('picker').classList.remove('closing')},280)}(mobile()&&!document.body.classList.contains('immersive')?$('mobilePicker'):$('pickerOpen')).focus()}
function turn(delta){pickerIndex=(pickerIndex+delta+members.length)%members.length;renderArc()}
function renderArc(drag=0){
let width=$('arcShell').clientWidth||innerWidth,height=$('arcShell').clientHeight||270;
let spacing=width*.194,size=Math.min(145,Math.max(62,width*.185)),top=Math.max(48,height*.19);
let k=Math.min(5,members.length),offsets=k===5?[-2,-1,0,1,2]:k===4?[-1,0,1,2]:k===3?[-1,0,1]:k===2?[0,1]:[0];
let container=$('arcCards'), old=new Map([...container.children].map(el=>[el.dataset.arc,el])),keep=new Set();
offsets.forEach(o=>{let idx=(pickerIndex+o+members.length)%members.length,p=members[idx],visual=o+drag/spacing,x=visual*spacing,y=top+Math.abs(visual)**1.66*height*.055,rot=visual*15,s=Math.max(.76,1.12-Math.abs(visual)*.115);
let transform='translate(-50%,0) translate('+x+'px,'+y+'px) rotate('+rot+'deg) scale('+s+')',el=old.get(p.id);
if(!el){el=document.createElement('button');el.className='arc-card';el.dataset.arc=p.id;el.title=p.name;el.setAttribute('aria-label','Focus on '+p.name);el.innerHTML=avatar(p);el.style.opacity='0';el.style.transform='translate(-50%,0) translate('+(x+(o<0?-spacing:o>0?spacing:0))+'px,'+(y+15)+'px) rotate('+rot+'deg) scale(.78)';container.append(el);requestAnimationFrame(()=>{if(el.isConnected){el.style.opacity='';el.style.transform=transform}})}else el.style.transform=transform;
el.className='arc-card '+(Math.abs(visual)<.5?'center':Math.abs(visual)>1.5?'edge':'');el.style.zIndex=String(7-Math.round(Math.abs(visual)*2));el.style.width=size+'px';keep.add(p.id)});
old.forEach((el,id)=>{if(!keep.has(id))el.remove()});
$('dots').innerHTML=Array.from({length:Math.min(5,members.length)},(_,i)=>'<i class="'+(i===pickerIndex%Math.min(5,members.length)?'active':'')+'"></i>').join('');
$('prev').disabled=members.length<=1;$('next').disabled=members.length<=1}

$('pickerOpen').onclick=openPicker;$('mobilePicker').onclick=openPicker;$('pickerClose').onclick=closePicker;document.querySelector('.picker-dismiss').onclick=closePicker;$('prev').onclick=()=>turn(-1);$('next').onclick=()=>turn(1);
let arcStart=null,arcMoved=false;
$('arcShell').addEventListener('pointerdown',e=>{if(e.target.closest('.arc-nav,.arc-handle'))return;arcStart={x:e.clientX,originX:e.clientX,y:e.clientY,id:e.pointerId};arcMoved=false});
$('arcShell').addEventListener('pointermove',e=>{if(!arcStart||e.pointerId!==arcStart.id)return;const dx=e.clientX-arcStart.x,dy=e.clientY-arcStart.y;if(Math.hypot(dx,dy)>9){arcMoved=true;$('arcShell').classList.add('dragging');$('arcShell').setPointerCapture(e.pointerId)}if(arcMoved&&Math.abs(e.clientX-arcStart.originX)>Math.abs(dy)*.55){const step=$('arcShell').clientWidth*.194;let offset=dx;while(Math.abs(offset)>step){const dir=offset>0?1:-1;pickerIndex=(pickerIndex-dir+members.length)%members.length;arcStart.x+=dir*step;offset=e.clientX-arcStart.x}renderArc(offset)}});
window.addEventListener('pointerup',e=>{if(!arcStart||e.pointerId!==arcStart.id)return;const dx=e.clientX-arcStart.x,dy=e.clientY-arcStart.y;$('arcShell').classList.remove('dragging');if(dy>65&&Math.abs(e.clientX-arcStart.originX)<70){closePicker();arcMoved=true}else if(Math.abs(dx)>28){turn(dx>0?-1:1);arcMoved=true}else renderArc();arcStart=null;setTimeout(()=>arcMoved=false,150)});
$('arcShell').addEventListener('pointercancel',()=>{arcStart=null;arcMoved=false;$('arcShell').classList.remove('dragging');renderArc()});
$('arcShell').addEventListener('wheel',e=>{e.preventDefault();if(!window.arcWheel){turn((e.deltaX||e.deltaY)>0?1:-1);window.arcWheel=setTimeout(()=>window.arcWheel=null,240)}},{passive:false});

let swipeStart=null;for(const el of [$('mobilePicker'),$('pickerOpen')]){el.addEventListener('pointerdown',e=>{swipeStart={x:e.clientX,y:e.clientY};el.setPointerCapture(e.pointerId)});el.addEventListener('pointerup',e=>{if(swipeStart&&swipeStart.y-e.clientY>20)openPicker();swipeStart=null})}
let pointers=new Map(),dragMoved=false,lastPinch=null,lastPoint=null,velocity={x:0,y:0},lastDragTime=0,wasPinch=false;
const viewport=$('viewport');
function boundCamera(){const margin=Math.min(95,viewport.clientWidth*.3),vertical=Math.min(95,viewport.clientHeight*.3);tx=Math.max(margin-stageW*scale,Math.min(viewport.clientWidth-margin,tx));ty=Math.max(vertical-stageH*scale,Math.min(viewport.clientHeight-vertical,ty))}
function inertia(vx,vy){if(reduceMotion.matches||Math.hypot(vx,vy)<.12)return;let last=performance.now(),start=last;function frame(t){const dt=Math.min(35,t-last);last=t;tx+=vx*dt;ty+=vy*dt;boundCamera();const decay=Math.exp(-dt/155);vx*=decay;vy*=decay;updateTransform();if(Math.hypot(vx,vy)>.025&&t-start<720)inertiaFrame=requestAnimationFrame(frame);else inertiaFrame=0}inertiaFrame=requestAnimationFrame(frame)}
viewport.addEventListener('pointerdown',e=>{if(e.button!==0&&e.pointerType==='mouse')return;cancelCamera();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===1){dragMoved=false;lastPoint={x:e.clientX,y:e.clientY};lastPinch=null;lastDragTime=performance.now();velocity={x:0,y:0};wasPinch=false}else{dragMoved=true;lastPinch=null;wasPinch=true}});
viewport.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){const [a,b]=[...pointers.values()],dist=Math.hypot(a.x-b.x,a.y-b.y),r=viewport.getBoundingClientRect(),mx=(a.x+b.x)/2-r.left,my=(a.y+b.y)/2-r.top;if(lastPinch&&lastPinch.dist>2){tx+=mx-lastPinch.x;ty+=my-lastPinch.y;zoom(dist/lastPinch.dist,mx,my)}lastPinch={dist,x:mx,y:my};dragMoved=true;wasPinch=true}else if(pointers.size===1&&lastPoint){let dx=e.clientX-lastPoint.x,dy=e.clientY-lastPoint.y;if(dragMoved||Math.hypot(dx,dy)>4){dragMoved=true;viewport.classList.add('dragging');try{viewport.setPointerCapture(e.pointerId)}catch{}const now=performance.now(),dt=Math.max(8,now-lastDragTime);velocity.x=velocity.x*.32+Math.max(-2.2,Math.min(2.2,dx/dt))*.68;velocity.y=velocity.y*.32+Math.max(-2.2,Math.min(2.2,dy/dt))*.68;lastDragTime=now;tx+=dx;ty+=dy;boundCamera();lastPoint={x:e.clientX,y:e.clientY};updateTransform()}}});
function endDrag(e){if(!pointers.has(e.pointerId))return;pointers.delete(e.pointerId);lastPinch=null;lastPoint=pointers.size?[...pointers.values()][0]:null;if(!pointers.size){viewport.classList.remove('dragging');if(e.type==='pointerup'&&e.pointerType==='touch'&&dragMoved&&!wasPinch&&performance.now()-lastDragTime<110)inertia(velocity.x,velocity.y);setTimeout(()=>dragMoved=false,110)}}
window.addEventListener('pointerup',endDrag);window.addEventListener('pointercancel',endDrag);viewport.addEventListener('wheel',e=>{e.preventDefault();let r=viewport.getBoundingClientRect();if(e.shiftKey){cancelCamera();tx-=e.deltaY;boundCamera();updateTransform()}else zoom(Math.exp(-e.deltaY*.0018),e.clientX-r.left,e.clientY-r.top)},{passive:false});
$('fit').onclick=fit;$('focus').onclick=()=>focus(selected);$('zoomIn').onclick=()=>zoom(1.2);$('zoomOut').onclick=()=>zoom(1/1.2);$('addMember').onclick=()=>quickConnect(selected);$('mobileAdd').onclick=()=>quickConnect(selected);$('authOpen').onclick=()=>openAuthModal();$('settingsOpen').onclick=settings;$('appearanceOpen').onclick=()=>showAppearance(selected);$('searchOpen').onclick=search;$('mainProfile').onclick=()=>{let id=get('nitesh')?.id||members[0].id;select(id,false);showProfile(id)};$('closeModal').onclick=closeModal;$('modal').addEventListener('click',e=>{if(e.target===$('modal'))closeModal()});
document.addEventListener('click',e=>{let btn=e.target.closest('button');if(!btn)return;if(btn.dataset.view)setView(btn.dataset.view);else if(btn.dataset.node&&!dragMoved)select(btn.dataset.node,true,false);else if(btn.dataset.arc&&!arcMoved){closePicker();select(btn.dataset.arc,false,true)}else if(btn.dataset.jump){if(!$('modal').hidden)closeModal();select(btn.dataset.jump,false,true)}else if(btn.hasAttribute('data-appearance'))showAppearance(btn.dataset.appearance||selected);else if(btn.dataset.connect)quickConnect(btn.dataset.connect);else if(btn.dataset.edit)editMember(btn.dataset.edit);else if(btn.dataset.tab){profileTab=btn.dataset.tab;renderInspector()}else if(btn.dataset.gallery){let p=get(btn.dataset.gallery);openModal(p.name,'<div class="gallery-item">'+avatar(p)+'</div><button class="edit-btn" data-jump="'+esc(p.id)+'">View in tree</button>','gallery')}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('modal').hidden)closeModal();else if(!$('picker').hidden)closePicker()}if(!$('picker').hidden){if(e.key==='ArrowRight'){e.preventDefault();turn(1)}if(e.key==='ArrowLeft'){e.preventDefault();turn(-1)}if(e.key==='Enter'&&e.target===$('pickerClose')){e.preventDefault();select(members[pickerIndex].id);closePicker()}}});
let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(view==='tree')route.length?showStep(true):initialFit();if(!$('picker').hidden)renderArc()},100)});
stats();layout();renderInspector();updateAppearance();updateCloudUI();requestAnimationFrame(initialFit);
if(cloud?.init){
 cloud.init({
  status:st=>updateCloudUI(st),
  auth:st=>updateCloudUI(st),
  remote:data=>{
   if(!$('modal').hidden||route.length){pendingRemote=data;return}
   applyRemoteData(data);
   toast('Family tree updated live');
  },
 }).then(res=>{
  if(res?.state)updateCloudUI(res.state);
  if(res?.loaded&&Array.isArray(res.members)&&res.members.length){
   applyRemoteData(res);
   requestAnimationFrame(initialFit);
  }
 });
}
