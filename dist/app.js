'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safePhotoUrl=u=>typeof u==='string'&&/^https:\/\/[^\s"'()<>\\]+$/i.test(u);
let members=[];
const PREFS='hierarchy-appearance-v1';
const cardStyles={gallery:'Gallery',ticket:'Heritage ticket',certificate:'Certificate',minimal:'Minimal',album:'Album View'};
const defaultAppearance={theme:'dark',palette:'rainbow',cardStyle:'gallery'};
let appearancePrefs={...defaultAppearance};
try{const p=JSON.parse(localStorage.getItem(PREFS));if(p&&['dark','light','system'].includes(p.theme))appearancePrefs.theme=p.theme;if(p&&['rainbow','members','ocean','sunset','forest'].includes(p.palette))appearancePrefs.palette=p.palette;if(p&&Object.hasOwn(cardStyles,p.cardStyle))appearancePrefs.cardStyle=p.cardStyle}catch{}
const prefersLight=matchMedia('(prefers-color-scheme: light)');
function activeTheme(){return appearancePrefs.theme==='system'?(prefersLight.matches?'light':'dark'):appearancePrefs.theme}
function setThemeAttribute(){document.documentElement.dataset.theme=activeTheme();document.documentElement.dataset.cardStyle=appearancePrefs.cardStyle;document.querySelector('meta[name="theme-color"]').content=activeTheme()==='light'?'#f3f1fa':'#10101c';if($('appearanceOpen'))$('appearanceOpen').textContent=activeTheme()==='light'?'☀':'◐'}
setThemeAttribute();
function saveAppearance(){try{localStorage.setItem(PREFS,JSON.stringify(appearancePrefs))}catch{toast('Appearance will reset when the page closes.')}}
let selected=null,view='tree',profileTab='Details',pickerIndex=0,positions={},stageW=920,stageH=760,scale=1,tx=0,ty=0,raf=0,toastTimer,modalType='',lastFocus=null,pendingRemote=null;
const get=id=>members.find(p=>p.id===id),gens=()=>[...new Set(members.map(m=>m.gen))].sort((a,b)=>a-b),names=['Grandparents','Parents','You & siblings','Children','Grandchildren'];
function generationLabel(g){const root=members.find(q=>q.role==='You');if(!root)return 'Generation '+(g+1);const d=g-root.gen;return names[d+2]||(d<0?Math.abs(d)+' generations above you':d+' generations below you')}
const mobile=()=>matchMedia('(max-width:850px)').matches;
// Session-only family navigation; all member lookups, edits and relationships remain global.
let familyScope=null,familyTrail=[],familyAhead=[],familyProjection=null;
let familyHomeRoots=[],familyHomeMode='',familyHomeKey=null;
let savedFamilyLinks=[],familyMainAnchors=[],familyMainLineage=null;
let familyOpenMode='drawer',familyDrawerState=null;
let superPinned=null,superHovered=null,superHoverTime=0;
function activeSuperGroup(){return familyScope?.overview&&!route.length?(superHovered||superPinned):null}
function paintSuperHighlight(){
 const group=activeSuperGroup(),ids=new Set(group?.ids||[]);
 for(const el of document.querySelectorAll('#nodes article.node')){el.classList.toggle('super-connected',ids.has(el.dataset.node));el.classList.toggle('super-muted',!!group&&!ids.has(el.dataset.node))}
 const bar=$('superHighlightBar');bar.hidden=!group;
 $('superHighlightStatus').textContent=group?(group.kind==='partner'?'Partners':'Parents & children')+' · '+group.ids.length+' connected people'+(superPinned&&superPinned.key===group.key?' · selected':' · preview'):'';
}
function resetSuperHighlight(update=false){superPinned=null;superHovered=null;paintSuperHighlight();if(update)updateTransform()}
function openSuperBranch(group){
 if(!familyScope?.overview||!group||route.length)return;const scope=HierarchyFamilyViews.connectionScope(group);if(!scope)return;
 const returnFocus=document.activeElement===$('superOpenBranch');
 familyNavigate(scope);
 if(returnFocus){
  const back=$('familyReturn'),overview=$('superNavigatorToggle');
  if(familyScope?.connection&&!back.hidden&&!back.disabled)back.focus({preventScroll:true});
  else if(familyScope?.overview&&!overview.hidden)overview.focus({preventScroll:true});
 }
}
function hitSuperRibbon(event){
 if(!familyScope?.overview||route.length||event.target.closest('.node,button,.super-highlight-bar,.empty-tree-card'))return null;
 const r=$('viewport').getBoundingClientRect(),x=(event.clientX-r.left-tx)/scale,y=(event.clientY-r.top-ty)/scale;
 return HierarchyRibbonHighlight.hit(cords,partnerships,x,y,Math.max(6,7/scale));
}
function previewSuperRibbon(event){
 if(!familyScope?.overview||pointers.size||dragMoved||event.pointerType==='touch')return;
 const now=performance.now();if(now-superHoverTime<30)return;superHoverTime=now;
 const next=hitSuperRibbon(event);if(next?.key===superHovered?.key)return;
 superHovered=next;paintSuperHighlight();updateTransform();
}
let superNavigatorOpen=null; // session only, default to visible on desktop
function updateSuperNavigator(){
 const active=!!familyScope?.overview&&cloud?.canView?.();
 const toggle=$('superNavigatorToggle'),panel=$('superNavigator');
 toggle.hidden=!active;
 if(!active){panel.hidden=true;superNavigatorOpen=null;$('superMemberSearch').value='';$('superGenerations').replaceChildren();$('superMembers').replaceChildren();$('superSearchCount').textContent='';$('superNavigatorSummary').textContent='';toggle.setAttribute('aria-expanded','false');return}
 if(superNavigatorOpen===null)superNavigatorOpen=!mobile();
 panel.hidden=!superNavigatorOpen;toggle.setAttribute('aria-expanded',String(superNavigatorOpen));toggle.textContent=superNavigatorOpen?'☷ Hide explorer':'☷ Explore';
 if(!superNavigatorOpen)return;
 $('superNavigatorSummary').textContent=members.length+' people · '+gens().length+' generations';
 $('superGenerations').innerHTML=gens().map(g=>'<button type="button" class="subtle-btn" data-super-gen="'+g+'">Gen '+(g+1)+'</button>').join('');
 renderSuperMembers();
}
function renderSuperMembers(){
 if(!familyScope?.overview||$('superNavigator').hidden)return;
 const q=$('superMemberSearch').value.trim().toLocaleLowerCase();
 const matches=members.filter(p=>((p.name||'')+' '+(p.role||'')).toLocaleLowerCase().includes(q)).sort((a,b)=>a.gen-b.gen||String(a.name).localeCompare(String(b.name))||String(a.id).localeCompare(String(b.id)));
 $('superSearchCount').textContent=matches.length+' of '+members.length+' people';
 $('superMembers').innerHTML=matches.length?matches.map(p=>'<button type="button" class="super-person" data-super-member="'+esc(p.id)+'" aria-current="'+(selected===p.id?'true':'false')+'"><span><strong>'+esc(p.name)+'</strong><small>Gen '+(p.gen+1)+' · '+esc(p.role||'Member')+'</small></span><span aria-hidden="true">◎</span></button>').join(''):'<p class="modal-note">No matching people.</p>';
}
function toggleSuperNavigator(open,restoreFocus=true){
 if(!familyScope?.overview||!cloud?.canView?.())return;
 superNavigatorOpen=open;updateSuperNavigator();if(selected&&positions[selected])focus(selected,false);else fit(false);
 if(restoreFocus)(open?$('superMemberSearch'):$('superNavigatorToggle')).focus();
}
function jumpSuperGeneration(g){
 if(!familyScope?.overview)return;
 const row=Object.values(positions).filter(p=>p.g===g),v=$('viewport');if(!row.length||!v.clientWidth||!v.clientHeight)return;
 closeInspector();const left=Math.min(...row.map(p=>p.x)),right=Math.max(...row.map(p=>p.x+p.w)),top=Math.min(...row.map(p=>p.y)),bottom=Math.max(...row.map(p=>p.y+p.h));
 const s=Math.max(treeMinimumScale(),Math.min(1.16,Math.max(1,v.clientWidth-30)/(right-left),Math.max(1,v.clientHeight-30)/(bottom-top)));
 cameraTo(v.clientWidth/2-(left+right)/2*s,v.clientHeight/2-(top+bottom)/2*s,s);
 renderSuperMembers();
}
function updateFamilyMode(){
 const full=$('familyModeFull'),drawer=$('familyModeDrawer');
 full.setAttribute('aria-pressed',String(mobile()||familyOpenMode==='full'));drawer.setAttribute('aria-pressed',String(!mobile()&&familyOpenMode==='drawer'));drawer.disabled=mobile();
 if(familyDrawerState)$('familyDrawerTitle').textContent=familyScopeName(familyScope);
}
function setFamilyMode(mode){
 familyOpenMode=mode==='full'?'full':'drawer';updateFamilyMode();
}
function setDrawerBackground(inert){
 for(const el of [$('main'),document.querySelector('.topbar'),document.querySelector('.mobile-dock')]){
  if(!el)continue;
  if(inert)el.setAttribute('inert','');else el.removeAttribute('inert');
 }
}
function buildFamilyUnderlay(area){
 // Ephemeral visual snapshot only. Remove all IDs and make every clone inaccessible.
 const snapshot=area.cloneNode(true);snapshot.classList.add('family-snapshot');snapshot.setAttribute('aria-hidden','true');snapshot.setAttribute('inert','');
 for(const el of snapshot.querySelectorAll('[id]')){
  el.classList.add('snapshot-'+el.id);el.removeAttribute('id');
 }
 for(const el of snapshot.querySelectorAll('[data-node],[data-family-bridge],[data-member-menu],[data-family-saved],[data-family-manage],[data-family-separate],[data-family-partner],[data-family-parents-new],[data-album-links]')){el.removeAttribute('data-node');el.removeAttribute('data-family-bridge');el.removeAttribute('data-member-menu');el.removeAttribute('data-family-saved');el.removeAttribute('data-family-manage');el.removeAttribute('data-family-separate');el.removeAttribute('data-family-partner');el.removeAttribute('data-family-parents-new');el.removeAttribute('data-album-links')}
 const originalCanvases=area.querySelectorAll('canvas'),copies=snapshot.querySelectorAll('canvas');
 if(canvasW&&canvasH)for(let i=0;i<copies.length;i++){try{copies[i].getContext('2d')?.drawImage(originalCanvases[i],0,0)}catch{}}
 return snapshot;
}
function openFamilyDrawer(portal){
 if(!$('familySidebar').hidden)setFamilySidebar(false);
 if(mobile()||familyDrawerState){familyNavigate(portal.scope,portal.bridge);return}
 const area=document.querySelector('#treeView > .tree-area');
 if(!area){familyNavigate(portal.scope,portal.bridge);return}
 const snapshot=buildFamilyUnderlay(area);
 familyDrawerState={area,snapshot,scope:familyScope,selected,tx,ty,scale,trail:[...familyTrail],bridge:portal.bridge,kind:portal.kind};
 area.before(snapshot);$('familyDrawerContent').append(area);$('familyDrawer').hidden=false;setDrawerBackground(true);
 familyNavigate(portal.scope,portal.bridge);updateFamilyMode();$('familyDrawerClose').focus();
}
function closeFamilyDrawer(restore=true,skipLayout=false){
 const state=familyDrawerState;if(!state)return;
 endPath();familyDrawerState=null;
 $('familyDrawer').hidden=true;state.snapshot.before(state.area);state.snapshot.remove();setDrawerBackground(false);
 if(restore){familyAhead=[...familyAhead,familyViewSnapshot()].slice(-50);closeInspector();familyScope=state.scope;familyTrail=state.trail;selected=state.selected}
 if(skipLayout)return;
 layout();
 if(restore){cameraTo(state.tx,state.ty,state.scale,false);
  const button=[...document.querySelectorAll('.family-portal')].find(b=>b.dataset.familyBridge===state.bridge&&b.dataset.familyKind===state.kind);button?.focus();
 }else{initialFit();if(selected)focus(selected,false)}
}

function preferredFamilyKey(){
 const st=cloud?.getState?.();
 return st?.user?.id?'hierarchy-main-family-v1:'+String(st.projectRef||'workspace')+':'+String(st.user.id):null;
}
function mainRootsValid(ids){return Array.isArray(ids)&&ids.length>0&&ids.length<=2&&new Set(ids).size===ids.length&&ids.every(id=>typeof id==='string'&&get(id))}
function currentMainScope(){return {roots:[...familyHomeRoots],include:[],stopAt:[],main:true}}
function repairFamilyHome(follow=false){
 if(!familyHomeRoots.length||(!savedFamilyLinks.length&&!familyMainLineage))return;
 const fixed=HierarchyFamilyViews.repairMainRoots(members,familyHomeRoots,savedFamilyLinks,familyMainAnchors,familyMainLineage);
 if(!fixed.length||fixed.length===familyHomeRoots.length&&fixed.every(id=>familyHomeRoots.includes(id)))return;
 familyHomeRoots=fixed;familyHomeMode='saved';
 try{if(familyHomeKey)localStorage.setItem(familyHomeKey,JSON.stringify(fixed))}catch{}
 if(follow)familyScope=currentMainScope();
}
function initFamilyHome(){
 const key=preferredFamilyKey();
 if(familyHomeKey===key&&familyHomeKey!==null)return;
 familyHomeKey=key;familyHomeRoots=[];familyHomeMode='';familyScope=null;familyTrail=[];familyAhead=[];savedFamilyLinks=[];familyMainAnchors=[];familyMainLineage=null;
 try{const lineage=key&&localStorage.getItem(key+':lineage');if(lineage&&get(lineage))familyMainLineage=lineage}catch{}
 try{const anchors=key&&JSON.parse(localStorage.getItem(key+':anchors'));if(Array.isArray(anchors))familyMainAnchors=[...new Set(anchors.filter(id=>typeof id==='string'&&get(id)))].slice(0,2)}catch{}
 try{const links=key&&JSON.parse(localStorage.getItem(key+':links'));if(Array.isArray(links))savedFamilyLinks=[...new Set(links.filter(id=>typeof id==='string'&&savedFamilyLink(id)))].slice(0,100)}catch{}
 if(!members.length){familyHomeKey=null;return}
 try{const saved=key&&JSON.parse(localStorage.getItem(key));if(mainRootsValid(saved)){familyHomeRoots=saved;familyHomeMode='saved'}else if(Array.isArray(saved)&&saved.length===0)familyHomeMode='all'}catch{}
 if(!familyHomeRoots.length&&familyHomeMode!=='all'){familyHomeRoots=HierarchyFamilyViews.suggestedMainRoots(members);if(familyHomeRoots.length)familyHomeMode='suggested'}
 if(!familyHomeRoots.length&&savedFamilyLinks.length){
  const choice=HierarchyFamilyViews.suggestMainHousehold(members,savedFamilyLinks,familyMainAnchors);
  const first=!choice.ambiguous&&savedFamilyLinks.find(key=>{const link=savedFamilyLink(key);return link&&(choice.anchors.length?choice.anchors.includes(link.bridge):true)});
  if(first){const link=savedFamilyLink(first),roots=link.kind==='parents'?HierarchyFamilyViews.partnerHomeForLink(members,link.bridge):HierarchyFamilyViews.householdForMember(members,link.bridge);familyHomeRoots=roots.length?roots:[link.bridge];familyHomeMode='suggested'}
 }
 repairFamilyHome();
 if(familyHomeRoots.length)familyScope=currentMainScope();
}
function isMainScope(){
 return !!familyScope&&!familyScope.overview&&!familyScope.connection&&mainRootsValid(familyHomeRoots)&&(familyScope.main===true||!(familyScope.include||[]).length&&familyScope.roots.length===familyHomeRoots.length&&familyHomeRoots.every(id=>familyScope.roots.includes(id)));
}
function familyHome(){
 if(!mainRootsValid(familyHomeRoots))return;
 repairFamilyHome();if(familyDrawerState)closeFamilyDrawer(false,true);familyNavigate(currentMainScope(),null,true);
}
function saveMainFamily(){
 if(!familyScope||familyScope.overview||familyScope.connection||!mainRootsValid(familyScope.roots)||(familyScope.include||[]).length)return;
 familyHomeRoots=[...familyScope.roots];familyHomeMode='saved';familyHomeKey=preferredFamilyKey();familyMainLineage=null;try{if(familyHomeKey)localStorage.removeItem(familyHomeKey+':lineage')}catch{}repairFamilyHome();familyScope=currentMainScope();
 try{if(familyHomeKey)localStorage.setItem(familyHomeKey,JSON.stringify(familyHomeRoots))}catch{}
 if(view==='tree'){layout();initialFit();if(selected&&positions[selected])focus(selected,false)}else renderFamilySidebar();toast('Main family view saved on this browser');
}
function useHouseholdAsMain(id){
 const roots=HierarchyFamilyViews.householdForMember(members,id);if(!roots.length)return;
 familyMainLineage=null;familyMainAnchors=roots;familyHomeRoots=roots;familyHomeMode='saved';familyHomeKey=preferredFamilyKey();
 try{if(familyHomeKey){localStorage.setItem(familyHomeKey,JSON.stringify(roots));localStorage.setItem(familyHomeKey+':anchors',JSON.stringify(roots));localStorage.removeItem(familyHomeKey+':lineage')}}catch{}
 familyHome();select(id,false,true);toast('This household is now your main family.');
}
function useLineageAsMain(id,focusId=id){
 const choice=HierarchyFamilyViews.mainLineageForMember(members,id);if(!choice)return;
 familyMainAnchors=choice.anchors;familyMainLineage=choice.lineage;familyHomeRoots=choice.roots;familyHomeMode='saved';familyHomeKey=preferredFamilyKey();
 try{if(familyHomeKey){localStorage.setItem(familyHomeKey,JSON.stringify(choice.roots));localStorage.setItem(familyHomeKey+':anchors',JSON.stringify(choice.anchors));localStorage.setItem(familyHomeKey+':lineage',choice.lineage)}}catch{}
 familyHome();if(positions[focusId])select(focusId,false,true);toast('This parental lineage is now your main family.');
}
function forgetMainFamily(){
 try{if(familyHomeKey)localStorage.setItem(familyHomeKey,'[]')}catch{}
 familyHomeRoots=[];familyMainAnchors=[];familyMainLineage=null;try{if(familyHomeKey){localStorage.removeItem(familyHomeKey+':anchors');localStorage.removeItem(familyHomeKey+':lineage')}}catch{}familyHomeMode='all';familyAll();renderFamilySidebar();
}
function keepVisibleAfterSave(id,fallback){
 const visible=HierarchyFamilyViews.describe(members,familyScope,savedFamilyLinks,familyMainAnchors,familyMainLineage).visible;
 if(visible.has(id))return {id,linked:false};
 return {id:[fallback,selected,...(familyScope?.roots||[])].find(x=>visible.has(x))||null,linked:true};
}

function persistFamilyLinks(){
 try{if(familyHomeKey)localStorage.setItem(familyHomeKey+':links',JSON.stringify(savedFamilyLinks))}catch{toast('Family shortcuts are available for this session only.')}
}
function savedFamilyLink(key){return HierarchyFamilyViews.familyLink(members,key)}
function familyLinkLabel(link){return link.kind==='partner'?'Family of '+get(link.partner)?.name+' · linked through '+get(link.bridge)?.name:'Parents’ family of '+get(link.bridge)?.name}
function portalLabel(kind){return kind==='parents'?'Parents’ family':kind==='partner'?'Partner’s family':'Children’s family'}
function saveFamilyBoundary(id){
 if(!savedFamilyLink(id))return false;
 if(!savedFamilyLinks.includes(id)){
  if(savedFamilyLinks.length>=100){toast('Remove an old family shortcut first.');return false}
  const wasMain=isMainScope();savedFamilyLinks.push(id);persistFamilyLinks();repairFamilyHome(wasMain);
 }
 return true;
}
function linkedMainScope(id){
 const roots=HierarchyFamilyViews.partnerHomeForLink(members,id);
 const repaired=HierarchyFamilyViews.repairMainRoots(members,roots.length?roots:[id],savedFamilyLinks,familyMainAnchors,familyMainLineage);return {roots:repaired.length?repaired:[id],include:[],stopAt:[],main:true};
}
function establishLinkedMain(id){
 if(familyScope||!get(id))return;
 // Explicit separation from the combined view selects the partner household or
 // the shared person as the new main household. Unconnected people stay in Members.
 familyScope=linkedMainScope(id);
 familyHomeRoots=[...familyScope.roots];familyHomeMode='saved';familyHomeKey=preferredFamilyKey();familyMainLineage=null;try{if(familyHomeKey)localStorage.removeItem(familyHomeKey+':lineage')}catch{}repairFamilyHome();familyScope=currentMainScope();
 try{if(familyHomeKey)localStorage.setItem(familyHomeKey,JSON.stringify(familyHomeRoots))}catch{}
}
function separateFamilyHere(id){
 if(!cloud?.canView?.()||!saveFamilyBoundary(id))return;
 establishLinkedMain(id);repairFamilyHome();
 if(familyDrawerState)closeFamilyDrawer(false,true);
 if(mainRootsValid(familyHomeRoots)){familyTrail=[];familyAhead=[];familyNavigate(currentMainScope(),id,false)}else if(view==='tree'){layout();initialFit();if(positions[id])focus(id,false)}
 toast(HierarchyFamilyViews.isBoundaryLink(members,id,savedFamilyLinks,familyMainAnchors,familyMainLineage)?'Separated family · click the link on this member to open it.':'This is part of your main household. Use Link partner’s family instead.');
}

function openSavedFamily(key){
 if(!cloud?.canView?.()||!savedFamilyLinks.includes(key))return;
 const link=savedFamilyLink(key);if(!link)return toast('Add a recorded parent before opening this family.');
 if(!$('familySidebar').hidden)setFamilySidebar(false);if(!mobile()&&familyOpenMode==='drawer'&&!familyDrawerState)openFamilyDrawer(link);else familyNavigate(link.scope,link.bridge);
}
function separatePartnerHere(id,removeOld=false){
 const link=HierarchyFamilyViews.partnerFamilyLink(members,id);if(!link||!cloud?.canView?.())return;
 if(removeOld)savedFamilyLinks=savedFamilyLinks.filter(key=>key!==id);
 if(!saveFamilyBoundary(link.key))return;
 persistFamilyLinks();
 if(!mainRootsValid(familyHomeRoots)){
  const roots=HierarchyFamilyViews.householdForMember(members,id);familyHomeRoots=roots;familyHomeMode='saved';
  try{if(familyHomeKey)localStorage.setItem(familyHomeKey,JSON.stringify(roots))}catch{}
 }
 repairFamilyHome();familyHome();toast('Partner’s household is linked separately. Shared children follow that household.');
}
function linkFamilyDialog(ref,parentsOnly=false){
 const selectedLink=savedFamilyLink(ref),id=selectedLink?.bridge||ref,p=get(id);if(!p||!cloud?.canView?.())return;
 const link=savedFamilyLink(id),partner=HierarchyFamilyViews.partnerFamilyLink(members,id),main=HierarchyFamilyViews.partnerHomeForLink(members,id);
 const already=savedFamilyLinks.includes(id),partnerSaved=partner&&savedFamilyLinks.includes(partner.key);
 const conflict=already&&!HierarchyFamilyViews.isBoundaryLink(members,id,savedFamilyLinks,familyMainAnchors,familyMainLineage);
 openModal(parentsOnly?'Link parents’ family':'Link another family','<div class="linked-family-form"><div class="connect-anchor">'+avatar(p)+'<div><small>Shared family member</small><strong>'+esc(p.name)+'</strong></div></div>'+
 '<p class="modal-note">Choose which part of the family continues on a separate canvas. No duplicate records or new relationship are created.</p>'+
 (parentsOnly?'':'<h3>Partner’s household</h3>'+
 (partner?'<div class="linked-family-preview"><strong>'+esc(get(partner.partner)?.name+'’s family')+'</strong><span>Partner’s relatives and confirmed shared children continue separately. '+esc(p.name)+' stays connected to both trees.</span></div>'+
 '<button class="primary" id="savePartnerFamilyLink" type="button">'+(partnerSaved?'Open '+esc(get(partner.partner)?.name)+'’s family':'Link '+esc(get(partner.partner)?.name)+'’s family')+'</button>'+
 (conflict?'<button class="subtle-btn" id="convertParentLink" type="button">Replace old parents’ shortcut with partner family</button>':'')+
 (partnerSaved?'<button class="subtle-btn" id="removePartnerFamilyLink" type="button">Remove partner shortcut only</button>':''):
 '<p class="modal-note">Record a partner first using Add family member to link their household.</p>'))+
 '<h3>Parents’ household</h3>'+
 (link?'<div class="linked-family-preview"><strong>'+esc(familyLinkLabel(link))+'</strong><span>'+link.count+' people in this view</span><small>Ancestors: '+esc(link.scope.roots.map(r=>get(r)?.name).filter(Boolean).join(' & '))+'</small>'+(conflict?'<p class="modal-note">This shortcut includes your main household. It no longer hides your family. Use the partner household above instead.</p>':'')+'</div>'+
 '<button class="subtle-btn" id="saveFamilyLink" type="button">'+(already?'Open parents’ family':'Separate parents’ family')+'</button>'+
 (main.length&&!familyScope?'<button class="subtle-btn" id="linkAndMain" type="button">Save link and use '+esc(main.map(r=>get(r)?.name).join(' & '))+' as my main family</button>':'')+
 (already?'<button class="subtle-btn" id="removeSavedFamilyLink" type="button">Remove parents’ shortcut only</button>':''):
 '<p class="modal-note">Add a parent here to keep their family separate automatically.</p>'+(cloud?.canContribute?.()?'<button class="subtle-btn" id="linkAddParent" type="button">Add a parent</button>':''))+
 '<small class="modal-note">Saved views on this browser only. Family data and permissions are unchanged.</small></div>','linked-family');
 function remove(key){savedFamilyLinks=savedFamilyLinks.filter(x=>x!==key);persistFamilyLinks();closeModal();familyHome();toast('Shortcut removed. No family records changed.')}
 if($('saveFamilyLink'))$('saveFamilyLink').onclick=()=>{closeModal();if(already)openSavedFamily(id);else separateFamilyHere(id);};
 if($('savePartnerFamilyLink'))$('savePartnerFamilyLink').onclick=()=>{closeModal();if(partnerSaved)openSavedFamily(partner.key);else separatePartnerHere(id);};
 if($('convertParentLink'))$('convertParentLink').onclick=()=>{closeModal();separatePartnerHere(id,true);};
 if($('removePartnerFamilyLink'))$('removePartnerFamilyLink').onclick=()=>remove(partner.key);
 if($('linkAndMain'))$('linkAndMain').onclick=()=>{const roots=HierarchyFamilyViews.partnerHomeForLink(members,id);if(!roots.length||!saveFamilyBoundary(id))return;closeModal();familyNavigate({roots,include:[],stopAt:[]},id);saveMainFamily();};
 if($('removeSavedFamilyLink'))$('removeSavedFamilyLink').onclick=()=>remove(id);
 if($('linkAddParent'))$('linkAddParent').onclick=()=>quickConnect(id,{separateFamily:true});
}

function familyScopeName(scope){
 if(scope?.overview)return 'Super Canvas · all families';
 if(scope?.connection)return 'Focused branch · '+scope.connection.parents.map(get).filter(Boolean).map(p=>p.name).join(' & ');
 if(!scope)return savedFamilyLinks.length?'Main canvas · separate families':'All relatives';
 const linked=scope.linkKey?savedFamilyLink(scope.linkKey):null;if(linked)return familyLinkLabel(linked);
 const bridge=get(scope.include?.[0]);
 if(bridge&&scope.stopAt?.includes(bridge.id))return 'Parents’ family of '+bridge.name;
 if(bridge)return 'Other descendants of '+bridge.name;
 const names=(scope.roots||[]).map(get).filter(Boolean).map(p=>p.name);return names.length?'Family of '+names.join(' & '):'All relatives';
}
function refreshFamilyProjection(){
 repairFamilyHome(isMainScope());
 if(familyScope?.linkKey){const link=savedFamilyLink(familyScope.linkKey);if(link)familyScope=link.scope;else familyScope=mainRootsValid(familyHomeRoots)?currentMainScope():null;}
 if(familyHomeRoots.length&&!mainRootsValid(familyHomeRoots)){familyHomeRoots=[];familyHomeMode='';try{if(familyHomeKey)localStorage.removeItem(familyHomeKey)}catch{}}
 const validHistory=entry=>!entry.scope?.connection||HierarchyFamilyViews.connectionValid(members,entry.scope.connection);
 familyTrail=familyTrail.filter(validHistory);familyAhead=familyAhead.filter(validHistory);
 let projection=HierarchyFamilyViews.describe(members,familyScope,savedFamilyLinks,familyMainAnchors,familyMainLineage);
 if(familyScope?.connection&&!projection.valid){
  familyScope={overview:true,roots:[],include:[],stopAt:[]};selected=null;
  if(familyTrail.at(-1)?.scope?.overview)familyTrail.pop();
  if(familyAhead.at(-1)?.scope?.overview)familyAhead.pop();
  projection=HierarchyFamilyViews.describe(members,familyScope,savedFamilyLinks,familyMainAnchors,familyMainLineage);
  projection.focusRecovered=true;
  if(members.length)toast('This connection changed. Returned to Super Canvas.');
 }else if(familyScope&&!projection.valid){familyScope=null;familyTrail=[];familyAhead=[];projection=HierarchyFamilyViews.describe(members,null,savedFamilyLinks,familyMainAnchors,familyMainLineage)}
 if(selected&&!projection.visible.has(selected))selected=null;
 familyProjection=projection;resetSuperHighlight();renderFamilySidebar();updateSuperNavigator();
 return projection;
}
function familyViewSnapshot(){return {scope:familyScope,selected,tx,ty,scale}}
function rememberFamilyView(){familyAhead=[];familyTrail.push(familyViewSnapshot());if(familyTrail.length>50)familyTrail.shift()}
function familyNavigate(scope,bridge=null,remember=true){
 endPath();if(remember)rememberFamilyView();
 closeInspector();familyScope=scope;selected=bridge;
 if(view!=='tree')setView('tree',false);
 layout();initialFit();if(selected)focus(selected,false);
 if(!$('familySidebar').hidden)setFamilySidebar(false,true);
}
function familySuper(){
 if(!cloud?.canView?.()||familyScope?.overview)return;
 if(familyDrawerState)closeFamilyDrawer(false,true);
 familyNavigate({overview:true,roots:[],include:[],stopAt:[]});
}
function familyAll(){
 familyTrail=[];familyAhead=[];
 if(savedFamilyLinks.length&&mainRootsValid(familyHomeRoots)){repairFamilyHome();familyNavigate(currentMainScope(),null,false);return}
 familyNavigate(null,null,false);
}
function restoreFamilyView(prior){
 endPath();closeInspector();familyScope=prior.scope;selected=prior.selected;
 layout();if(familyProjection?.focusRecovered||prior.scope&&!familyScope)initialFit();else cameraTo(prior.tx,prior.ty,prior.scale,false);
 if(!$('familySidebar').hidden)setFamilySidebar(false,true);
}
function familyBack(){
 if(familyDrawerState&&familyTrail.length<=familyDrawerState.trail.length+1){closeFamilyDrawer(true);return}
 const prior=familyTrail.pop();
 if(!prior)return;
 const returnFocus=!!familyScope?.connection&&!!prior.scope?.overview&&document.activeElement===$('familyReturn');
 familyAhead.push(familyViewSnapshot());restoreFamilyView(prior);
 const overview=$('superNavigatorToggle');if(returnFocus&&familyScope?.overview&&!overview.hidden)overview.focus({preventScroll:true});
}
function familyForward(){
 const next=familyAhead.pop();if(!next)return;
 familyTrail.push(familyViewSnapshot());restoreFamilyView(next);
}
function openFamilyPortal(id,kind){
 const portal=familyProjection?.portals.get(id)?.find(p=>p.kind===kind);
 if(portal){if(!mobile()&&familyOpenMode==='drawer'&&!familyDrawerState)openFamilyDrawer(portal);else familyNavigate(portal.scope,portal.bridge)}
}
function renderFamilySidebar(){
 const panel=$('familySidebar'),projection=familyProjection;
 if(!panel||!projection)return;
 updateFamilyMode();
 $('familyCurrent').textContent=(isMainScope()?'Main family · ':'')+familyScopeName(familyScope);
 $('familyHome').hidden=!mainRootsValid(familyHomeRoots);$('familyHome').textContent=familyHomeMode==='suggested'?'⌂ Suggested main family':'⌂ My main family';
 $('familySetMain').hidden=!familyScope||!!familyScope.overview||!!familyScope.connection||!!(familyScope.include||[]).length;$('familySetMain').textContent=isMainScope()&&familyHomeMode==='saved'?'✓ Main family saved':'★ Set as my main family';$('familySetMain').disabled=isMainScope()&&familyHomeMode==='saved';
 $('familyForget').hidden=!familyHomeRoots.length||savedFamilyLinks.length>0;$('familyForget').textContent=savedFamilyLinks.length?'Use main canvas on startup':'Use All relatives on startup';
 $('familyCount').textContent=projection.members.length+' of '+members.length+' people · view only';
 $('familyBack').disabled=!familyTrail.length&&!familyDrawerState;$('familyNext').disabled=!familyAhead.length;
 const openLink=familyScope?.linkKey?savedFamilyLink(familyScope.linkKey):null;
 $('familyMakeLineageMain').hidden=!(openLink?.kind==='parents');
 $('familyMakeLineageMain').textContent=openLink?.kind==='parents'?'★ Make '+(get(openLink.bridge)?.name||'this')+'’s family my main tree':'★ Make this lineage main';
 const auto=HierarchyFamilyViews.suggestMainHousehold(members,savedFamilyLinks,familyMainAnchors);
 $('familyAmbiguousNotice').hidden=!auto.ambiguous;

 $('familyAll').textContent=savedFamilyLinks.length?'⌘ Main canvas':'⌘ All relatives';$('familyAll').setAttribute('aria-current',familyScope?'false':'page');$('familySuper').setAttribute('aria-current',familyScope?.overview?'page':'false');$('familySuperQuick').setAttribute('aria-pressed',String(!!familyScope?.overview));$('familySuperQuick').textContent=familyScope?.overview?'⌂ Exit overview':familyScope?.connection?'‹ Super Canvas':'⌘ Super Canvas';$('familySuperQuick').setAttribute('aria-label',familyScope?.overview?'Return to previous family tree':'Open Super Canvas of all families');
 const canReturn=!!familyScope||familyTrail.length>0||familyAhead.length>0;
 $('familyViewStatus').textContent=familyScope?projection.members.length+' of '+members.length+' people · '+(projection.overview?'Combined view · no records merged · ':'')+(projection.recovered?'Conflicting shortcuts — choose a family · ':'')+(isMainScope()?'Main family · ':'')+familyScopeName(familyScope)+(projection.members.length<members.length&&!projection.overview?' · '+(members.length-projection.members.length)+' in linked families (Super Canvas shows all)':''):canReturn?'All relatives · full tree':'';
 $('familyViewStatus').hidden=!canReturn;
 $('familyReturn').hidden=!canReturn;$('familyReturn').disabled=!familyTrail.length&&!familyDrawerState;$('familyForward').hidden=!canReturn;$('familyForward').disabled=!familyAhead.length;$('familyHomeQuick').hidden=!mainRootsValid(familyHomeRoots)||isMainScope();
 if(panel.hidden)return;
 const current=$('familySearch').value.trim().toLowerCase();
 const sorted=[...members].sort((a,b)=>a.gen-b.gen||String(a.name).localeCompare(String(b.name))||String(a.id).localeCompare(String(b.id)));
 const choices=sorted.filter(p=>!current||(p.name+' '+(p.role||'')).toLowerCase().includes(current));
 const roots=choices.filter(p=>!(p.parents||[]).some(get)),rootIds=new Set(roots.map(p=>p.id));
 const ordered=[...roots,...choices.filter(p=>!rootIds.has(p.id))];
 $('familyChoices').innerHTML=ordered.length?ordered.map(p=>'<button type="button" class="family-choice" data-family-root="'+esc(p.id)+'"><span><strong>'+esc(p.name)+'</strong><small>Gen '+(p.gen+1)+' · '+esc(p.role||'Member')+'</small></span><span aria-hidden="true">↗</span></button>').join(''):'<p class="modal-note">No matching family starting points.</p>';
 const links=savedFamilyLinks.map(savedFamilyLink).filter(Boolean);
 $('savedFamilyLinks').innerHTML=links.length?links.map(p=>'<div class="saved-family-row"><button class="family-choice" type="button" data-family-saved="'+esc(p.key)+'"><span><strong>'+esc(familyLinkLabel(p))+'</strong><small>'+p.count+' people · '+(HierarchyFamilyViews.isBoundaryLink(members,p.key,savedFamilyLinks,familyMainAnchors,familyMainLineage)?'shared member':'shortcut only · main protected')+'</small></span><span>↗</span></button><button type="button" class="family-link-edit" aria-label="Manage family shortcut" data-family-manage="'+esc(p.key)+'">⋯</button></div>').join(''):'<p class="modal-note">No saved shortcuts yet.</p>';
 const list=[...projection.portals.values()].flat();
 $('familyLinks').innerHTML=list.length?list.map(p=>'<button type="button" class="family-choice" data-family-bridge="'+esc(p.bridge)+'" data-family-kind="'+esc(p.kind)+'"><span><strong>'+esc(get(p.bridge)?.name)+'</strong><small>'+esc(portalLabel(p.kind))+' · '+p.count+' more</small></span><span aria-hidden="true">↗</span></button>').join(''):'<p class="modal-note">'+(familyScope?'No hidden branches connected to this view.':'Choose a family starting point to reveal linked branches.')+'</p>';
}
function setFamilySidebar(open,focusInput=false){
 const panel=$('familySidebar'),toggle=$('familyToggle'),backdrop=$('familySidebarBackdrop');
 panel.hidden=!open;backdrop.hidden=!open;toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Close family trees drawer':'Open family trees drawer');
 $('treeView').classList.toggle('family-sidebar-open',open);
 const area=document.querySelector('#treeView > .tree-area');
 if(area)area.toggleAttribute('inert',open);
 if(open){renderFamilySidebar();if(focusInput)$('familySearch').focus()}
 else if(focusInput)toggle.focus();
}

function familyPortalMarkup(id){
 if(familyScope?.overview||familyScope?.connection)return '';
 const entries=familyProjection?.portals.get(id)||[];
 const recommended=isMainScope()?HierarchyFamilyViews.recommendPartnerLink(members,id,currentMainScope(),savedFamilyLinks):null;
 const hintScope=familyScope?.roots?.length?familyScope:{roots:familyHomeRoots.length?familyHomeRoots:HierarchyFamilyViews.suggestedMainRoots(members)};
 const role=HierarchyFamilyViews.lineageRole(members,id,hintScope),incoming=role==='incoming-partner';
 const saved=role!=='lineage'&&savedFamilyLinks.includes(id)&&savedFamilyLink(id)&&!(familyScope?.stopAt||[]).includes(id)&&!entries.some(p=>p.kind==='parents');
 const suggest=incoming&&!entries.some(p=>p.kind==='parents')&&!savedFamilyLinks.includes(id)&&!!savedFamilyLink(id);
 const start=incoming&&!savedFamilyLink(id)&&cloud?.canContribute?.();
 if(!entries.length&&!saved&&!suggest&&!recommended&&!start)return '';
 return '<div class="family-portals">'+(recommended?'<button type="button" class="family-portal" data-family-partner="'+esc(id)+'" aria-label="Link partner family of '+esc(get(recommended.partner)?.name)+'"><span class="family-portal-label">Partner’s household</span><strong class="family-portal-count">'+cardIcon('link')+' Link family</strong></button>':'')+(suggest?'<button type="button" class="family-portal family-separate-action" data-family-separate="'+esc(id)+'" aria-label="Separate parents’ family of '+esc(get(id)?.name)+'"><span class="family-portal-label">Parents’ family</span><strong class="family-portal-count">'+cardIcon('link')+' Link family</strong></button>':'')+(start?'<button type="button" class="family-portal family-separate-action" data-family-parents-new="'+esc(id)+'" aria-label="Link parents’ family of '+esc(get(id)?.name)+'"><span class="family-portal-label">Parents’ family</span><strong class="family-portal-count">'+cardIcon('link')+' Link family</strong></button>':'')+(saved?'<button type="button" class="family-portal" data-family-saved="'+esc(id)+'"><span class="family-portal-label">Linked family</span><strong class="family-portal-count">'+cardIcon('link')+' Open family</strong></button>':'')+entries.map(p=>'<button type="button" class="family-portal" data-family-bridge="'+esc(id)+'" data-family-kind="'+esc(p.kind)+'" title="'+esc(('Open '+portalLabel(p.kind))+' · '+p.count+' more people')+'" aria-label="'+esc('Open '+portalLabel(p.kind)+' of '+get(id)?.name+', '+p.count+' more people')+'"><span class="family-portal-label">'+portalLabel(p.kind)+'</span><span class="family-portal-count">'+cardIcon('link')+' '+p.count+' linked</span></button>').join('')+'</div>';
}

function nameInitials(name){
 if(typeof Intl.Segmenter!=='function')return '';
 const segmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'});
 return String(name||'').trim().split(/\s+/).filter(Boolean).slice(0,2).map(word=>{
  const first=segmenter.segment(word)[Symbol.iterator]().next().value?.segment||'';
  const upper=first.toUpperCase();
  return Array.from(segmenter.segment(upper)).length===1?upper:first;
 }).join('');
}
function avatar(p,extra=''){let style='',initials=nameInitials(p?.name)||'?';if(safePhotoUrl(p?.photoUrl))style='background-image:url('+esc(p.photoUrl)+')';return '<div class="avatar '+extra+'" style="'+style+'" aria-hidden="true">'+(style?'':esc(initials))+'</div>'}
function extractYear(v){const m=String(v||'').match(/\b(\d{4})\b/);return m?m[1]:String(v||'').trim()}
function cardVariant(p){if(String(p.death||'').trim())return 'memorial';return p.terms==='m'?'male':p.terms==='f'?'female':'neutral'}
function cardYears(p){const b=extractYear(p?.birth),d=extractYear(p?.death);if(b&&d)return b+'–'+d;if(b)return 'b. '+b;if(d)return 'd. '+d;return ''}
function cardIcon(name){
 const paths={person:'<circle cx="12" cy="8" r="3.5"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',profile:'<path d="M7 17L17 7M7 7h10v10"/>',more:'<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>',link:'<path d="M10 13a4 4 0 0 0 6 .2l3-3a4 4 0 0 0-5.7-5.7l-1.7 1.7M14 11a4 4 0 0 0-6-.2l-3 3a4 4 0 0 0 5.7 5.7l1.7-1.7"/>'};
 return '<svg class="card-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+(paths[name]||'')+'</svg>';
}
function cardMedia(p){
 if(safePhotoUrl(p?.photoUrl))return '<div class="avatar card-photo" style="background-image:url('+esc(p.photoUrl)+')" aria-hidden="true"></div>';
 const initials=nameInitials(p?.name);
 return '<div class="avatar card-photo avatar-monogram"'+(initials?' data-initials="'+esc(initials)+'"':'')+' style="--card-tint:'+esc(autoColor(p?.id))+'" aria-hidden="true">'+cardIcon('person')+'</div>';
}
function years(p){return p?.birth?(p.death?p.birth+' – '+p.death:p.birth+' – Present'):(p?.death?'Until '+p.death:'')}
function parents(p){return (p?.parents||[]).map(get).filter(Boolean)}
function children(p){return p?members.filter(q=>(q.parents||[]).includes(p.id)):[]}
function sibling(p){return p?members.filter(q=>q.id!==p.id&&(p.parents||[]).some(id=>(q.parents||[]).includes(id))):[]}
function related(p){if(!p)return [];let out=[];parents(p).forEach(q=>out.push([q,'Parent']));sibling(p).forEach(q=>out.push([q,'Sibling']));if(get(p.spouse))out.push([get(p.spouse),'Partner']);children(p).forEach(q=>out.push([q,'Child']));return out}
function pairs(){let edges=[];members.forEach(p=>{parents(p).forEach(q=>edges.push([q,p,'Parent & child']));if(get(p.spouse)&&p.id<p.spouse)edges.push([p,get(p.spouse),'Partners'])});return edges}
function toast(s){$('toast').textContent=s;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2800)}
function stats(){const gs=gens();if($('stats')){const items=[['◉',members.length,'Members'],['⌘',gs.length,'Generations'],['♧',pairs().length,'Connections'],['▧',members.filter(m=>safePhotoUrl(m.photoUrl)||m.photoPath).length,'Portraits']];$('stats').innerHTML=items.map(([icon,n,label])=>'<div class="stat"><span class="stat-icon">'+icon+'</span><div><b>'+n+'</b><small>'+label+'</small></div></div>').join('')}$('generationSummary').textContent=members.length?gs.length+' '+(gs.length===1?'gen':'gens')+' · '+members.length+' '+(members.length===1?'person':'people')+' · '+pairs().length+' links':'No records yet';const focusMember=get(selected)||members[0];$('mainProfile').innerHTML=focusMember?avatar(focusMember):'<div class="avatar" aria-hidden="true">✳</div>';$('miniAvatars').innerHTML=members.slice(0,3).map(p=>{if(safePhotoUrl(p?.photoUrl))return avatar(p);const initials=p?.name?.split(' ').filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase()||'?';return '<div class="avatar avatar-mini" style="--mini-tint:'+esc(autoColor(p?.id))+'" aria-hidden="true">'+esc(initials)+'</div>'}).join('')}
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
let cords=[],partnerships=[],cameraFrame=0,flowFrame=0,baseFrame=0,inertiaFrame=0,visibleCords=[],visiblePartners=[],canvasW=0,canvasH=0,canvasDpr=1,memberSwatches=new Map();
function layout(){
  closeMemberActions(false);cancelCamera();const projection=refreshFamilyProjection(),visibleMembers=projection.members,gs=[...new Set(visibleMembers.map(m=>m.gen))].sort((a,b)=>a-b),empty=$('emptyTree');
  if(!visibleMembers.length){
    positions={};cords=[];partnerships=[];$('nodes').innerHTML='';stageW=880;stageH=600;$('stage').style.width=stageW+'px';$('stage').style.height=stageH+'px';
    if(empty)empty.hidden=false;
    if($('emptyAddBtn'))$('emptyAddBtn').hidden=!cloud?.canEdit?.();
    prepareConnections();updateTransform();return;
  }
  if(empty)empty.hidden=true;
  const overview=projection.overview===true;
  const W=276,H=416,COUPLE_GAP=overview?100:76,SIBLING_GAP=overview?104:52,FAMILY_GAP=overview?272:136,ROW_GAP=overview?672:336,LABEL_LEFT=overview?172:144;
  const byId=new Map(visibleMembers.map(m=>[m.id,m]));
  const idxMap=new Map(visibleMembers.map((m,i)=>[m.id,i]));
  const maxG=Math.max(...gs),minG=Math.min(...gs);
  const parentKey=p=>{const ps=(p.parents||[]).filter(id=>byId.has(id)).sort();return ps.length?ps.join('|'):''};

  // Group every generation into indivisible couple units (mutual spouses) or single units.
  const unitsByGen=new Map(),unitByMember=new Map();
  for(const g of gs){
    const row=visibleMembers.filter(m=>m.gen===g),used=new Set(),units=[];
    for(const p of row){
      if(used.has(p.id))continue;
      const sp=p.spouse&&byId.get(p.spouse);
      if(sp&&sp.gen===g&&sp.spouse===p.id&&!used.has(sp.id)){
        const pair=[p,sp];used.add(p.id);used.add(sp.id);
        const u={id:'u:'+p.id+'|'+sp.id,g,members:pair,w:W*2+COUPLE_GAP,childKeys:[],parentKey:parentKey(p)||parentKey(sp),order:Math.min(idxMap.get(p.id),idxMap.get(sp.id))};
        units.push(u);unitByMember.set(p.id,u);unitByMember.set(sp.id,u);
      }else{
        used.add(p.id);
        const u={id:'u:'+p.id,g,members:[p],w:W,childKeys:[],parentKey:parentKey(p),order:idxMap.get(p.id)};
        units.push(u);unitByMember.set(p.id,u);
      }
    }
    unitsByGen.set(g,units);
  }

  // Link parent units to their direct child units for clean bottom-up centering.
  const childUnitsOf=new Map(),parentUnitOf=new Map();
  for(const g of gs){
    for(const u of unitsByGen.get(g)){
      childUnitsOf.set(u.id,[]);
      const childMemberIds=new Set();
      for(const m of u.members){
        for(const k of visibleMembers){
          if((k.parents||[]).includes(m.id)&&k.gen>g)childMemberIds.add(k.id);
        }
      }
      const seenChildUnits=new Set();
      for(const cid of childMemberIds){
        const cu=unitByMember.get(cid);
        if(cu&&!seenChildUnits.has(cu.id)){
          seenChildUnits.add(cu.id);
          childUnitsOf.get(u.id).push(cu);
          if(!parentUnitOf.has(cu.id))parentUnitOf.set(cu.id,u);
        }
      }
    }
  }

  // Bottom-up subtree widths & top-down placement keep card boxes separate. Multiple parent branches can cross.
  const unitX=new Map(),placed=new Set(),memoSpan=new Map(),memoKids=new Map();
  const childrenInOrder=u=>{
    if(memoKids.has(u.id))return memoKids.get(u.id);
    const list=childUnitsOf.get(u.id).filter(cu=>parentUnitOf.get(cu.id)?.id===u.id)
      .sort((a,b)=>a.parentKey.localeCompare(b.parentKey)||a.order-b.order);
    memoKids.set(u.id,list);return list;
  };
  const subtreeWidth=u=>{
    if(memoSpan.has(u.id))return memoSpan.get(u.id);
    const kids=childrenInOrder(u);
    if(!kids.length){memoSpan.set(u.id,u.w);return u.w}
    let total=0;
    kids.forEach((k,i)=>{
      if(i>0)total+=(k.parentKey&&k.parentKey===kids[i-1].parentKey?SIBLING_GAP:FAMILY_GAP);
      total+=subtreeWidth(k);
    });
    const span=Math.max(u.w,total);memoSpan.set(u.id,span);return span;
  };
  function placeSubtree(u,left){
    const span=subtreeWidth(u),kids=childrenInOrder(u);
    placed.add(u.id);
    if(!kids.length){unitX.set(u.id,left+(span-u.w)/2);return}
    let kidsTotal=0;
    kids.forEach((k,i)=>{
      if(i>0)kidsTotal+=(k.parentKey&&k.parentKey===kids[i-1].parentKey?SIBLING_GAP:FAMILY_GAP);
      kidsTotal+=subtreeWidth(k);
    });
    let cursor=left+(span-kidsTotal)/2;
    const childAnchors=[];
    kids.forEach((k,i)=>{
      if(i>0)cursor+=(k.parentKey&&k.parentKey===kids[i-1].parentKey?SIBLING_GAP:FAMILY_GAP);
      const kw=subtreeWidth(k);
      placeSubtree(k,cursor);
      // Anchor directly over the bloodline child card(s) inside each couple unit.
      const kMember=k.members.find(m=>(m.parents||[]).some(pid=>u.members.some(pm=>pm.id===pid)))||k.members[0];
      const kIdx=k.members.indexOf(kMember);
      childAnchors.push(unitX.get(k.id)+kIdx*(W+COUPLE_GAP)+W/2);
      cursor+=kw;
    });
    const center=(Math.min(...childAnchors)+Math.max(...childAnchors))/2;
    const minLeft=left,maxLeft=left+span-u.w;
    unitX.set(u.id,Math.max(minLeft,Math.min(maxLeft,center-u.w/2)));
  }

  // Place root units (top-most generation first, then any disconnected components cleanly to the right).
  let rootCursor=0;
  for(const g of gs){
    const roots=unitsByGen.get(g).filter(u=>!parentUnitOf.has(u.id)&&!placed.has(u.id));
    for(const u of roots){
      if(rootCursor>0)rootCursor+=FAMILY_GAP+12;
      placeSubtree(u,rootCursor);
      rootCursor+=subtreeWidth(u);
    }
  }
  // Safety pass for any remaining cyclic or unplaced units.
  for(const g of gs){
    for(const u of unitsByGen.get(g)){
      if(!placed.has(u.id)){
        if(rootCursor>0)rootCursor+=FAMILY_GAP;
        placeSubtree(u,rootCursor);
        rootCursor+=subtreeWidth(u);
      }
    }
  }

  // Normalize horizontal origin to leave generous space for generation badges on the left.
  let minX=Infinity,maxRight=-Infinity;
  for(const g of gs){
    for(const u of unitsByGen.get(g)){
      const ux=unitX.get(u.id)??0;
      minX=Math.min(minX,ux);maxRight=Math.max(maxRight,ux+u.w);
    }
  }
  const shiftX=LABEL_LEFT-(Number.isFinite(minX)?minX:0);
  positions={};let html='',y=28;
  gs.forEach(g=>{
    html+='<div class="gen-label" data-gen="'+g+'" style="top:'+(y+(H-40)/2)+'px"><strong>Gen '+(g+1)+'</strong>'+esc(generationLabel(g))+'</div>';
    for(const u of unitsByGen.get(g)){
      const ux=(unitX.get(u.id)??0)+shiftX;
      u.members.forEach((p,idx)=>{
        const x=ux+idx*(W+COUPLE_GAP),isSel=p.id===selected,sub=cardYears(p),fullDates=years(p),roleLabel=p.role||'Member',loc=(p.location||'').trim(),bio=(p.bio||'').trim();
        positions[p.id]={id:p.id,x,y,w:W,h:H,g,cx:x+W/2,cy:y+H/2};
        const portalMarkup=familyPortalMarkup(p.id);
        const extraBits='<div class="node-expand-row"><span class="node-role-pill">'+esc(roleLabel)+'</span>'+(fullDates?'<span class="node-full-dates">'+esc(fullDates)+'</span>':'')+'</div>'+(loc?'<p class="node-extra-line">⌖ '+esc(loc)+'</p>':'')+(bio?'<p class="node-extra-bio">'+esc(bio)+'</p>':'');
        html+='<article class="node gen-'+g+(projection.portals?.has(p.id)?' node-linked-family':'')+(isSel?' selected':'')+'" data-variant="'+cardVariant(p)+'" data-node="'+esc(p.id)+'" style="left:'+x+'px;top:'+y+'px;width:'+W+'px;height:'+H+'px;--card-h:'+H+'px">'
          +'<div class="node-shell">'
            +'<div class="node-card-base">'
              +'<div class="node-photo-box"><div class="portrait-slot"></div></div>'
              +'<button type="button" class="node-hit" data-node="'+esc(p.id)+'" aria-expanded="'+isSel+'" aria-label="'+esc(p.name+(sub?', '+sub:'')+', '+roleLabel)+'"></button>'
              +'<div class="node-card-info">'
                +(isSel?'<i class="node-dot"></i>':'')
                +'<div class="node-primary-row"><div class="node-text"><h3 class="node-name" title="'+esc(p.name)+'">'+esc(p.name)+'</h3><p class="node-role">'+esc(roleLabel)+'</p>'+(sub?'<p class="node-years">'+esc(sub)+'</p>':'')+'</div>'
                  +(cardVariant(p)==='memorial'?'<span class="node-memorial">In memory</span>':'')+'</div>'
                +'<div class="node-footer-tools">'
                  +'<button type="button" class="node-pill" data-open-profile="'+esc(p.id)+'" aria-label="Open details for '+esc(p.name)+'">'+cardIcon('profile')+'<span>Profile</span></button>'
                  +'<button type="button" class="node-action-trigger" data-member-menu="'+esc(p.id)+'" aria-haspopup="menu" aria-expanded="false" aria-label="More actions for '+esc(p.name)+'">'+cardIcon('more')+'<span>More</span></button>'
                  +(portalMarkup?'<button type="button" class="album-link-trigger" data-album-links="'+esc(p.id)+'" aria-label="Linked families of '+esc(p.name)+'" aria-expanded="'+isSel+'" title="Linked families">'+cardIcon('link')+'</button>':'')
                +'</div>'
                +portalMarkup
              +'</div>'
            +'</div>'
            +'<div class="node-expand" aria-hidden="'+(!isSel)+'"'+(isSel?'':' inert')+'>'
              +'<div class="node-expand-inner">'
                +'<div class="album-family-slot"></div>'
                +extraBits
                +'<button type="button" class="node-expand-cta" data-open-profile="'+esc(p.id)+'">View full profile <span aria-hidden="true">↗</span></button>'
              +'</div>'
            +'</div>'
          +'</div>'
        +'</article>';
      });
    }
    y+=H+ROW_GAP;
  });
  stageW=Math.max(880,(Number.isFinite(maxRight)?maxRight+shiftX:880)+64);
  stageH=Math.max(680,y-ROW_GAP+48);
  $('nodes').innerHTML=html;syncAlbumPortals();
  $('stage').style.width=stageW+'px';$('stage').style.height=stageH+'px';
  prepareConnections();updateTransform();if(projection.focusRecovered)initialFit();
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
function syncAlbumPortals(){
 const album=appearancePrefs.cardStyle==='album';
 for(const node of document.querySelectorAll('#nodes article.node')){const portal=node.querySelector('.family-portals'),slot=node.querySelector('.album-family-slot');if(!portal||!slot)continue;const target=album?slot:node.querySelector('.node-card-info');if(portal.parentElement!==target)target.append(portal)}
}
function updateAppearance(){setThemeAttribute();syncAlbumPortals();saveAppearance();const colors=paletteColors[appearancePrefs.palette];document.documentElement.style.setProperty('--ribbon-swatch','linear-gradient(90deg,'+colors.join(',')+')');prepareConnections();updateTransform();renderInspector();if(view==='tree')wakeFlow()}
prefersLight.addEventListener('change',()=>{if(appearancePrefs.theme==='system')updateAppearance()});
function prepareConnections(){
  cords=[];partnerships=[];memberSwatches=new Map();let groups=new Map(),ribbonGroup=null;
  members.forEach(p=>{if(!positions[p.id])return;let ids=(p.parents||[]).filter(id=>positions[id]).sort();if(ids.length){const key=ids.join('|');if(!groups.has(key))groups.set(key,{ids,kids:[]});groups.get(key).kids.push(p.id)}});
  function cord(a,b,colors,phase,lit=true){
    if(route.length&&!lit)return;
    const dy=b.y-a.y;
    const c1={x:a.x,y:a.y+dy*.54},c2={x:b.x,y:b.y-dy*.54};
    const path=new Path2D();path.moveTo(a.x,a.y);path.bezierCurveTo(c1.x,c1.y,c2.x,c2.y,b.x,b.y);
    const c={a,b,c1,c2,path,group:ribbonGroup,colors:colors.map(adaptColor),phase,weight:1,minX:Math.min(a.x,b.x,c1.x,c2.x),maxX:Math.max(a.x,b.x,c1.x,c2.x),minY:Math.min(a.y,b.y,c1.y,c2.y),maxY:Math.max(a.y,b.y,c1.y,c2.y)};
    // Equal-distance samples keep the flowing gradient moving evenly along each ribbon.
    let samples=[{...a,d:0}],length=0,prev=a;
    for(let i=1;i<=48;i++){const p=bezier(c,i/48);length+=Math.hypot(p.x-prev.x,p.y-prev.y);samples.push({...p,d:length});prev=p}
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
  let n=0;
  // Sort left-to-right per generation so each family branch gets a distinct painterly ribbon palette.
  const orderedGroups=[...groups.values()].map(g=>{
    const ps=g.ids.map(id=>positions[id]).filter(Boolean).sort((a,b)=>a.cx-b.cx);
    const ks=g.kids.map(id=>positions[id]).filter(Boolean).sort((a,b)=>a.cx-b.cx);
    return {ps,ks,gen:ps[0]?.g??0,minX:ps[0]?.cx??0};
  }).sort((a,b)=>a.gen-b.gen||a.minX-b.minX);
  orderedGroups.forEach(({ps,ks})=>{
    if(!ps.length||!ks.length)return;
    ribbonGroup=HierarchyRibbonHighlight.group('parent',ps.map(p=>p.id),ks.map(k=>k.id));
    const py=Math.max(...ps.map(p=>p.y+p.h)),ky=Math.min(...ks.map(k=>k.y)),theme=paletteTheme(n);
    const incoming=ps.map((p,i)=>memberColor(get(p.id),theme.in[i%theme.in.length]));
    const outgoing=ks.map((k,i)=>memberColor(get(k.id),theme.out[i%theme.out.length]));
    ps.forEach((p,i)=>memberSwatches.set(p.id,incoming[i]));
    ks.forEach((k,i)=>{if(!memberSwatches.has(k.id))memberSwatches.set(k.id,outgoing[i])});
    const personalized=appearancePrefs.palette==='members'||[...ps,...ks].some(p=>validColor(get(p.id)?.connectionColor));
    const merge=personalized?(ks.length===1?outgoing[0]:mixColors([...incoming,...outgoing])):theme.merge;
    const linked=(p,k)=>routeEdge(p.id,k.id);
    if(route.length&&!ps.some(p=>ks.some(k=>linked(p,k))))return;
    const gap=ky-py;
    if(ky<=py){
      ps.forEach((p,i)=>ks.forEach((k,j)=>cord({x:p.cx,y:p.y+p.h},{x:k.cx,y:k.y},[incoming[i],outgoing[j]],n*.3)));
    }else if(ps.length===1&&ks.length===1){
      cord({x:ps[0].cx,y:ps[0].y+ps[0].h},{x:ks[0].cx,y:ks[0].y},[incoming[0],outgoing[0]],n*.3);
    }else{
      // Both parents pour lush symmetric ribbons into a short uniform-width stem before fanning into children.
      // Gently stagger horizontal lane heights when sibling root groups share a gap so crossings stay readable.
      const parentCenter=ps.reduce((a,p)=>a+p.cx,0)/ps.length;
      const childCenter=(Math.min(...ks.map(k=>k.cx))+Math.max(...ks.map(k=>k.cx)))/2;
      const waistX=ps.length===2?parentCenter:parentCenter*.45+childCenter*.55;
      const laneOffset=gap>=220?((n%3)-1)*.06:0;
      const stemTop={x:waistX,y:py+gap*(.35+laneOffset)},stemBot={x:waistX,y:py+gap*(.51+laneOffset)};
      const inEnd=ps.length>1?stemTop:stemBot,outStart=ks.length>1?stemBot:stemTop;
      ps.forEach((p,i)=>cord({x:p.cx,y:p.y+p.h},inEnd,[incoming[i],merge],n*.4,ks.some(k=>linked(p,k))));
      if(ps.length>1&&ks.length>1)cord(stemTop,stemBot,[merge,merge],n*.4,ps.some(p=>ks.some(k=>linked(p,k))));
      ks.forEach((k,i)=>cord(outStart,{x:k.cx,y:k.y},[merge,outgoing[i]],n*.4,ps.some(p=>linked(p,k))));
    }
    n++;
  });
  members.forEach(p=>{if(!p.spouse||p.id>p.spouse)return;const a=positions[p.id],b=positions[p.spouse];if(!a||!b||a.g!==b.g)return;const left=a.x<b.x?a:b,right=a.x<b.x?b:a;if(route.length?!routeEdge(left.id,right.id):right.x-left.x-left.w>104)return;
    partnerships.push({group:HierarchyRibbonHighlight.group('partner',[left.id,right.id]),x1:left.x+left.w,x2:right.x,y:left.cy,mid:(left.x+left.w+right.x)/2,colors:[adaptColor(memberColor(get(left.id),'#ab72d6')),adaptColor(memberColor(get(right.id),'#ab72d6'))]});
  });
}
function setupCanvases(){const v=$('viewport'),w=v.clientWidth,h=v.clientHeight;if(!w||!h)return false;const dpr=Math.min(devicePixelRatio||1,mobile()?1.35:2);
  if(w!==canvasW||h!==canvasH||dpr!==canvasDpr){canvasW=w;canvasH=h;canvasDpr=dpr;for(const id of ['connections','flowCanvas']){const c=$(id);c.width=Math.ceil(w*dpr);c.height=Math.ceil(h*dpr);c.style.width=w+'px';c.style.height=h+'px'}}
  return true;
}
function screenContext(id){const ctx=$(id).getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,$(id).width,$(id).height);ctx.setTransform(canvasDpr*scale,0,0,canvasDpr*scale,canvasDpr*tx,canvasDpr*ty);ctx.lineCap='round';ctx.lineJoin='round';return ctx}
function ribbonZoomScale(){return Math.min(3.6,Math.max(1,.58/Math.max(.08,scale)))}
function drawBase(){
  if(view!=='tree'||!setupCanvases())return;
  const ctx=screenContext('connections'), margin=120/scale,left=-tx/scale-margin,right=(canvasW-tx)/scale+margin,top=-ty/scale-margin,bottom=(canvasH-ty)/scale+margin;
  const light=activeTheme()==='light',zs=ribbonZoomScale();
  visibleCords=cords.filter(c=>c.maxX>=left&&c.minX<=right&&c.maxY>=top&&c.minY<=bottom);
  visiblePartners=partnerships.filter(p=>p.x2>=left&&p.x1<=right&&p.y>=top&&p.y<=bottom);
  // Plush feathered glow halo underneath the lush flowing matte ribbons (no dark shadow knots).
  for(const c of visibleCords){
    const gradient=ctx.createLinearGradient(c.a.x,c.a.y,c.b.x+.0001,c.b.y+.0001);gradient.addColorStop(0,c.colors[0]);gradient.addColorStop(1,c.colors[1]);
    ctx.strokeStyle=gradient;ctx.lineWidth=24*zs;ctx.globalAlpha=light?.04:.05;ctx.stroke(c.path);
    ctx.lineWidth=18*zs;ctx.globalAlpha=light?.07:.09;ctx.stroke(c.path);
  }
  ctx.globalAlpha=1;
  // Clean horizontal partner bar uniting spouses — zero double-ring icon.
  for(const p of visiblePartners){
    const g=ctx.createLinearGradient(p.x1,p.y,p.x2+.001,p.y);g.addColorStop(0,p.colors[0]);g.addColorStop(1,p.colors[1]);
    ctx.strokeStyle=g;ctx.lineWidth=11*zs;ctx.globalAlpha=light?.08:.12;ctx.beginPath();ctx.moveTo(p.x1,p.y);ctx.lineTo(p.x2,p.y);ctx.stroke();
    ctx.lineWidth=4.2*zs;ctx.globalAlpha=1;ctx.beginPath();ctx.moveTo(p.x1,p.y);ctx.lineTo(p.x2,p.y);ctx.stroke();
    if(activeSuperGroup()?.key===p.group?.key){ctx.strokeStyle="#f5b942";ctx.lineWidth=Math.max(8*zs,3/scale);ctx.stroke()}
  }
}
function bezier(c,t){const u=1-t;return {x:u*u*u*c.a.x+3*u*u*t*c.c1.x+3*u*t*t*c.c2.x+t*t*t*c.b.x,y:u*u*u*c.a.y+3*u*u*t*c.c1.y+3*u*t*t*c.c2.y+t*t*t*c.b.y}}
function ribbonGradient(ctx,c,now){
  const g=ctx.createLinearGradient(c.a.x,c.a.y,c.b.x+.0001,c.b.y+.0001),a=rgb(c.colors[0]),b=rgb(c.colors[1]);
  for(let i=0;i<=14;i++){const t=i/14,dist=t*c.length+c.a.y*.6;
    const wave=.5+.5*Math.sin(dist*.034-now*.0019+c.phase);
    const slow=.5+.5*Math.sin(dist*.016-now*.0011+c.phase*1.4);
    const gain=.88+.14*wave+.06*slow,lift=2+4*wave;
    const values=a.map((v,k)=>Math.min(255,Math.round((v+(b[k]-v)*t)*gain+lift)));
    g.addColorStop(t,'rgb('+values.join(',')+')');
  }return g;
}
let grainTexture=null,lastFlowPaint=0;
function noiseTile(){if(grainTexture)return grainTexture;const tile=document.createElement('canvas');tile.width=160;tile.height=160;const ctx=tile.getContext('2d'),img=ctx.createImageData(160,160);let seed=742871;
  for(let i=0;i<img.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const n=(seed>>>8)&255;const value=n>132?255:0;img.data[i]=value;img.data[i+1]=value;img.data[i+2]=value;img.data[i+3]=Math.round(Math.abs(n-128)*.62)}
  ctx.putImageData(img,0,0);return grainTexture=tile;
}
function paintFlow(now){
  if(view!=='tree'||document.hidden||!setupCanvases())return;
  const motion=!reduceMotion.matches&&!familyScope?.overview,zs=ribbonZoomScale();
  lastFlowPaint=now;const t=motion?now:0,ctx=screenContext('flowCanvas');
  // Thick lush matte-painted ribbons flowing smoothly from both parents through one clean waist.
  ctx.globalAlpha=1;
  ctx.lineWidth=12.8*zs;
  for(const c of visibleCords){ctx.strokeStyle=ribbonGradient(ctx,c,t);ctx.stroke(c.path)}
  const active=activeSuperGroup();if(active){ctx.strokeStyle="#f5b942";ctx.lineWidth=Math.max(17*zs,3/scale);for(const c of visibleCords)if(c.group?.key===active.key)ctx.stroke(c.path)}
  animateTrace(ctx,now);
  ctx.setTransform(canvasDpr,0,0,canvasDpr,0,0);
  const pattern=ctx.grainPattern||(ctx.grainPattern=ctx.createPattern(noiseTile(),'repeat'));
  if(pattern){
    const grainScale=Math.max(.75,Math.min(1.2,scale)),drift=motion?Math.floor(t*.009)%160:0;
    pattern.setTransform(new DOMMatrix().translate(0,drift).scale(grainScale));
    ctx.globalCompositeOperation='source-atop';ctx.globalAlpha=.42;ctx.fillStyle=pattern;ctx.fillRect(0,0,canvasW,canvasH);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  }
}
function drawFlow(now){flowFrame=0;if(view!=='tree'||document.hidden||document.body.classList.contains('picker-open'))return;if(!baseFrame&&!(tourFrame&&flight)&&now-lastFlowPaint>8&&(!mobile()||now-lastFlowPaint>=28))paintFlow(now);if(!reduceMotion.matches&&!familyScope?.overview)flowFrame=requestAnimationFrame(drawFlow)}

function wakeFlow(){if(!flowFrame&&view==='tree'&&!document.hidden&&!document.body.classList.contains('picker-open'))flowFrame=requestAnimationFrame(drawFlow)}
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(flowFrame);flowFrame=0}else wakeFlow()});
reduceMotion.addEventListener('change',()=>{cancelAnimationFrame(flowFrame);flowFrame=0;wakeFlow()});
function updateTransform(sync=false){
  const stage=$('stage');stage.style.transform='translate('+tx+'px,'+ty+'px) scale('+scale+')';const zoomText=(scale<.01?(scale*100).toFixed(2):Math.round(scale*100))+'%';if($('zoomLabel').textContent!==zoomText)$('zoomLabel').textContent=zoomText;
  if(sync===true){
    if(baseFrame){cancelAnimationFrame(baseFrame);baseFrame=0}
    drawBase();paintFlow(performance.now());wakeFlow();
  }else if(!baseFrame)baseFrame=requestAnimationFrame(()=>{baseFrame=0;drawBase();paintFlow(performance.now());wakeFlow()});
  if(!raf)raf=requestAnimationFrame(()=>{raf=0;const v=$('viewport'),w=v.clientWidth,h=v.clientHeight,pad=160;
    document.querySelectorAll('#nodes .node').forEach(el=>{const p=positions[el.dataset.node];if(!p)return;const visible=p.x*scale+tx+p.w*scale>-pad&&p.x*scale+tx<w+pad&&p.y*scale+ty+p.h*scale>-pad&&p.y*scale+ty<h+pad;
      if(visible&&!el.querySelector('.avatar')){el.querySelector('.portrait-slot').innerHTML=cardMedia(get(el.dataset.node));el.classList.remove('out')}
      else el.classList.toggle('out',!visible);
    })
  })
}
function cancelCamera(){if(cameraFrame){cancelAnimationFrame(cameraFrame);cameraFrame=0}if(inertiaFrame){cancelAnimationFrame(inertiaFrame);inertiaFrame=0}}
function cameraTo(x,y,s,animate=true){cancelCamera();const from={x:tx,y:ty,s:scale};if(!animate||reduceMotion.matches){tx=x;ty=y;scale=s;updateTransform();return}
  const begin=performance.now(),duration=630;function step(now){const a=Math.min(1,(now-begin)/duration),e=1-Math.pow(1-a,3);tx=from.x+(x-from.x)*e;ty=from.y+(y-from.y)*e;scale=from.s+(s-from.s)*e;updateTransform();if(a<1)cameraFrame=requestAnimationFrame(step);else cameraFrame=0}cameraFrame=requestAnimationFrame(step);
}
function fitPadding(){return {x:mobile()?12:28,top:14,bottom:mobile()?24:62}}
function overviewFitScale(v){const p=fitPadding();return Math.max(.0001,Math.min(1.16,Math.max(1,v.clientWidth-p.x*2)/stageW,Math.max(1,v.clientHeight-p.top-p.bottom)/stageH))}
function treeMinimumScale(){return familyScope?.overview?Math.min(.22,overviewFitScale($('viewport'))):.05}
function fit(animate=true){let v=$('viewport');if(!v.clientWidth)return;const p=fitPadding(),availH=Math.max(1,v.clientHeight-p.top-p.bottom),s=familyScope?.overview?overviewFitScale(v):Math.max(.05,Math.min(1.16,Math.max(1,v.clientWidth-p.x*2)/stageW,availH/stageH));cameraTo((v.clientWidth-stageW*s)/2,p.top+Math.max(0,(availH-stageH*s)/2),s,animate)}
function initialFit(){fit(false);if(mobile()&&!familyScope?.overview&&selected&&positions[selected]){let v=$('viewport'),p=positions[selected],s=Math.min(.84,Math.max(.36,(v.clientWidth-36)/p.w));cameraTo(v.clientWidth/2-p.cx*s,v.clientHeight*.48-p.cy*s,s,false)}}
function zoom(f,x=$('viewport').clientWidth/2,y=$('viewport').clientHeight/2){cancelCamera();let ns=Math.max(treeMinimumScale(),Math.min(2.1,scale*f));tx=x-(x-tx)*ns/scale;ty=y-(y-ty)*ns/scale;scale=ns;updateTransform()}
function focus(id,animate=true){let p=positions[id],v=$('viewport');if(!p||!v.clientWidth)return;const comfortable=Math.max(.22,Math.min(.95,(v.clientWidth-30)/p.w,((v.clientHeight||p.h+60)-54)/p.h));const ns=Math.max(scale,comfortable);cameraTo(v.clientWidth/2-p.cx*ns,v.clientHeight/2-p.cy*ns,ns,animate)}
function closeInspector(clearSel=true){
 const el=$('inspector');
 if(el){el.classList.remove('open');el.setAttribute('aria-hidden','true')}
 if(clearSel){
  selected=null;
  document.querySelectorAll('#nodes .node.selected').forEach(n=>{
   n.classList.remove('selected');
   n.querySelector('.node-dot')?.remove();
   n.querySelector('.node-hit')?.setAttribute('aria-expanded','false');n.querySelector('.album-link-trigger')?.setAttribute('aria-expanded','false');
   n.querySelector('.node-expand')?.setAttribute('aria-hidden','true');n.querySelector('.node-expand')?.setAttribute('inert','');
  });
 }
}
function select(id,openDetails=false,center=true){
 endPath();if(!get(id))return;
 if(!HierarchyFamilyViews.describe(members,familyScope,savedFamilyLinks,familyMainAnchors,familyMainLineage).visible.has(id)){rememberFamilyView();const home=mainRootsValid(familyHomeRoots)?currentMainScope():null;familyScope=savedFamilyLinks.length&&home&&HierarchyFamilyViews.describe(members,home,savedFamilyLinks,familyMainAnchors,familyMainLineage).visible.has(id)?home:HierarchyFamilyViews.scopeForMember(members,id,savedFamilyLinks,familyMainAnchors,familyMainLineage);if(view==='tree')layout()}
 selected=id;profileTab='Details';renderSuperMembers();
 if(view!=='tree'){setView('tree',false);layout()}
 document.querySelectorAll('#nodes .node').forEach(el=>{
  const match=el.dataset.node===id;
  el.classList.toggle('selected',match);
  el.querySelector('.node-dot')?.remove();
  el.querySelector('.node-hit')?.setAttribute('aria-expanded',String(match));el.querySelector('.album-link-trigger')?.setAttribute('aria-expanded',String(match));
  el.querySelector('.node-expand')?.setAttribute('aria-hidden',String(!match));el.querySelector('.node-expand')?.toggleAttribute('inert',!match);
  if(match)(el.querySelector('.node-card-info')||el.querySelector('.node-shell')||el).insertAdjacentHTML('afterbegin','<i class="node-dot"></i>');
 });
 if(center)focus(id);
 if(openDetails){
  if(mobile()||familyDrawerState||document.body.classList.contains('immersive')){showProfile(id)}
  else{renderInspector();$('inspector').classList.add('open');$('inspector').setAttribute('aria-hidden','false');$('inspector').scrollTop=0}
 }else if($('inspector').classList.contains('open')){renderInspector();$('inspector').scrollTop=0}
}
// Card action menu: only shortcuts to existing authorized workflows. No writes on opening.
let memberActionTarget=null,memberActionInvoker=null;
function closeMemberActions(restoreFocus=true){
 const menu=$('memberActions');
 if(!menu||menu.hidden)return;
 menu.hidden=true;
 $('memberActionsHeading').textContent='';$('memberActionsList').replaceChildren();
 memberActionInvoker?.setAttribute('aria-expanded','false');
 const previous=memberActionInvoker;memberActionTarget=null;memberActionInvoker=null;
 if(restoreFocus&&previous?.isConnected)previous.focus();
}
function memberActionEntries(person){
 const owner=cloud?.isOwner?.(),canChange=!!cloud?.canContribute?.();
 const entries=[['profile','Open profile','↗'],['focus','Focus person','◎'],['family','View this family','⌘'],['main-household','Use household as main','⌂'],['link-family','Link another family','↗']];
 if(canChange){
  entries.push(['connect',owner?'Add family member':'Request connection','＋'],['edit',owner?'Edit profile':'Request edit','✎'],['photo',owner?(person.photoPath||safePhotoUrl(person.photoUrl)?'Replace portrait':'Add portrait'):'Request portrait','▧'],['partnerships','Partnerships & shared children','♧']);
  if(owner)entries.push(['appearance','Connection color','◐']);
  entries.push(['delete',owner?'Delete member…':'Request removal…','×']);
 }
 return entries;
}
function openMemberActions(id,x,y,invoker){
 const person=get(id),menu=$('memberActions');
 if(!person||!positions[id]||view!=='tree'||!$('modal').hidden||!$('picker').hidden||route.length||!cloud?.canView?.())return false;
 closeMemberActions(false);
 memberActionTarget=id;memberActionInvoker=invoker;
 memberActionInvoker?.setAttribute('aria-expanded','true');
 $('memberActionsHeading').textContent=person.name;
 $('memberActionsList').innerHTML=memberActionEntries(person).map(([key,label,icon])=>'<button type="button" role="menuitem" data-member-action="'+key+'" class="member-action-item'+(key==='delete'?' member-action-danger':'')+'"><span aria-hidden="true">'+esc(icon)+'</span><span>'+esc(label)+'</span></button>').join('');
 menu.hidden=false;
 const box=menu.getBoundingClientRect(),margin=8,vw=document.documentElement.clientWidth||window.innerWidth,vh=document.documentElement.clientHeight||window.innerHeight;
 const w=box.width||220,h=box.height||280;
 menu.style.left=Math.round(Math.max(margin,Math.min(Number.isFinite(x)?x:margin,vw-w-margin)))+'px';
 menu.style.top=Math.round(Math.max(margin,Math.min(Number.isFinite(y)?y:margin,vh-h-margin)))+'px';
 menu.querySelector('[role="menuitem"]')?.focus();
 return true;
}
function handleMemberAction(key){
 const id=memberActionTarget,person=get(id);
 if(!person||!cloud?.canView?.()||!memberActionEntries(person).some(([action])=>action===key)){closeMemberActions();return}
 closeMemberActions();
 // All edit/save/remove paths remain in the existing forms and their user confirmations.
 if(key==='profile')select(id,true,false);
 else if(key==='focus')select(id,false,true);
 else if(key==='family')familyNavigate({roots:[id],include:[],stopAt:[]},id);
 else if(key==='main-household')useHouseholdAsMain(id);
 else if(key==='link-family')linkFamilyDialog(id);
 else if(key==='connect')quickConnect(id);
 else if(key==='partnerships')openPartnerships(id);
 else if(key==='appearance')showAppearance(id);
 else if(key==='edit')editMember(id);
 else if(key==='photo'){editMember(id);$('photo')?.click()}
 else if(key==='delete'){editMember(id,{menuDelete:true});$('deleteMember')?.click()}
}
function info(icon,label,value){return '<div class="info-row"><span class="info-icon">'+icon+'</span><div><strong>'+esc(label)+'</strong><p>'+esc(value||'Not added')+'</p></div></div>'}
function profileContent(p,tab=profileTab,withTabs=true){
 const rel=related(p),owner=cloud?.isOwner?.();
 let body='';
 if(tab==='Details')body=info('♙','Role',p.role||'Member')+info('◷','Born',p.birth||'Not added')+(p.death?info('◷','Passed away',p.death):'')+info('⌖','Location',p.location)+info('◈','About',p.bio);
 else if(tab==='Timeline')body=(p.birth?info('◷','Born',p.birth):'')+(p.death?info('◷','Passed away',p.death):'')||'<p class="modal-note">No dates have been added.</p>';
 else if(tab==='Media')body='<div class="gallery-item">'+avatar(p)+'</div>';
 const connectLabel=owner?'＋ Add family member':'＋ Request connection';
 const editLabel=owner?'Edit profile':'Request edit';
 return '<div class="profile-top">'+avatar(p)+'<div><h2>'+esc(p.name)+'</h2><span class="tag '+(p.role==='You'?'you':'')+'">'+esc(p.role||'Member')+'</span><p>'+esc(years(p))+'</p></div></div><button class="primary quick-connect" data-connect="'+esc(p.id)+'">'+connectLabel+'</button><button class="edit-btn" data-family-link="'+esc(p.id)+'">↗ Link another family</button><button class="edit-btn" data-household-main="'+esc(p.id)+'">⌂ Use this household as main family</button>'+((p.parents||[]).length?'<div class="lineage-choices"><strong>Choose your main lineage</strong>'+(p.parents||[]).map(get).filter(Boolean).map(parent=>'<button class="edit-btn" type="button" data-main-lineage="'+esc(parent.id)+'" data-lineage-focus="'+esc(p.id)+'">⌂ '+esc(parent.name)+'’s family</button>').join('')+'</div>':'')+(withTabs?'<div class="profile-tabs">'+['Details','Relations','Timeline','Media'].map(t=>'<button data-tab="'+t+'" class="'+(t===tab?'active':'')+'">'+t+'</button>').join('')+'</div>':'')+body+((tab==='Details'||tab==='Relations')?'<div class="section-title"><h3>Connections</h3><span>'+rel.length+' '+(rel.length===1?'person':'people')+'</span></div>'+(rel.length?rel.map(([q,r])=>'<button class="relation-row" data-jump="'+esc(q.id)+'">'+avatar(q)+'<div><strong>'+esc(q.name)+'</strong><small>'+esc(r)+'</small></div><span class="chev">›</span></button>').join(''):'<p class="modal-note">No connections yet.</p>'):'')+(owner?'<button class="edit-btn color-profile" data-appearance="'+esc(p.id)+'"><i style="background:'+esc(displayedMemberColor(p))+'"></i> Connection color</button>':'')+'<button class="edit-btn" data-partnership="'+esc(p.id)+'">Partnerships &amp; shared children</button><button class="edit-btn" data-edit="'+esc(p.id)+'">'+editLabel+'</button>';
}
function renderInspector(){
 let p=get(selected);
 if(!p){closeInspector();return}
 $('inspector').innerHTML='<div class="drawer-head"><span>Details</span><button type="button" class="icon-btn" id="closeInspectorBtn" aria-label="Close details">×</button></div>'+profileContent(p);
 $('closeInspectorBtn').onclick=closeInspector;
}
function showProfile(id){let p=get(id);if(!p)return;openModal(p.name,profileContent(p,'Details',false),'profile')}
function setView(v,render=true){if(v!=='tree'&&!$('familySidebar').hidden)setFamilySidebar(false);if(familyDrawerState&&v!=='tree')closeFamilyDrawer(false,true);closeMemberActions(false);endPath();closeInspector();view=v;document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===v));$('treeView').hidden=v!=='tree';$('otherView').hidden=v==='tree';if(v==='tree'){if(render){layout();requestAnimationFrame(initialFit)}}else{cancelCamera();cancelAnimationFrame(flowFrame);flowFrame=0;renderView()}}
function renderView(){
 if(view==='admin'){renderAdminView();return}
 let el=$('otherView'),owner=cloud?.isOwner?.(),title={members:'Members',relations:'Connections',timeline:'Timeline',gallery:'Gallery'}[view],desc={members:'Explore and manage every person in your Hierarchy.',relations:'See how everyone connects across generations.',timeline:'Follow milestones across your records.',gallery:'Portraits stored privately in Supabase Storage.'}[view];
 el.innerHTML='<div class="view-header"><div><h1>'+title+'</h1><p>'+desc+'</p></div>'+(view==='members'?'<button class="primary" id="viewAdd">'+(owner?'＋ Add person':'＋ Suggest entry')+'</button>':'')+'</div><div id="viewContent"></div>';
 if(view==='members'){el.querySelector('#viewAdd').onclick=()=>members.length&&selected?quickConnect(selected):editMember();$('viewContent').innerHTML='<div class="filter-bar"><input id="memberSearch" type="search" placeholder="Search by name or role" aria-label="Search members"><select id="genFilter" aria-label="Generation"><option value="">All generations</option>'+gens().map(g=>'<option value="'+g+'">Generation '+(g+1)+'</option>').join('')+'</select></div><div class="member-grid" id="memberGrid"></div>';$('memberSearch').oninput=memberList;$('genFilter').onchange=memberList;memberList()}
 else if(view==='relations'){const ps=pairs();$('viewContent').innerHTML=ps.length?'<div class="relation-grid">'+ps.map(([a,b,r])=>'<button class="relation-box" data-jump="'+esc(b.id)+'">'+avatar(a)+'<span class="connector">⌁</span>'+avatar(b)+'<p>'+esc(a.name.split(' ')[0])+' & '+esc(b.name.split(' ')[0])+'<small>'+esc(r)+'</small></p></button>').join('')+'</div>':'<div class="empty">No connections yet. Add people and link them to see relationships here.</div>'}
 else if(view==='timeline'){let events=members.flatMap(p=>[p.birth?[p,p.birth,'Born']:null,p.death?[p,p.death,'Remembering']:null].filter(Boolean)).sort((a,b)=>HierarchyLifeDates.sortKey(a[1])-HierarchyLifeDates.sortKey(b[1]));$('viewContent').innerHTML='<div class="form-actions"><button id="timelineMilestones" class="primary" type="button">Family dates &amp; milestones</button></div>'+(events.length?'<div class="timeline">'+events.map(([p,y,t])=>'<button data-jump="'+esc(p.id)+'" class="event" style="width:100%;text-align:left">'+avatar(p)+'<div><p>'+esc(y)+'</p><h3>'+esc(p.name)+'</h3><p>'+t+'</p></div></button>').join('')+'</div>':'<div class="empty">Add birth years to start your timeline.</div>');$('timelineMilestones').onclick=openMilestones}
 else if(view==='gallery'){const pics=members.filter(p=>safePhotoUrl(p.photoUrl)||p.photoPath);$('viewContent').innerHTML=pics.length?'<div class="gallery-grid">'+pics.map(p=>'<button class="gallery-item" data-gallery="'+esc(p.id)+'">'+avatar(p)+'<span>'+esc(p.name)+'</span></button>').join('')+'</div>':'<div class="empty">No portraits uploaded yet. Edit a profile to upload a private portrait.</div>'}
}
function memberList(){const query=$('memberSearch').value.toLowerCase(),g=$('genFilter').value;const list=members.filter(p=>(g===''||p.gen===+g)&&(p.name+' '+p.role).toLowerCase().includes(query));$('memberGrid').innerHTML=list.length?list.map(p=>'<button class="member-card" data-jump="'+esc(p.id)+'">'+avatar(p)+'<h3>'+esc(p.name)+'</h3><p>'+esc(p.role||'Member')+' · Gen '+(p.gen+1)+'</p><p>'+esc(years(p))+'</p><span class="open-link">View details</span></button>').join(''):'<div class="empty">'+(members.length?'No members match your search.':'No records yet. Click “Add person” to add your first member.')+'</div>'}
let editPortraitObjectUrl=null,modalBeforeClose=null;
function clearEditPortraitPreview(){if(editPortraitObjectUrl){URL.revokeObjectURL(editPortraitObjectUrl);editPortraitObjectUrl=null}}
function formatBytes(b){if(b<1024)return b+' B';if(b<1024*1024)return Math.round(b/1024)+' KB';return (b/(1024*1024)).toFixed(1)+' MB'}
async function optimizePortraitFile(file){
 if(!file)return null;
 const allowed=['image/png','image/jpeg','image/webp','image/gif'];
 if(!allowed.includes(file.type))throw new Error('Choose a PNG, JPG, WebP, or GIF image.');
 if(file.type==='image/gif'){
  if(file.size>1024*1024)throw new Error('GIFs must be 1 MB or smaller. Try a JPG/PNG/WebP photo instead.');
  return {file,originalSize:file.size,optimized:false};
 }
 if(file.size>20*1024*1024)throw new Error('Choose a photo smaller than 20 MB.');
 const maxDim=1024,maxBytes=950*1024;
 if(file.size<=maxBytes&&typeof createImageBitmap!=='function'&&typeof Image!=='function')return {file,originalSize:file.size,optimized:false};
 try{
  const loadBitmap=async()=>{
   if(typeof createImageBitmap==='function')return createImageBitmap(file);
   const url=URL.createObjectURL(file);
   try{const img=new Image();await new Promise((res,rej)=>{img.onload=res;img.onerror=rej;img.src=url});return img}finally{URL.revokeObjectURL(url)}
  };
  const src=await loadBitmap();
  const sw=src.width||src.naturalWidth,sh=src.height||src.naturalHeight;
  if(!sw||!sh)throw new Error('Could not read image dimensions.');
  const longest=Math.max(sw,sh),ratio=longest>maxDim?maxDim/longest:1;
  const dw=Math.max(1,Math.round(sw*ratio)),dh=Math.max(1,Math.round(sh*ratio));
  if(ratio===1&&file.size<=maxBytes){src.close?.();return {file,originalSize:file.size,optimized:false}}
  const canvas=document.createElement('canvas');canvas.width=dw;canvas.height=dh;
  const ctx=canvas.getContext('2d');
  if(!ctx){src.close?.();throw new Error('Canvas unavailable')}
  ctx.drawImage(src,0,0,dw,dh);src.close?.();
  const toBlob=(type,q)=>new Promise(res=>canvas.toBlob(res,type,q));
  let outType='image/webp',blob=await toBlob(outType,.86);
  if(!blob||blob.type!==outType){outType='image/jpeg';blob=await toBlob(outType,.86)}
  if(blob&&blob.size>maxBytes){blob=await toBlob(outType,.72)}
  if(blob&&blob.size>maxBytes&&Math.max(dw,dh)>768){
   const s=768/Math.max(dw,dh),c2=document.createElement('canvas');
   c2.width=Math.max(1,Math.round(dw*s));c2.height=Math.max(1,Math.round(dh*s));
   c2.getContext('2d').drawImage(canvas,0,0,c2.width,c2.height);
   blob=await new Promise(res=>c2.toBlob(res,outType,.74));
  }
  if(!blob||blob.size>1024*1024){
   if(file.size<=1024*1024)return {file,originalSize:file.size,optimized:false};
   throw new Error('Could not compress this photo under 1 MB. Try a smaller image.');
  }
  if(blob.size>=file.size&&file.size<=1024*1024)return {file,originalSize:file.size,optimized:false};
  const ext=outType==='image/webp'?'webp':'jpg';
  const base=(file.name||'portrait').replace(/\.[^.]+$/,'').replace(/[^A-Za-z0-9._-]/g,'-').slice(0,40)||'portrait';
  return {file:new File([blob],base+'.'+ext,{type:outType,lastModified:Date.now()}),originalSize:file.size,optimized:true};
 }catch(err){
  if(file.size<=1024*1024)return {file,originalSize:file.size,optimized:false};
  throw err;
 }
}
let formAnnouncer=null,formAnnounceTimer=0;
function announceForm(msg){
 if(!formAnnouncer){formAnnouncer=document.createElement('div');formAnnouncer.setAttribute('aria-live','polite');formAnnouncer.className='visually-hidden';document.body.append(formAnnouncer)}
 clearTimeout(formAnnounceTimer);formAnnouncer.textContent='';
 formAnnounceTimer=setTimeout(()=>{formAnnouncer.textContent=msg},120);
}
function linkFieldError(el,shown){
 const errorId=el?.dataset?.error;if(!errorId)return;
 const ids=(el.getAttribute('aria-describedby')||'').split(/\s+/).filter(id=>id&&id!==errorId);
 if(shown)ids.push(errorId);
 if(ids.length)el.setAttribute('aria-describedby',ids.join(' '));else el.removeAttribute('aria-describedby');
}
function setFieldError(el,msg=''){
 if(!el)return;
 el.setCustomValidity?.(msg);
 const errEl=el.dataset?.error?$(el.dataset.error):null;
 const invalid=Boolean(msg)||!el.checkValidity?.();
 if(errEl){
  if(msg)errEl.textContent=msg;
  else if(errEl.dataset.default)errEl.textContent=errEl.dataset.default;
  errEl.hidden=!invalid;
 }
 el.setAttribute('aria-invalid',invalid?'true':'false');
 linkFieldError(el,invalid);
}
function openModal(title,html,type=''){closeMemberActions(false);clearEditPortraitPreview();modalBeforeClose=null;lastFocus=document.activeElement;modalType=type;const card=document.querySelector('.modal-card');if(card){card.dataset.modalType=type||'default';card.scrollTop=0}$('modalTitle').textContent=title;$('modalBody').innerHTML=html;$('modal').hidden=false;$('closeModal').focus()}
function closeModal(force=false){if(force!==true&&typeof modalBeforeClose==='function'&&modalBeforeClose()===false)return;modalBeforeClose=null;clearEditPortraitPreview();$('modal').hidden=true;modalType='';const card=document.querySelector('.modal-card');if(card)delete card.dataset.modalType;lastFocus?.focus?.();if(pendingRemote&&!route.length){const next=pendingRemote;pendingRemote=null;applyRemoteData(next)}}
function search(){openModal('Find a member','<input id="searchInput" class="field" type="search" placeholder="Name or role" style="width:100%" aria-label="Search members"><div class="search-results" id="searchResults"></div>','search');function results(){let q=$('searchInput').value.toLowerCase();$('searchResults').innerHTML=members.filter(p=>(p.name+' '+p.role).toLowerCase().includes(q)).map(p=>'<button data-jump="'+esc(p.id)+'">'+avatar(p)+'<div><strong>'+esc(p.name)+'</strong><small>'+esc(p.role)+'</small></div></button>').join('')||'<p class="modal-note">'+(members.length?'No matching members.':'No members added yet.')+'</p>'}$('searchInput').oninput=results;results();$('searchInput').focus()}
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
  return known.length<2 &&
   !known.some(q=>kinTerm(q,'m','f','')===terms);
 });
}
function linkRelative(p,label,name,includePartner){
 if(!name.trim()||!choicesFor(p).includes(label))return;
 const [type,terms]=connections[label],id=crypto.randomUUID();
 const next={id,name:name.trim(),role:p.role==='You'?label:label+' of '+p.name,terms,gen:p.gen,parents:[],birth:'',death:''};
 if(type==='parent'){
  next.gen=Math.max(0,p.gen-1);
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
 if(type==='partner')return !get(q.spouse)&&
  !ancestorsOf(p.id).has(q.id)&&!ancestorsOf(q.id).has(p.id)&&
  !sibling(p).some(s=>s.id===q.id);
 const parent=type==='parent'?q:p,child=type==='parent'?p:q;
 if(ancestorsOf(parent.id).has(child.id))return false;
 const ids=new Set(child.parents||[]);
 if(ids.has(parent.id))return false;
 ids.add(parent.id);
 if(type==='child'&&includePartner&&get(p.spouse)){
  const other=get(p.spouse);
  if(other.id===child.id||ancestorsOf(other.id).has(child.id))return false;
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
const cloud=window.HierarchyCloud;
function updateCloudUI(state=cloud?.getState?.()||{}){
 const badge=$('liveBadge');
 if(badge){
  const st=state.status||'offline';
  badge.dataset.status=st==='unconfigured'?'offline':st;
  badge.textContent=st==='live'?'Live':st==='connecting'?'Connecting':st==='unconfigured'?'Setup pending':'Offline';
 }
 const owner=Boolean(state.isOwner),signed=Boolean(state.user),canView=Boolean(state.canView);
 const btn=$('authOpen'),lbl=$('authLabel');
 if(btn&&lbl){
  btn.dataset.signedIn=String(signed);
  btn.dataset.editor=String(owner);
  const roleLabel=owner?'Owner':canView?'Contributor':signed?'Pending':'Sign in';
  btn.title=signed?(state.user?.email||'')+' ('+roleLabel+')':'Sign in';
  btn.setAttribute('aria-label',btn.title);
  lbl.textContent=roleLabel;
 }
 const addLbl=$('addBtnLabel');
 if(addLbl)addLbl.textContent=owner?'Add':'Suggest';
 const emptyAdd=$('emptyAddBtn'),emptyCopy=$('emptyTreeCopy');
 if(emptyAdd){emptyAdd.hidden=!canView;emptyAdd.textContent=owner?'＋ Add first person':'＋ Suggest first person'}
 if(emptyCopy)emptyCopy.textContent=owner?'No data has been added yet. Add your first person to begin building your private, live tree.':'No entries have been approved yet. Suggest the first person for the owner to review and approve.';
 const adminBtn=$('adminNavBtn'),adminLbl=$('adminNavLabel'),adminBadge=$('adminBadge'),mobileAdmin=$('mobileAdminBtn');
 if(adminBtn){
  adminBtn.hidden=!canView;
  if(adminLbl)adminLbl.textContent=owner?'Admin':'Requests';
  const total=(state.pendingCounts?.changes||0)+(owner?(state.pendingCounts?.access||0):0);
  if(adminBadge){adminBadge.hidden=total<1;adminBadge.textContent=String(total)}
 }
 if(mobileAdmin){mobileAdmin.hidden=!canView;mobileAdmin.setAttribute('aria-label',owner?'Admin approvals':'My requests')}
 const gateSub=$('gateSubtitle');
 if(gateSub){
  gateSub.textContent=state.pendingInvite
   ?'You were invited to view Hierarchy and submit entries for owner approval. Sign in or create an account to continue.'
   :'Private, owner-approved workspace backed by Supabase. Sign in to view or contribute.';
 }
}
function setLocked(locked){
 const gate=$('authGate'),app=$('app');
 if(gate)gate.hidden=!locked;
 if(app)app.hidden=locked;
 if(locked){
  if(familyDrawerState)closeFamilyDrawer(false,true);setFamilySidebar(false);closeMemberActions(false);members=[];selected=null;positions={};familyScope=null;familyTrail=[];familyAhead=[];familyProjection=null;resetSuperHighlight();updateSuperNavigator();familyHomeRoots=[];familyHomeMode='';familyHomeKey=null;savedFamilyLinks=[];familyMainAnchors=[];familyMainLineage=null;$('savedFamilyLinks').replaceChildren();$('familySearch').value='';$('familyChoices').replaceChildren();$('familyLinks').replaceChildren();$('familyCurrent').textContent='All relatives';$('familyCount').textContent='';$('familyViewStatus').textContent='';$('familyViewStatus').hidden=true;$('familyReturn').hidden=true;$('familyForward').hidden=true;$('familyHomeQuick').hidden=true;
  closeInspector();
  if(typeof endPath==='function')endPath();
 }
}
function requireEditor(action='make changes'){
 if(cloud?.canContribute?.())return true;
 setLocked(true);renderAuthGate('Sign in to '+action+'.');
 return false;
}
function applyRemoteData(data){
 if(!data||!Array.isArray(data.members))return;
 members=data.members;initFamilyHome();
 if(!members.length)selected=null;
 else if(selected&&!get(selected))selected=null;
 if(view==='tree'){stats();layout();if(selected&&$('inspector').classList.contains('open'))renderInspector();if(!$('picker').hidden&&members.length)renderArc()}
 else{stats();renderView()}
}
function renderAuthForm(container,notice='',onSuccess=null){
 let mode='signin';
 function draw(){
  const st=cloud?.getState?.()||{};
  if(!st.configured){
   container.innerHTML='<div class="auth-status"><strong>Supabase setup pending</strong><br>Connect your authorized Supabase project to activate private sign-in, database tables, private Storage, and Realtime sync.</div>';
   return;
  }
  const isSignup=mode==='signup';
  container.innerHTML=
   (notice?'<div class="auth-notice" style="margin-bottom:12px">'+esc(notice)+'</div>':'')+
   '<form id="authForm" class="auth-form" method="post">'+
   '<div class="form-field"><label for="authEmail">Email</label><input id="authEmail" name="email" type="email" autocomplete="username" spellcheck="false" enterkeyhint="next" required></div>'+
   '<div class="form-field"><label for="authPassword">Password</label><div class="auth-password-wrap"><input id="authPassword" name="password" type="password" autocomplete="'+(isSignup?'new-password':'current-password')+'" minlength="6" enterkeyhint="done" required><button type="button" class="pw-toggle" id="toggleAuthPw" aria-pressed="false" aria-label="Show password">Show</button></div></div>'+
   '<div id="authMsg" class="auth-status" role="status" aria-live="polite" hidden></div>'+
   '<button class="primary" id="authSubmit" type="submit">'+(isSignup?'Create account':'Sign in')+'</button>'+
   '<div class="auth-links"><button type="button" class="link-btn" id="switchAuthMode">'+(isSignup?'Already have an account? Sign in':'Need an account? Create one')+'</button>'+
   (isSignup?'':'<button type="button" class="link-btn" id="forgotPwBtn">Forgot password?</button>')+'</div></form>';
  const pwToggle=container.querySelector('#toggleAuthPw'),pwInput=container.querySelector('#authPassword'),emailInput=container.querySelector('#authEmail'),msg=container.querySelector('#authMsg'),submitBtn=container.querySelector('#authSubmit');
  pwToggle.onclick=()=>{
   const show=pwInput.type==='password';
   pwInput.type=show?'text':'password';
   pwToggle.setAttribute('aria-pressed',String(show));
   pwToggle.textContent=show?'Hide':'Show';
   pwToggle.setAttribute('aria-label',show?'Hide password':'Show password');
  };
  container.querySelector('#switchAuthMode').onclick=()=>{mode=isSignup?'signin':'signup';draw()};
  const forgot=container.querySelector('#forgotPwBtn');
  if(forgot)forgot.onclick=async()=>{
   const email=emailInput.value.trim();
   if(!email){msg.hidden=false;msg.className='auth-status err';msg.textContent='Enter your email address first, then click Forgot password.';emailInput.focus();return}
   try{await cloud.resetPassword(email);msg.hidden=false;msg.className='auth-status ok';msg.textContent='Password reset email sent to '+email+'.'}
   catch(err){msg.hidden=false;msg.className='auth-status err';msg.textContent=err.message||'Could not send reset email.'}
  };
  container.querySelector('#authForm').onsubmit=async e=>{
   e.preventDefault();
   const email=emailInput.value.trim(),pw=pwInput.value;
   submitBtn.disabled=true;submitBtn.textContent=isSignup?'Creating...':'Signing in...';msg.hidden=true;
   try{
    if(isSignup){
     const res=await cloud.signUp(email,pw);
     updateCloudUI(cloud.getState());
     if(res.needsConfirmation){
      msg.hidden=false;msg.className='auth-status ok';msg.textContent='Account created! Check '+email+' to confirm your email, then sign in.';
      submitBtn.disabled=false;submitBtn.textContent='Create account';
     }else if(onSuccess)onSuccess(res.state);
    }else{
     const state=await cloud.signIn(email,pw);
     updateCloudUI(state);
     if(onSuccess)onSuccess(state);
    }
   }catch(err){
    msg.hidden=false;msg.className='auth-status err';msg.textContent=err.message||'Authentication failed.';
    submitBtn.disabled=false;submitBtn.textContent=isSignup?'Create account':'Sign in';
   }
  };
  emailInput.focus();
 }
 draw();
}
async function renderAuthGate(notice=''){
 const host=$('gateContent'),st=cloud?.getState?.()||{};
 if(!host)return;
 if(st.user&&!st.canView){
  const email=esc(st.user.email||'');
  const existingReq=await cloud.getOwnAccessRequest().catch(()=>null);
  const reqStatus=existingReq?.status;
  if(reqStatus==='rejected'){
   host.innerHTML='<div class="auth-status err"><strong>Access request declined</strong><br>'+email+' was not approved for this private workspace.</div>'+
    '<div class="form-actions"><button type="button" class="primary" id="gateSignOut">Sign out</button></div>';
  }else if(reqStatus==='pending'){
   host.innerHTML='<div class="auth-status ok"><strong>Waiting for owner approval</strong><br>Your request for '+email+' has been sent to the Hierarchy owner. Once approved, you can view the tree and submit entries for review.</div>'+
    '<div class="form-actions"><button type="button" class="subtle-btn" id="gateRefresh">Check status</button><button type="button" class="primary" id="gateSignOut">Sign out</button></div>';
  }else{
   host.innerHTML='<div class="auth-status"><strong>Request access</strong><br>Signed in as '+email+'. This workspace is private — ask the owner to approve your account, or open a shareable invite link.</div>'+
    '<form id="accessReqForm" class="auth-form" style="margin-top:14px"><div class="form-field"><label for="accessNote">Who are you? (optional note for owner)</label><input id="accessNote" maxlength="300" placeholder="e.g. Cousin from Delhi"></div>'+
    '<button class="primary" type="submit" id="accessReqBtn">Send access request</button></form>'+
    '<div class="form-actions"><button type="button" class="subtle-btn" id="gateRefresh">Check status</button><button type="button" class="subtle-btn" id="gateSignOut">Sign out</button></div>';
   host.querySelector('#accessReqForm').onsubmit=async e=>{
    e.preventDefault();
    const b=host.querySelector('#accessReqBtn');b.disabled=true;
    try{await cloud.submitAccessRequest(host.querySelector('#accessNote').value);renderAuthGate();toast('Access request sent to owner')}
    catch(err){b.disabled=false;toast(err.message||'Could not send request.')}
   };
  }
  const refBtn=host.querySelector('#gateRefresh');
  if(refBtn)refBtn.onclick=async()=>{
   try{
    await cloud.refreshRole();
    const ns=cloud.getState();updateCloudUI(ns);
    if(ns.canView){const data=await cloud.fetchAll();setLocked(false);applyRemoteData(data);requestAnimationFrame(initialFit)}
    else renderAuthGate();
   }catch(err){toast(err.message||'Could not check status.')}
  };
  host.querySelector('#gateSignOut').onclick=async()=>{
   await cloud.signOut();updateCloudUI(cloud.getState());renderAuthGate();toast('Signed out');
  };
  return;
 }
 renderAuthForm(host,notice,st2=>{
  if(st2?.canView){setLocked(false);toast(st2.isOwner?'Welcome back, Owner':'Joined Hierarchy')}
  else renderAuthGate();
 });
}
function openAuthModal(notice=''){
 const st=cloud?.getState?.()||{};
 if(!st.user||!st.canView){setLocked(true);renderAuthGate(notice);return}
 const email=esc(st.user.email||'');
 const roleText=st.isOwner?'Owner (full control & approvals)':'Contributor (entries require owner approval)';
 openModal('Hierarchy account',
  '<div class="auth-status ok"><strong>'+esc(roleText)+'</strong><br>Signed in as '+email+'. All records and portraits are private.</div>'+
  (notice?'<div class="auth-notice" style="margin-top:12px">'+esc(notice)+'</div>':'')+
  '<div class="cloud-meta" style="margin-top:12px"><span>Storage: <b>Private (Signed URLs)</b></span><span>·</span><span>Status: <b>'+esc(st.status==='live'?'Live':'Offline')+'</b></span></div>'+
  '<div class="form-actions">'+(st.isOwner?'<button type="button" class="subtle-btn" id="goAdminBtn">Open Admin</button>':'<button type="button" class="subtle-btn" id="goAdminBtn">My Requests</button>')+'<button type="button" class="primary" id="signOutBtn">Sign out</button></div>','auth');
 $('goAdminBtn').onclick=()=>{closeModal();setView('admin')};
 $('signOutBtn').onclick=async()=>{
  try{await cloud.signOut();updateCloudUI(cloud.getState());closeModal();setLocked(true);renderAuthGate('You have signed out safely.');toast('Signed out')}
  catch(err){toast(err.message||'Could not sign out.')}
 };
}
// These helpers operate on approved, already-loaded records. Server RPCs
// remain the authority on actual writes, ancestry and generation normalization.
function mountDuplicateReview(nameInput,host,{excludeId=null,originalName=null,canLink=()=>false,onLink=null}={}){
 let lastKey='',lastCandidates='',accepted=false;
 const findMatches=()=>excludeId!==null&&HierarchyRelationships.normalizedName(originalName)===HierarchyRelationships.normalizedName(nameInput.value)?[]:HierarchyRelationships.duplicates(members,nameInput.value,excludeId);
 function update(){
  const key=HierarchyRelationships.normalizedName(nameInput.value),matches=findMatches(),candidates=JSON.stringify(matches.map(q=>q.id).sort());
  if(key!==lastKey||candidates!==lastCandidates){lastKey=key;lastCandidates=candidates;accepted=false}
  host.hidden=!matches.length;
  if(!matches.length){host.innerHTML='';accepted=false;return}
  host.innerHTML='<div class="duplicate-alert" role="region" aria-label="Possible duplicate names"><div class="duplicate-alert-head"><span aria-hidden="true">⚠</span><div><strong>Possible duplicate</strong><small>'+matches.length+' existing '+(matches.length===1?'person has':'people have')+' this name. Compare before adding.</small></div></div>'+
   '<div class="quick-results">'+matches.map(q=>'<button type="button" data-duplicate-id="'+esc(q.id)+'">'+avatar(q)+'<span><strong>'+esc(q.name)+'</strong><small>'+esc(q.role||'Member')+' · Gen '+(q.gen+1)+(q.birth?' · Born '+esc(q.birth):'')+' · '+(canLink(q)?'Use this person':'View in tree')+'</small></span></button>').join('')+'</div>'+
   '<label class="duplicate-confirm"><input type="checkbox" data-distinct '+(accepted?'checked':'')+'><span>I checked the matches — this is a different person.</span></label></div>';
  host.querySelectorAll('[data-duplicate-id]').forEach(button=>button.onclick=()=>{
   const q=get(button.dataset.duplicateId);
   if(!q)return toast('This profile is no longer available.');
   if(canLink(q)&&onLink){onLink(q);return}
   closeModal();select(q.id,true,true);
  });
  host.querySelector('[data-distinct]').onchange=e=>{accepted=e.target.checked};
 }
 nameInput.addEventListener('input',update);update();
 return {update,approved(){
  const matches=findMatches();if(!matches.length)return true;
  if(accepted&&lastKey===HierarchyRelationships.normalizedName(nameInput.value)&&lastCandidates===JSON.stringify(matches.map(q=>q.id).sort()))return true;
  update();return false;
 }};
}
function chooseGrandparent(id,label){
 const anchor=get(id),parentLabel=label==='Grandfather'?'Father':'Mother';
 if(!anchor)return;
 const known=HierarchyRelationships.knownParents(members,anchor);
 if(!known.length)return toast('Add a known parent first, then their '+parentLabel.toLowerCase()+'.');
 openModal(label+' of '+anchor.name,'<p class="modal-note">Choose the known parent whose '+parentLabel.toLowerCase()+' this is. No missing generation or person is invented.</p>'+
  '<div class="quick-results">'+known.map(parent=>{
   const already=parents(parent).filter(q=>kinTerm(q,'m','f','')===connections[parentLabel][1]);
   return already.length?already.map(q=>'<button type="button" data-known-grandparent="'+esc(q.id)+'">'+avatar(q)+'<span><strong>'+esc(q.name)+'</strong><small>Already connected through '+esc(parent.name)+' · View profile</small></span></button>').join(''):'<button type="button" data-grandparent-via="'+esc(parent.id)+'" '+(!choicesFor(parent).includes(parentLabel)?'disabled':'')+'>'+avatar(parent)+'<span><strong>Through '+esc(parent.name)+'</strong><small>'+(!choicesFor(parent).includes(parentLabel)?'Parent slots are full':'Add or link their '+parentLabel.toLowerCase())+'</small></span></button>';
  }).join('')+'</div><div class="form-actions"><button type="button" class="subtle-btn" id="smartBack">Back</button></div>','connect');
 $('smartBack').onclick=()=>quickConnect(id);
 $('modalBody').querySelectorAll('[data-known-grandparent]').forEach(button=>button.onclick=()=>{const q=get(button.dataset.knownGrandparent);if(q){closeModal();select(q.id,true,true)}});
 $('modalBody').querySelectorAll('[data-grandparent-via]').forEach(button=>button.onclick=()=>{
  const via=get(button.dataset.grandparentVia);if(via)quickConnect(via.id,{only:parentLabel,trail:label+' of '+anchor.name+' through '+via.name});
 });
}
function chooseSibling(id,label){
 const anchor=get(id);if(!anchor)return;
 const known=HierarchyRelationships.knownParents(members,anchor);
 if(!known.length)return toast('Add a known parent before creating a sibling relationship.');
 const terms=label==='Brother'?'m':'f';
 openModal(label+' of '+anchor.name,'<p class="modal-note">Choose the known parents they share. Select one for a half-sibling, or both if confirmed. Existing parent connections will not be silently replaced.</p>'+
  '<div id="sharedParents">'+known.map(q=>'<label class="quick-mode" style="display:flex;align-items:center;gap:12px;padding:10px"><input type="checkbox" value="'+esc(q.id)+'" '+(known.length===1?'checked':'')+'> <span>'+esc(q.name)+'</span></label>').join('')+'</div>'+
  '<div class="quick-mode" role="group" aria-label="Member source"><button type="button" id="siblingNew" aria-pressed="true">New person</button><button type="button" id="siblingExisting" aria-pressed="false">Existing person</button></div>'+
  '<section id="siblingSearchWrap" hidden><div class="form-field"><label for="siblingSearch">Find an existing person</label><input id="siblingSearch" type="search" placeholder="Search by name"></div><div id="siblingResults" class="quick-results"></div><p id="siblingHint" class="modal-note"></p></section>'+
  '<div class="form-actions"><button type="button" class="subtle-btn" id="smartBack">Back</button><button type="button" class="primary" id="siblingContinue">Continue to member form</button></div>','connect');
 let existing=false,chosen=null;
 const selectedParents=()=>[...$('sharedParents').querySelectorAll('input:checked')].map(x=>x.value);
 function update(){
  const ids=selectedParents();
  const query=$('siblingSearch').value.trim().toLowerCase();
  const eligible=members.filter(q=>q.id!==id&&kinTerm(q,'m','f',terms)===terms).map(q=>({q,plan:HierarchyRelationships.siblingPlan(members,id,ids,q.id)})).filter(x=>x.plan.ok);
  if(!eligible.some(x=>x.q.id===chosen))chosen=null;
  const visible=eligible.filter(({q})=>(q.name+' '+(q.role||'')).toLowerCase().includes(query));
  $('siblingResults').innerHTML=visible.map(({q,plan})=>'<button type="button" data-sibling-choice="'+esc(q.id)+'" aria-pressed="'+(chosen===q.id)+'">'+avatar(q)+'<span><strong>'+esc(q.name)+'</strong><small>'+esc(q.role||'Member')+' · Gen '+(q.gen+1)+(plan.alreadyLinked?' · Already linked':' · '+plan.addedParents.length+' new shared parent link(s)')+'</small></span></button>').join('');
  $('siblingResults').querySelectorAll('button').forEach(b=>b.onclick=()=>{chosen=b.dataset.siblingChoice;update()});
  $('siblingHint').textContent=!ids.length?'Choose a shared parent first.':!visible.length?'No eligible matches. Existing parents and ancestry are preserved.':chosen?'Selected: '+get(chosen)?.name:visible.length+' eligible people';
  $('siblingContinue').disabled=!ids.length||(existing&&!chosen);
 }
 function setMode(value){existing=value;chosen=null;$('siblingNew').setAttribute('aria-pressed',String(!value));$('siblingExisting').setAttribute('aria-pressed',String(value));$('siblingSearchWrap').hidden=!value;update();if(value)$('siblingSearch').focus()}
 $('siblingNew').onclick=()=>setMode(false);$('siblingExisting').onclick=()=>setMode(true);$('siblingSearch').oninput=update;
 $('sharedParents').querySelectorAll('input').forEach(i=>i.onchange=update);
 $('smartBack').onclick=()=>quickConnect(id);
 $('siblingContinue').onclick=()=>{
  const ids=selectedParents(),plan=HierarchyRelationships.siblingPlan(members,id,ids,existing?chosen:null);
  if(!plan.ok)return toast(plan.reason);
  if(plan.alreadyLinked){closeModal();select(chosen,true,true);toast('This sibling connection already exists.');return}
  editMember(existing?chosen:undefined,{fields:{parents:plan.parents,...(!existing?{gen:anchor.gen,terms,role:(label+' of '+anchor.name).slice(0,80)}:{})},sibling:{anchorId:id,selectedParents:ids},trail:label+' through '+ids.map(parentId=>get(parentId)?.name||'').join(' and ')});
 };
 update();
}
function quickConnect(id,context={}){
 if(!requireEditor('add or link connections'))return;
 if(!members.length||!get(id)){editMember();return}
 const owner=cloud.isOwner();
 let p=get(id);const partner=get(p.spouse),options=choicesFor(p).filter(label=>!context.only||label===context.only);
 const relMeta={Son:['↓','Child below'],Daughter:['↓','Child below'],Father:['↑','Parent above'],Mother:['↑','Parent above'],Husband:['↔','Partner'],Wife:['↔','Partner'],Brother:['→','Via parent'],Sister:['→','Via parent'],Grandfather:['⇈','2 gens up'],Grandmother:['⇈','2 gens up']};
 openModal(owner?'Add family member':'Request connection','<form id="quickForm" aria-labelledby="modalTitle"><div class="connect-anchor">'+avatar(p)+'<div><small>'+(owner?'Connecting to':'Suggesting for')+'</small><strong>'+esc(p.name)+'</strong><span>'+esc(p.role||'Member')+' · Gen '+(p.gen+1)+'</span></div></div>'+
 (context.trail?'<p class="form-context-pill">'+esc(context.trail)+'</p>':'')+
 '<div class="family-add-choices"><div class="connect-subhead">Add family member · continue this tree</div><button type="button" class="subtle-btn" id="quickLinkFamily">↗ Link another family · separate canvas</button></div>'+
 '<div class="quick-grid" id="directRelations">'+options.map(label=>{const [ic,ht]=relMeta[label]||['＋',''];return '<button type="button" data-icon="'+ic+'" data-hint="'+ht+'" aria-pressed="false">'+label+'</button>'}).join('')+'</div>'+
 (!context.only&&parents(p).length?'<div class="connect-subhead">Through known parents</div><div class="quick-grid quick-grid-smart" id="smartRelations">'+['Brother','Sister','Grandfather','Grandmother'].map(label=>{const [ic,ht]=relMeta[label]||['＋',''];return '<button type="button" data-smart-relation="'+label+'" data-icon="'+ic+'" data-hint="'+ht+'">'+label+'</button>'}).join('')+'</div>':!context.only?'<p class="modal-note connect-tip">Add a parent first to unlock sibling and grandparent shortcuts.</p>':'')+
 (options.length?'':'<p class="modal-note">No more direct connections available for this card.</p>')+
 '<section id="quickFields" class="quick-step" hidden><div class="quick-mode" role="group" aria-label="Choose member source"><button type="button" id="newConnect" aria-pressed="true">New person</button><button type="button" id="existingConnect" aria-pressed="false">Existing person</button></div>'+
 '<div class="form-field" id="quickNew"><label for="quickName">Full name <span class="req-mark" aria-hidden="true">*</span></label><input id="quickName" name="quickName" required maxlength="80" autocomplete="off" placeholder="Enter full name" enterkeyhint="done"><div id="quickDuplicates" hidden></div></div>'+
 '<div id="quickExisting" hidden><div class="form-field"><label for="quickSearch">Find person</label><input id="quickSearch" name="quickSearch" type="search" placeholder="Search name or role" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false"></div>'+
 '<div class="quick-results" role="group" aria-label="Matching members" id="quickResults"></div><p class="modal-note" id="quickHint"></p></div>'+
 (owner?'<label id="separateSpouseFamily" class="coparent-card" hidden><input type="checkbox" id="linkSpouseHousehold"><span>Link partner’s household separately <small>Keep this member in the main family; confirmed shared children continue on the linked canvas.</small></span></label>':'')+
 (owner?'<label id="separateParentFamily" class="coparent-card" hidden><input type="checkbox" id="keepFamilySeparate"><span>Keep parents’ family separate <small>Show only a link on this canvas.</small></span></label>':'')+
 '<label id="coParent" class="coparent-card" hidden><input type="checkbox" id="includePartner"><span>Also link '+esc(partner?.name)+' as a parent <small>Uncheck for a different parent</small></span></label>'+
 (!owner?'<div class="form-field request-note-wrap"><label for="quickNote">Note for owner <span class="opt-label">Optional</span></label><input id="quickNote" name="quickNote" maxlength="300" placeholder="e.g. Born in Jaipur, verified by family"></div>':'')+
 '<button class="primary" id="quickSave" type="submit"></button></section>'+
 '<button type="button" class="subtle-btn advanced-add-btn" id="advancedAdd">Open full member form <span aria-hidden="true">→</span></button></form>','connect');
 document.querySelector('.modal-card').scrollTop=0;
 let label,existing=false,chosen=null;
 $('quickLinkFamily').onclick=()=>linkFamilyDialog(id);
 const buttons=$('directRelations').querySelectorAll('button');
 $('smartRelations')?.querySelectorAll('button').forEach(button=>button.onclick=()=>{const smart=button.dataset.smartRelation;if(smart==='Brother'||smart==='Sister')chooseSibling(id,smart);else chooseGrandparent(id,smart)});
 function updateResults(){
  if(!existing||!label)return;
  const eligible=members.filter(q=>canLinkExisting(p,label,q,$('includePartner').checked));
  if(!eligible.some(q=>q.id===chosen))chosen=null;
  const query=$('quickSearch').value.trim().toLowerCase();
  const results=eligible.filter(q=>(q.name+' '+(q.role||'')).toLowerCase().includes(query));
  $('quickResults').innerHTML=results.map(q=>'<button type="button" data-link-existing="'+esc(q.id)+'" aria-pressed="'+(q.id===chosen)+'">'+avatar(q)+'<span><strong>'+esc(q.name)+'</strong><small>'+esc(q.role||'Member')+' · Gen '+(q.gen+1)+'</small></span></button>').join('');
  $('quickHint').textContent=!eligible.length?'No eligible members. Existing links, generation and parent or partner limits are checked.':!results.length?'No matching names. Try another search.':chosen?'Selected: '+get(chosen).name:eligible.length+' eligible '+(eligible.length===1?'member':'members');
  $('quickResults').querySelectorAll('button').forEach(b=>b.onclick=()=>{chosen=b.dataset.linkExisting;updateResults()});
  $('quickSave').disabled=!chosen;
 }
 function setMode(value){
  existing=value;
  $('newConnect').setAttribute('aria-pressed',String(!existing));
  $('existingConnect').setAttribute('aria-pressed',String(existing));
  $('quickNew').hidden=existing;$('quickName').required=!existing;
  $('quickExisting').hidden=!existing;
  $('quickSave').textContent=(owner?(existing?'Connect ':'Add '):(existing?'Request link: ':'Suggest '))+label.toLowerCase();
  $('quickSave').disabled=existing&&!chosen;
  if(existing)updateResults();else duplicateReview.update();
 }
 const duplicateReview=mountDuplicateReview($('quickName'),$('quickDuplicates'),{canLink:q=>!!label&&canLinkExisting(p,label,q,$('includePartner').checked),onLink:q=>{chosen=q.id;setMode(true);$('quickSearch').value=q.name;updateResults()}});
 buttons.forEach(button=>button.onclick=()=>{
  label=button.textContent;chosen=null;
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  $('quickFields').hidden=false;
  $('coParent').hidden=!partner||connections[label][0]!=='child';
  $('includePartner').checked=!$('coParent').hidden;
  if($('separateSpouseFamily')){const isPartner=connections[label][0]==='partner';$('separateSpouseFamily').hidden=!isPartner;$('linkSpouseHousehold').checked=isPartner&&label==='Husband'&&p.terms==='f'&&isMainScope()&&HierarchyFamilyViews.primaryLineageDescendant(members,id,currentMainScope());}
  if($('separateParentFamily')){const isParent=connections[label][0]==='parent';$('separateParentFamily').hidden=!isParent;$('keepFamilySeparate').checked=isParent&&(!!context.separateFamily||savedFamilyLinks.includes(id)||(!familyScope&&!!partner?.parents?.length&&!p.parents?.length));}
  setMode(existing);
 });
 $('newConnect').onclick=()=>setMode(false);
 $('existingConnect').onclick=()=>{setMode(true);$('quickSearch').focus()};
 $('quickSearch').oninput=updateResults;$('includePartner').onchange=()=>{updateResults();duplicateReview.update()};
 if(context.only&&buttons.length===1)buttons[0].click();
 $('advancedAdd').onclick=()=>editMember();
 $('quickForm').onsubmit=async e=>{
  e.preventDefault();
  if(!requireEditor('save connections'))return;
  if(!label)return toast('Choose a relationship first.');
  if(!existing&&!duplicateReview.approved())return toast('Review the existing names or confirm this is a different person.');
  const previous=structuredClone(members);
  const saveBtn=$('quickSave'),includePartner=$('includePartner').checked;
  const [type]=connections[label],separate=type==='parent'&&!!$('keepFamilySeparate')?.checked,linkSpouse=type==='partner'&&!!$('linkSpouseHousehold')?.checked;
  if((linkSpouse||separate&&!savedFamilyLinks.includes(id))&&savedFamilyLinks.length>=100)return toast('Remove an old family shortcut first.');
  const prevTarget=existing?structuredClone(get(chosen)):null;
  const added=existing?linkExisting(p,label,get(chosen),includePartner):linkRelative(p,label,$('quickName').value,includePartner);
  if(!added)return toast(existing?'Choose an eligible member.':'Please enter a name.');
  saveBtn.disabled=true;saveBtn.textContent=owner?'Saving...':'Sending...';
  try{
   if(!owner){
    const rec=get(added);
    const note=$('quickNote')?.value||'';
    members=previous;
    const payload=existing
     ?{anchorId:p.id,anchorName:p.name,targetId:rec.id,targetName:rec.name,label,linkType:type,includePartner,expectedPartnerId:includePartner?partner?.id:null,targetTerms:rec.terms!==prevTarget?.terms?rec.terms:undefined,targetRole:rec.role!==prevTarget?.role?rec.role:undefined}
     :{id:rec.id,name:rec.name,role:rec.role,gen:rec.gen,terms:rec.terms,parents:rec.parents,anchorId:p.id,anchorName:p.name,label,linkType:type,includePartner,expectedPartnerId:includePartner?partner?.id:null};
    await cloud.submitChangeRequest({action:existing?'link_relation':'add_member',targetMemberId:existing?rec.id:p.id,payload,note});
    closeModal();toast('Sent to owner for approval');return;
   }
   const fresh=existing
    ?await cloud.linkExistingRelation({
     anchorId:p.id,targetId:added,type,includePartner,partnerId:partner?.id,allMembers:members,
     targetTerms:get(added).terms!==prevTarget?.terms?get(added).terms:undefined,
     targetRole:get(added).role!==prevTarget?.role?get(added).role:undefined,
    })
    :await cloud.createMemberWithLinks({
     member:get(added),allMembers:members,type,anchorId:p.id,includePartner,
    });
   members=fresh.members;pendingRemote=null;
   if(familyScope?.linkKey){const changed=savedFamilyLink(familyScope.linkKey);if(changed)familyScope=changed.scope;}
   if(separate&&saveFamilyBoundary(p.id))establishLinkedMain(p.id);
   if(linkSpouse){const linked=HierarchyFamilyViews.partnerFamilyLink(members,p.id);if(linked)saveFamilyBoundary(linked.key);}
   let result=keepVisibleAfterSave(added,p.id);
   if(type==='child'&&result.linked){
    const home=mainRootsValid(familyHomeRoots)?currentMainScope():null;
    const dest=home&&HierarchyFamilyViews.describe(members,home,savedFamilyLinks,familyMainAnchors,familyMainLineage).visible.has(added)?home:HierarchyFamilyViews.scopeForMember(members,added,savedFamilyLinks,familyMainAnchors,familyMainLineage);
    if(familyDrawerState)closeFamilyDrawer(false,true);familyScope=dest;familyTrail=[];familyAhead=[];result={id:added,linked:false};
   }
   selected=result.id;profileTab='Details';closeModal();
   if(view!=='tree')setView('tree',false);
   refresh();toast(linkSpouse?'Partner added and household linked separately.':result.linked?'Saved in linked family · open the branch badge on '+p.name:existing?get(added).name+' connected as '+label.toLowerCase()+' of '+p.name:label+' added for '+p.name);
  }catch(err){
   members=previous;p=get(id);
   saveBtn.disabled=false;setMode(existing);
   toast(err.message||'Could not save connection.');
  }
 };
}
function editMember(id,prefill=null){
 if(!requireEditor('edit member profiles'))return;
 const owner=cloud.isOwner();
 let base=get(id)||{name:'',role:'',gen:gens().length?Math.max(0,...gens()):0,birth:'',death:'',parents:[]};
 let p={...base,...(prefill?.fields||{})};
 let selectedPhotoFile=null,photoRemoved=false,photoBusy=false,formDirty=false,discardPromptOpen=false;
 const hasInitialPhoto=Boolean(safePhotoUrl(p.photoUrl)||p.photoPath);
 let opts=(value,filter,disabledId='')=>'<option value="">None</option>'+members.filter(filter).map(q=>'<option value="'+esc(q.id)+'" '+(q.id===value?'selected':'')+(q.id===disabledId?' disabled':'')+'>'+esc(q.name)+(q.gen!==undefined?' (Gen '+(q.gen+1)+')':'')+'</option>').join('');
 const title=owner?(id?'Edit member':'Add person'):(id?'Request profile edit':'Suggest new person');
 const termOptions=[['','From role'],['m','Male'],['f','Female'],['n','Neutral']];
 const curTerm=['','m','f','n'].includes(p.terms)?p.terms:'';
 const rolePresets=['You','Father','Mother','Son','Daughter','Brother','Sister','Grandfather','Grandmother','Uncle','Aunt','Cousin','Partner'];
 openModal(title,
  '<form id="memberForm" novalidate aria-labelledby="modalTitle">'+
  (prefill?.trail?'<div class="form-context-pill"><strong>Proposed connection:</strong> '+esc(prefill.trail)+'. Shared parents are pre-selected below.</div>':'')+
  '<div id="formErrorBanner" class="form-error-banner" role="alert" hidden></div>'+
  '<div class="edit-hero">'+
   '<div class="edit-preview-wrap" aria-hidden="true">'+
    '<div class="edit-card-preview" id="editCardPreview">'+
     '<div class="edit-preview-photo" id="editPreviewPhoto"></div>'+
     '<div class="edit-preview-meta"><span id="editPreviewName"></span><small id="editPreviewYears"></small><i class="edit-preview-arrow">↗</i></div>'+
    '</div>'+
    '<span class="edit-preview-caption">Live card preview</span>'+
   '</div>'+
   '<div class="edit-upload-zone" id="photoDropZone">'+
    '<input id="photo" name="photo" type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="visually-hidden">'+
    '<div class="edit-portrait-preview" id="editPortraitPreview">'+
     '<strong id="photoStatusTitle">'+(hasInitialPhoto?'Update portrait':'Add a portrait')+'</strong>'+
     '<small id="photoStatusText">Drop a photo here or click to upload. Phone photos up to 20 MB are auto-optimized (GIFs up to 1 MB).</small>'+
     '<div class="photo-actions">'+
      '<label for="photo" class="subtle-btn photo-pick-btn">'+(hasInitialPhoto?'Replace photo':'Choose photo')+'</label>'+
      '<button type="button" class="subtle-btn danger photo-rm-btn" id="removePhotoBtn" '+(hasInitialPhoto?'':'hidden')+'>Remove</button>'+
     '</div>'+
    '</div>'+
    '<span class="photo-privacy-note">'+(owner?'Stored privately in Supabase Storage (signed URLs only).':'Held privately for owner approval before appearing on the tree.')+'</span>'+
   '</div>'+
  '</div>'+
  '<fieldset class="form-section"><legend>Identity</legend><div class="form-grid edit-profile-grid">'+
   '<div class="form-field wide"><label for="name">Full name <span class="req-mark" aria-hidden="true">*</span></label><input id="name" name="name" required maxlength="80" autocomplete="name" enterkeyhint="next" placeholder="e.g. Rajesh Singh" value="'+esc(p.name)+'" aria-describedby="name-hint" data-error="name-error"><small id="name-hint" class="field-hint">Shown on the family card and used for relationship searches.</small><div id="name-error" class="field-error" data-default="Please enter a full name." hidden></div><div id="formDuplicates" hidden></div></div>'+
   '<div class="form-field"><label for="role">Role / label <span class="opt-label">Optional</span></label><input id="role" name="role" maxlength="80" list="roleSuggestions" enterkeyhint="next" placeholder="e.g. Father, You, Aunt" value="'+esc(p.role)+'"><datalist id="roleSuggestions">'+rolePresets.map(r=>'<option value="'+r+'">').join('')+'</datalist></div>'+
   '<div class="form-field"><div class="label-row"><label for="gen">Generation <span class="req-mark" aria-hidden="true">*</span></label><span class="auto-pill" id="genAutoBadge" hidden>Auto</span></div><input id="gen" name="gen" type="text" inputmode="numeric" pattern="[0-9]{1,2}" maxlength="2" value="'+(p.gen+1)+'" required aria-describedby="genHelp" data-error="gen-error"><small id="genHelp" class="field-hint">Automatically arranged when linked.</small><div id="gen-error" class="field-error" data-default="Enter a generation from 1 to 20." hidden></div></div>'+
  '</div></fieldset>'+
  '<fieldset class="form-section"><legend>Life details</legend><div class="form-grid edit-profile-grid">'+
   '<div class="form-field"><label for="birth">Date of birth <span class="opt-label">Optional</span></label><div class="life-date-inputs"><input id="birth" name="birth" type="text" maxlength="12" enterkeyhint="next" placeholder="YYYY-MM-DD or YYYY" value="'+esc(p.birth)+'" aria-describedby="birth-hint" data-error="birth-error"><input id="birthCalendar" type="date" min="1000-01-01" max="2100-12-31" aria-label="Choose exact birth date"></div><small id="birth-hint" class="field-hint">Enter an exact date, or only the year if unknown.</small><div id="birth-error" class="field-error" data-default="Enter a real date (YYYY-MM-DD) or a year between 1000 and 2100." hidden></div></div>'+
   '<div class="form-field"><label for="death">Death date / year <span class="opt-label">Optional</span></label><div class="life-date-inputs"><input id="death" name="death" type="text" maxlength="12" enterkeyhint="next" placeholder="Leave blank if living" value="'+esc(p.death)+'" aria-describedby="death-hint" data-error="death-error"><input id="deathCalendar" type="date" min="1000-01-01" max="2100-12-31" aria-label="Choose exact death date"></div><small id="death-hint" class="field-hint">Exact date or year only; do not guess missing dates.</small><div id="death-error" class="field-error" data-default="Death date cannot be before birth date." hidden></div></div>'+
   '<div class="form-field wide"><span class="group-label" id="termsLabel">Family terms</span><div class="segmented-radios" role="radiogroup" aria-labelledby="termsLabel">'+
    termOptions.map(([k,v])=>'<label class="seg-option"><input type="radio" name="terms" value="'+k+'" '+(curTerm===k?'checked':'')+'><span>'+v+'</span></label>').join('')+
   '</div><small class="field-hint">Helps name relatives like Father/Mother, Uncle/Aunt, or Brother/Sister.</small></div>'+
  '</div></fieldset>'+
  '<fieldset class="form-section"><legend>Family connections</legend><p class="field-hint section-hint">Choose known relatives; generation positions adjust automatically when saved.</p><div class="form-grid edit-profile-grid">'+
   '<div class="form-field"><label for="parent1">Parent 1</label><select id="parent1" name="parent1">'+opts(p.parents?.[0],q=>q.id!==id,p.parents?.[1]||'')+'</select></div>'+
   '<div class="form-field"><label for="parent2">Parent 2</label><select id="parent2" name="parent2">'+opts(p.parents?.[1],q=>q.id!==id,p.parents?.[0]||'')+'</select></div>'+
   '<div class="form-field wide"><label for="partner">Partner / spouse</label><select id="partner" name="partner" data-error="partner-error">'+opts(p.spouse,q=>q.id!==id)+'</select><div id="partner-error" class="field-error" data-default="That member already has another partner." hidden></div></div>'+
  '</div></fieldset>'+
  '<fieldset class="form-section"><legend>About &amp; location</legend><div class="form-grid edit-profile-grid">'+
   '<div class="form-field wide"><label for="location">Location <span class="opt-label">Optional</span></label><input id="location" name="location" maxlength="100" autocomplete="address-level2" enterkeyhint="next" value="'+esc(p.location)+'" placeholder="City, state or country"></div>'+
   '<div class="form-field wide"><div class="label-row"><label for="bio">About <span class="opt-label">Optional</span></label><span class="char-count" id="bioCount">'+(String(p.bio||'').length)+' / 500</span></div><textarea id="bio" name="bio" rows="3" maxlength="500" placeholder="A short story, occupation, or memory to share with family">'+esc(p.bio)+'</textarea></div>'+
   (!owner?'<div class="form-field wide"><label for="submitterNote">Note for owner <span class="opt-label">Optional</span></label><input id="submitterNote" name="submitterNote" maxlength="300" placeholder="Explain what is being added or updated"></div>':'')+
  '</div></fieldset>'+
  '<div class="form-actions edit-form-actions">'+
   '<div class="action-left">'+(id?'<button type="button" class="subtle-btn danger" id="deleteMember">'+(owner?'Delete':'Request delete')+'</button>':'')+'<span id="dirtyBadge" class="dirty-badge" hidden>Unsaved changes</span></div>'+
   '<div class="action-right" id="normalActions"><button type="button" class="subtle-btn" id="cancelEdit">Cancel</button><button class="primary" id="saveMemberBtn" type="submit">'+(owner?(id?'Save changes':'Add person'):'Submit for approval')+'</button></div>'+
   '<div class="action-right discard-confirm" id="discardConfirm" hidden><span class="discard-msg">Discard edits?</span><button type="button" class="subtle-btn" id="keepEditingBtn">Keep editing</button><button type="button" class="subtle-btn danger" id="discardChangesBtn">Discard</button></div>'+
  '</div></form>','edit');

 const form=$('memberForm'),banner=$('formErrorBanner'),dropZone=$('photoDropZone');
 const getTerms=()=>form.querySelector('input[name="terms"]:checked')?.value??'';
 const duplicateReview=mountDuplicateReview($('name'),$('formDuplicates'),{excludeId:id||null,originalName:id?base.name:null});
 const snapshotForm=()=>JSON.stringify({name:$('name').value,role:$('role').value,gen:$('gen').value,birth:$('birth').value,death:$('death').value,terms:getTerms(),p1:$('parent1').value,p2:$('parent2').value,sp:$('partner').value,loc:$('location').value,bio:$('bio').value,note:$('submitterNote')?.value||'',photo:Boolean(selectedPhotoFile)||photoRemoved});
 let initialSnapshot='';

 function renderLivePreview(){
  const nm=$('name').value.trim()||'New member';
  const br=$('birth').value.trim(),dr=$('death').value.trim();
  const yr=cardYears({birth:br,death:dr})||($('role').value.trim()||'Member');
  $('editPreviewName').textContent=nm;
  $('editPreviewYears').textContent=yr;
  const slot=$('editPreviewPhoto');
  if(editPortraitObjectUrl){
   slot.style.background='';slot.style.backgroundImage='url("'+editPortraitObjectUrl+'")';slot.classList.remove('is-monogram');slot.textContent='';
  }else if(!photoRemoved&&safePhotoUrl(p.photoUrl)){
   slot.style.background='';slot.style.backgroundImage='url("'+p.photoUrl+'")';slot.classList.remove('is-monogram');slot.textContent='';
  }else{
   const tint=autoColor(id||nm.toLowerCase()),initials=nm.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase()||'?';
   slot.style.backgroundImage='';slot.style.setProperty('--card-tint',tint);slot.classList.add('is-monogram');slot.textContent=initials;
  }
 }
 function updateDirty(){
  if(!initialSnapshot)return;
  formDirty=snapshotForm()!==initialSnapshot;
  if($('dirtyBadge'))$('dirtyBadge').hidden=!formDirty;
  if(!formDirty&&discardPromptOpen)toggleDiscardPrompt(false);
 }
 function toggleDiscardPrompt(show){
  discardPromptOpen=show;
  $('normalActions').hidden=show;
  $('discardConfirm').hidden=!show;
  if(show)$('keepEditingBtn').focus();
 }
 modalBeforeClose=()=>{
  if(!formDirty)return true;
  if(discardPromptOpen)return false;
  toggleDiscardPrompt(true);
  announceForm('You have unsaved changes. Choose Keep editing or Discard.');
  return false;
 };
 $('cancelEdit').onclick=()=>closeModal(false);
 $('keepEditingBtn').onclick=()=>toggleDiscardPrompt(false);
 $('discardChangesBtn').onclick=()=>closeModal(true);

 function syncParentDisables(){
  const p1=$('parent1').value,p2=$('parent2').value;
  [...$('parent1').options].forEach(o=>{if(o.value)o.disabled=o.value===p2});
  [...$('parent2').options].forEach(o=>{if(o.value)o.disabled=o.value===p1});
 }
 function updateGenerationHelp(){
  syncParentDisables();
  const parentsSelected=[...new Set([$('parent1').value,$('parent2').value].filter(Boolean))];
  const partnerSelected=$('partner').value,hasChildren=Boolean(id&&children(get(id)).length);
  const linked=parentsSelected.length>0||Boolean(partnerSelected)||hasChildren;
  $('gen').readOnly=linked;
  if($('genAutoBadge'))$('genAutoBadge').hidden=!linked;
  const candidate=parentsSelected.map(x=>get(x)?.gen).filter(Number.isInteger);
  if(candidate.length&&candidate.every(x=>x===candidate[0])&&candidate[0]<19)$('gen').value=String(candidate[0]+2);
  else if(!candidate.length&&partnerSelected&&get(partnerSelected))$('gen').value=String(get(partnerSelected).gen+1);
  $('genHelp').textContent=linked?'Recalculated automatically when saved.':'Starting generation for an unconnected person.';
  validateField('partner');
 }
 function validateField(key){
  const el=$(key);if(!el)return true;
  let msg='';
  if(key==='name'){if(!el.value.trim())msg='Please enter a full name.'}
  else if(key==='gen'){const n=Number(el.value);if(!Number.isInteger(n)||n<1||n>20)msg='Enter a generation from 1 to 20.'}
  else if(key==='birth'){if(!HierarchyLifeDates.validOrUnchanged(el.value.trim(),id?String(base.birth||'').trim():''))msg='Enter a real date (YYYY-MM-DD) or year between 1000 and 2100.'}
  else if(key==='death'){
   if(!HierarchyLifeDates.validOrUnchanged(el.value.trim(),id?String(base.death||'').trim():''))msg='Enter a real date (YYYY-MM-DD) or year between 1000 and 2100.';
   else if(HierarchyLifeDates.impossibleOrder($('birth').value,el.value)&&(!id||$('birth').value.trim()!==String(base.birth||'').trim()||el.value.trim()!==String(base.death||'').trim()))msg='Death date cannot be before birth date.';
  }else if(key==='partner'){
   const sp=el.value;if(sp&&get(sp)?.spouse&&get(sp).spouse!==id)msg=get(sp).name+' already has a partner linked.';
  }
  setFieldError(el,msg);
  return !msg;
 }
 function showBanner(msg=''){
  banner.textContent=msg;banner.hidden=!msg;
  if(msg){announceForm(msg);banner.scrollIntoView?.({block:'nearest',behavior:'smooth'})}
 }
 for(const key of ['birth','death']){
  const input=$(key),calendar=$(key+'Calendar');
  const sync=()=>{const parsed=HierarchyLifeDates.parse(input.value);calendar.value=parsed.valid&&parsed.precision==='day'?parsed.text:''};
  sync();
  input.addEventListener('input',sync);
  calendar.addEventListener('change',()=>{if(calendar.value){input.value=calendar.value;input.dispatchEvent(new Event('input',{bubbles:true}));validateField(key);if(key==='birth')validateField('death')}});
 }
 ['name','gen','birth','death','partner'].forEach(k=>{
  const el=$(k);if(!el)return;
  el.addEventListener('blur',()=>{if(el.value||k==='name'||k==='gen')validateField(k)});
  el.addEventListener('input',()=>{if(el.getAttribute('aria-invalid')==='true')validateField(k);showBanner('')});
  if(k==='partner')el.addEventListener('change',()=>{validateField(k);showBanner('')});
 });
 $('bio').addEventListener('input',()=>{$('bioCount').textContent=$('bio').value.length+' / 500'});
 for(const key of ['parent1','parent2','partner'])$(key).addEventListener('change',()=>{updateGenerationHelp();updateDirty()});
 form.addEventListener('input',()=>{renderLivePreview();updateDirty()});
 form.addEventListener('change',()=>{renderLivePreview();updateDirty()});

 async function handlePhotoFile(rawFile){
  if(!rawFile)return;
  photoBusy=true;$('photoStatusTitle').textContent='Optimizing photo...';$('photoStatusText').textContent='Resizing cleanly for fast private uploads.';
  dropZone.classList.add('is-busy');
  try{
   const result=await optimizePortraitFile(rawFile);
   clearEditPortraitPreview();
   selectedPhotoFile=result.file;photoRemoved=false;
   editPortraitObjectUrl=URL.createObjectURL(result.file);
   const sizeNote=result.optimized?formatBytes(result.originalSize)+' → '+formatBytes(result.file.size)+' (auto-optimized)':formatBytes(result.file.size)+' · Ready';
   $('photoStatusTitle').textContent=result.file.name.slice(0,36);
   $('photoStatusText').textContent=sizeNote;
   dropZone.querySelector('.photo-pick-btn').textContent='Replace photo';
   $('removePhotoBtn').hidden=false;
   renderLivePreview();updateDirty();announceForm('Portrait ready: '+sizeNote);
  }catch(err){
   selectedPhotoFile=null;$('photo').value='';
   $('photoStatusTitle').textContent=(!photoRemoved&&hasInitialPhoto)?'Update portrait':'Add a portrait';
   $('photoStatusText').textContent=err.message||'Could not load that image.';
   showBanner(err.message||'Choose a supported image under 20 MB.');
  }finally{
   photoBusy=false;dropZone.classList.remove('is-busy');
  }
 }
 $('photo').addEventListener('change',()=>handlePhotoFile($('photo').files?.[0]));
 $('removePhotoBtn').onclick=()=>{
  clearEditPortraitPreview();selectedPhotoFile=null;photoRemoved=true;$('photo').value='';
  $('photoStatusTitle').textContent='Photo removed';
  $('photoStatusText').textContent='Save to switch this card back to monogram initials.';
  dropZone.querySelector('.photo-pick-btn').textContent='Choose photo';
  $('removePhotoBtn').hidden=true;
  renderLivePreview();updateDirty();
 };
 ['dragenter','dragover'].forEach(ev=>dropZone.addEventListener(ev,e=>{e.preventDefault();dropZone.classList.add('is-drag')}));
 ['dragleave','drop'].forEach(ev=>dropZone.addEventListener(ev,e=>{e.preventDefault();dropZone.classList.remove('is-drag')}));
 dropZone.addEventListener('drop',e=>{const f=e.dataTransfer?.files?.[0];if(f)handlePhotoFile(f)});

 updateGenerationHelp();
 renderLivePreview();
 initialSnapshot=snapshotForm();

 if(id)$('deleteMember').onclick=async()=>{
  if(!requireEditor('delete members'))return;
  if(!owner){
   const note=$('submitterNote')?.value||'';
   if(!confirm('Ask the owner to remove '+p.name+' from Hierarchy?')){if(prefill?.menuDelete)closeModal(true);return}
   $('deleteMember').disabled=true;
   try{
    await cloud.submitChangeRequest({action:'delete_member',targetMemberId:id,payload:{name:p.name,role:p.role,gen:p.gen},note});
    closeModal(true);toast('Removal request sent to owner');
   }catch(err){$('deleteMember').disabled=false;showBanner(err.message||'Could not submit request.')}
   return;
  }
  if(!confirm('Delete '+p.name+' and their connections permanently from Supabase?')){if(prefill?.menuDelete)closeModal(true);return}
  $('deleteMember').disabled=true;
  try{
   const fresh=await cloud.deleteMember(id,p.photoPath);
   members=fresh.members;
   selected=null;closeInspector();closeModal(true);refresh();toast('Member removed');
  }catch(err){
   $('deleteMember').disabled=false;
   showBanner(err.message||'Could not delete member.');
  }
 };
 form.onsubmit=async e=>{
  e.preventDefault();
  if(!requireEditor('save member profiles'))return;
  if(photoBusy)return showBanner('Please wait a second while your photo finishes optimizing.');
  const fieldChecks=['name','gen','birth','death','partner'].map(k=>[k,validateField(k)]);
  const firstBad=fieldChecks.find(([,ok])=>!ok);
  if(firstBad){
   const el=$(firstBad[0]);
   showBanner(el?.validationMessage||'Please review the highlighted fields.');
   el?.focus();return;
  }
  let gen=+$('gen').value-1,pa=[...new Set([$('parent1').value,$('parent2').value].filter(Boolean))],sp=$('partner').value,birth=$('birth').value.trim(),death=$('death').value.trim();
  let name=$('name').value.trim(),termsVal=getTerms();
  if(!duplicateReview.approved()){showBanner('Review the possible duplicate names above or confirm this is a different person.');return}
  if(prefill?.sibling){
   const plan=HierarchyRelationships.siblingPlan(members,prefill.sibling.anchorId,prefill.sibling.selectedParents,id||null);
   if(!plan.ok)return showBanner(plan.reason);
   if(plan.parents.some(parentId=>!pa.includes(parentId)))return showBanner('Keep the chosen shared parents and existing parent links, or cancel this shortcut.');
  }
  if(pa.some(x=>!get(x)||x===id||id&&ancestorsOf(x).has(id)))return showBanner('A person cannot be their own ancestor.');
  const btn=$('saveMemberBtn');btn.disabled=true;btn.textContent=owner?'Saving...':'Submitting...';
  showBanner('');
  const previous=structuredClone(members);
  const oldSpouseId=p.spouse||null;
  let newId=id||crypto.randomUUID(),photoUrl=photoRemoved?'':(p.photoUrl||''),photoPath=photoRemoved?'':(p.photoPath||''),oldPhotoToDelete=null;
  try{
   if(!owner){
    let reqPhotoPath='';
    if(selectedPhotoFile){const up=await cloud.uploadPortrait(newId,selectedPhotoFile,'requests');reqPhotoPath=up.photoPath}
    await cloud.submitChangeRequest({
     action:id?'edit_member':'add_member',
     targetMemberId:id||null,
     payload:{id:newId,name,terms:termsVal,role:$('role').value.trim()||'Member',gen,birth,death,parents:pa,spouse:sp||'',location:$('location').value.trim(),bio:$('bio').value.trim(),photoPath:photoRemoved?'':(reqPhotoPath||undefined),...(prefill?.sibling?{smartSibling:prefill.sibling}:{})},
     note:$('submitterNote')?.value||'',
    });
    closeModal(true);toast('Sent to owner for approval');return;
   }
   if(selectedPhotoFile){
    const uploaded=await cloud.uploadPortrait(newId,selectedPhotoFile,'members');
    oldPhotoToDelete=p.photoPath||null;
    photoUrl=uploaded.photoUrl;
    photoPath=uploaded.photoPath;
   }else if(photoRemoved&&p.photoPath){
    oldPhotoToDelete=p.photoPath;
   }
   let next={...p,id:newId,name,terms:termsVal,role:$('role').value.trim()||'Member',gen,birth,death,parents:pa,spouse:sp||undefined,location:$('location').value.trim(),bio:$('bio').value.trim(),photoUrl,photoPath};
   members.forEach(q=>{if(q.spouse===newId&&q.id!==sp)delete q.spouse;if(q.id===sp)q.spouse=newId});
   if(id)members=members.map(q=>q.id===id?next:q);else members.push(next);
   const fresh=await cloud.saveMember({member:next,isNew:!id,oldSpouseId,allMembers:members});
   if(oldPhotoToDelete)await cloud.deletePortrait(oldPhotoToDelete);
   members=fresh.members;pendingRemote=null;const result=keepVisibleAfterSave(newId,selected);selected=result.id;closeModal(true);refresh();toast(result.linked?'Saved outside the current family · use linked branches or All relatives':id?'Changes saved':'Added to Hierarchy');
  }catch(err){
   members=previous;
   btn.disabled=false;btn.textContent=owner?(id?'Save changes':'Add person'):'Submit for approval';
   showBanner(err.message||'Could not save member.');
  }
 };
}
let adminTab='pending',lastGeneratedInvite=null;
function formatWhen(ts){try{return new Date(ts).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})}catch{return ts||''}}
function describeRequest(r){
 const p=r.payload||{};
 const parts=[];
 if(p.role)parts.push(['Role',p.role]);
 if(p.gen!==undefined)parts.push(['Generation','Gen '+(Number(p.gen)+1)]);
 if(p.birth)parts.push(['Birth',p.birth]);
 if(p.death)parts.push(['Death',p.death]);
 if(p.location)parts.push(['Location',p.location]);
 if(p.anchorName)parts.push(['Connected to',p.anchorName+(p.label?' ('+p.label+')':'')]);
 if(p.bio)parts.push(['About',p.bio]);
 if(Array.isArray(p.parents)&&p.parents.length)parts.push(['Parents',p.parents.map(id=>get(id)?.name||id).join(', ')]);
 if(p.spouse)parts.push(['Partner',get(p.spouse)?.name||p.spouse]);
 return parts;
}
async function renderAdminView(){
 const el=$('otherView'),owner=cloud?.isOwner?.();
 if(!cloud?.canView?.()){setLocked(true);renderAuthGate();return}
 if(!owner){
  el.innerHTML='<div class="view-header"><div><h1>My Requests</h1><p>Track entries you submitted to the Hierarchy owner for approval.</p></div><button class="primary" id="myReqAdd">＋ Suggest entry</button></div><div id="adminBody"><p class="modal-note">Loading requests...</p></div>';
  el.querySelector('#myReqAdd').onclick=()=>editMember();
  try{
   const reqs=await cloud.listChangeRequests();
   const body=el.querySelector('#adminBody');
   body.innerHTML=reqs.length?'<div class="admin-list">'+reqs.map(r=>'<article class="admin-card"><div class="admin-card-head"><div><h3>'+esc(r.payload?.name||get(r.target_member_id)?.name||'Connection request')+'</h3><div class="admin-card-meta"><span class="admin-badge '+esc(r.action)+'">'+esc(r.action.replace('_',' '))+'</span><span class="admin-badge '+esc(r.status)+'">'+esc(r.status)+'</span><span>'+esc(formatWhen(r.created_at))+'</span></div></div>'+(r.previewUrl?'<img class="req-avatar" src="'+esc(r.previewUrl)+'" alt="Proposed portrait">':'')+'</div>'+
    '<div class="admin-diff">'+describeRequest(r).map(([k,v])=>'<div><small>'+esc(k)+'</small>'+esc(v)+'</div>').join('')+'</div>'+
    (r.submitter_note?'<p class="modal-note">Your note: '+esc(r.submitter_note)+'</p>':'')+
    (r.reviewer_note?'<p class="modal-note"><strong>Owner note:</strong> '+esc(r.reviewer_note)+'</p>':'')+
    (r.status==='pending'?'<div class="admin-actions"><button class="subtle-btn danger" data-withdraw="'+esc(r.id)+'" data-photo="'+esc(r.payload?.photoPath||'')+'">Withdraw request</button></div>':'')+'</article>').join('')+'</div>':'<div class="empty">You have not submitted any requests yet. Click “Suggest entry” to propose a new person or edit.</div>';
   body.querySelectorAll('[data-withdraw]').forEach(btn=>btn.onclick=async()=>{
    if(!confirm('Withdraw this pending request?'))return;
    try{await cloud.withdrawChangeRequest(btn.dataset.withdraw,btn.dataset.photo);toast('Request withdrawn');renderAdminView()}
    catch(err){toast(err.message||'Could not withdraw request.')}
   });
  }catch(err){el.querySelector('#adminBody').innerHTML='<div class="empty">'+esc(err.message||'Could not load requests.')+'</div>'}
  return;
 }
 el.innerHTML='<div class="view-header"><div><h1>Admin & Approvals</h1><p>Only you (owner) can approve entries, manage contributors, and issue shareable invite links.</p></div></div>'+
  '<div class="admin-tabs" role="tablist">'+
  [['pending','Pending Entries'],['links','Share Links'],['access','People & Access'],['history','History']].map(([k,lbl])=>'<button type="button" role="tab" data-admin-tab="'+k+'" aria-selected="'+(adminTab===k)+'">'+lbl+'</button>').join('')+
  '</div><div id="adminBody"><p class="modal-note">Loading...</p></div>';
 el.querySelectorAll('[data-admin-tab]').forEach(b=>b.onclick=()=>{adminTab=b.dataset.adminTab;renderAdminView()});
 const body=el.querySelector('#adminBody');
 try{
  if(adminTab==='pending'||adminTab==='history'){
   const all=await cloud.listChangeRequests();
   const list=adminTab==='pending'?all.filter(r=>r.status==='pending'):all.filter(r=>r.status!=='pending');
   body.innerHTML=list.length?'<div class="admin-list">'+list.map(r=>'<article class="admin-card" data-req-card="'+esc(r.id)+'"><div class="admin-card-head"><div><h3>'+esc(r.payload?.name||get(r.target_member_id)?.name||'Connection update')+'</h3><div class="admin-card-meta"><span class="admin-badge '+esc(r.action)+'">'+esc(r.action.replace('_',' '))+'</span><span class="admin-badge '+esc(r.status)+'">'+esc(r.status)+'</span><span>From '+esc(r.submitted_email)+'</span><span>·</span><span>'+esc(formatWhen(r.created_at))+'</span></div></div>'+(r.previewUrl?'<img class="req-avatar" src="'+esc(r.previewUrl)+'" alt="Submitted portrait">':'')+'</div>'+
    '<div class="admin-diff">'+describeRequest(r).map(([k,v])=>'<div><small>'+esc(k)+'</small>'+esc(v)+'</div>').join('')+'</div>'+
    (r.submitter_note?'<p class="modal-note"><strong>Submitter note:</strong> '+esc(r.submitter_note)+'</p>':'')+
    (r.status==='pending'
     ?'<div class="admin-actions"><input class="admin-note-input" placeholder="Optional reviewer note" maxlength="300" data-note-for="'+esc(r.id)+'"><button class="primary" data-approve="'+esc(r.id)+'">✓ Approve & apply</button><button class="subtle-btn danger" data-reject="'+esc(r.id)+'">✕ Reject</button></div>'
     :(r.reviewer_note?'<p class="modal-note"><strong>Your note:</strong> '+esc(r.reviewer_note)+'</p>':'')+'<div class="admin-card-meta">Reviewed '+esc(formatWhen(r.reviewed_at))+'</div>')+'</article>').join('')+'</div>'
    :'<div class="empty">'+(adminTab==='pending'?'All caught up — no pending entries waiting for approval.':'No reviewed requests yet.')+'</div>';
   list.forEach(r=>{
    const ap=body.querySelector('[data-approve="'+CSS.escape(r.id)+'"]');
    const rj=body.querySelector('[data-reject="'+CSS.escape(r.id)+'"]');
    const noteEl=body.querySelector('[data-note-for="'+CSS.escape(r.id)+'"]');
    if(ap)ap.onclick=async()=>{
     ap.disabled=true;if(rj)rj.disabled=true;
     try{
      const fresh=await cloud.reviewChangeRequest(r,'approved',noteEl?.value||'',members);
      if(fresh?.members){members=fresh.members;stats()}
      toast('Approved and added live to Hierarchy');renderAdminView();
     }catch(err){ap.disabled=false;if(rj)rj.disabled=false;toast(err.message||'Could not approve request.')}
    };
    if(rj)rj.onclick=async()=>{
     if(!confirm('Reject this request? Any temporary portrait upload will be removed.'))return;
     rj.disabled=true;if(ap)ap.disabled=true;
     try{
      await cloud.reviewChangeRequest(r,'rejected',noteEl?.value||'',members);
      toast('Request rejected');renderAdminView();
     }catch(err){rj.disabled=false;if(ap)ap.disabled=false;toast(err.message||'Could not reject request.')}
    };
   });
  }else if(adminTab==='links'){
   const links=await cloud.listInviteLinks();
   const createdBox=lastGeneratedInvite
    ?'<div class="invite-link-box"><input id="newInviteUrl" readonly value="'+esc(lastGeneratedInvite.url)+'" aria-label="Shareable invite link"><button class="primary" id="copyInviteBtn" type="button">Copy link</button><button class="subtle-btn" id="copyWaBtn" type="button">Copy WhatsApp text</button></div><p class="modal-note" style="margin:-8px 0 16px">Copy this link now — for security, only its SHA-256 hash is stored in Supabase.</p>'
    :'';
   body.innerHTML='<form id="inviteForm" class="invite-builder"><div class="form-field"><label for="invLabel">Link label</label><input id="invLabel" required maxlength="80" placeholder="e.g. Family WhatsApp group"></div><div class="form-field"><label for="invMax">Max uses</label><input id="invMax" type="number" min="1" max="500" placeholder="Unlimited"></div><div class="form-field"><label for="invDays">Expires (days)</label><input id="invDays" type="number" min="1" max="365" value="30"></div><button class="primary" type="submit">Generate link</button></form>'+
    createdBox+
    (links.length?'<div class="admin-list">'+links.map(l=>'<article class="admin-card"><div class="admin-card-head"><div><h3>'+esc(l.label)+'</h3><div class="admin-card-meta"><span class="admin-badge '+(l.active?'approved':'rejected')+'">'+(l.active?'Active':'Paused')+'</span><span>Used '+l.uses_count+(l.max_uses?' / '+l.max_uses:'')+'</span>'+(l.expires_at?'<span>· Expires '+esc(formatWhen(l.expires_at))+'</span>':'<span>· No expiry</span>')+'</div></div><div class="admin-actions" style="margin-top:0"><button class="subtle-btn" data-toggle-inv="'+esc(l.id)+'" data-active="'+(!l.active)+'">'+(l.active?'Pause':'Resume')+'</button><button class="subtle-btn danger" data-del-inv="'+esc(l.id)+'">Revoke</button></div></div></article>').join('')+'</div>':'<div class="empty">No shareable invite links yet. Generate one above to invite people to view Hierarchy and submit entries for your approval.</div>');
   if($('copyInviteBtn'))$('copyInviteBtn').onclick=async()=>{try{await navigator.clipboard.writeText(lastGeneratedInvite.url);toast('Invite link copied')}catch{$('newInviteUrl').select();toast('Select and copy the link')}};
   if($('copyWaBtn'))$('copyWaBtn').onclick=async()=>{const msg='Join our private Hierarchy tree to view and submit your details for approval:\n'+lastGeneratedInvite.url;try{await navigator.clipboard.writeText(msg);toast('WhatsApp invite message copied')}catch{toast('Could not copy message')}};
   body.querySelector('#inviteForm').onsubmit=async e=>{
    e.preventDefault();
    try{
     const res=await cloud.createInviteLink({label:$('invLabel').value,maxUses:$('invMax').value||null,expiresDays:$('invDays').value||null});
     lastGeneratedInvite={url:res.shareUrl,label:res.invite.label};
     toast('Shareable invite link created');renderAdminView();
    }catch(err){toast(err.message||'Could not create invite link.')}
   };
   body.querySelectorAll('[data-toggle-inv]').forEach(b=>b.onclick=async()=>{
    try{await cloud.toggleInviteLink(b.dataset.toggleInv,b.dataset.active==='true');renderAdminView()}
    catch(err){toast(err.message||'Could not update link.')}
   });
   body.querySelectorAll('[data-del-inv]').forEach(b=>b.onclick=async()=>{
    if(!confirm('Revoke and delete this invite link?'))return;
    try{await cloud.deleteInviteLink(b.dataset.delInv);lastGeneratedInvite=null;renderAdminView()}
    catch(err){toast(err.message||'Could not revoke link.')}
   });
  }else if(adminTab==='access'){
   const [reqs,wks]=await Promise.all([cloud.listAccessRequests(),cloud.listWorkspaceMembers()]);
   const pend=reqs.filter(r=>r.status==='pending');
   body.innerHTML='<h3 style="margin:0 0 12px">Pending access requests ('+pend.length+')</h3>'+
    (pend.length?'<div class="admin-list" style="margin-bottom:24px">'+pend.map(r=>'<article class="admin-card"><div class="admin-card-head"><div><h3>'+esc(r.email)+'</h3><div class="admin-card-meta"><span class="admin-badge pending">Pending</span><span>'+esc(formatWhen(r.created_at))+'</span></div></div><div class="admin-actions" style="margin-top:0"><button class="primary" data-allow-user="'+esc(r.user_id)+'" data-email="'+esc(r.email)+'">Approve as contributor</button><button class="subtle-btn danger" data-deny-user="'+esc(r.user_id)+'">Decline</button></div></div>'+(r.note?'<p class="modal-note">Note: '+esc(r.note)+'</p>':'')+'</article>').join('')+'</div>':'<div class="empty" style="margin-bottom:24px">No pending access requests.</div>')+
    '<h3 style="margin:0 0 12px">Workspace members ('+wks.length+')</h3><div class="admin-list">'+
    wks.map(w=>'<article class="admin-card"><div class="admin-card-head"><div><h3>'+esc(w.email)+'</h3><div class="admin-card-meta"><span class="admin-badge '+(w.role==='owner'?'approved':'add_member')+'">'+esc(w.role)+'</span><span>Joined '+esc(formatWhen(w.created_at))+'</span></div></div>'+(w.role!=='owner'?'<button class="subtle-btn danger" data-rm-user="'+esc(w.user_id)+'">Remove access</button>':'')+'</div></article>').join('')+'</div>';
   body.querySelectorAll('[data-allow-user]').forEach(b=>b.onclick=async()=>{
    try{await cloud.approveAccessRequest(b.dataset.allowUser,b.dataset.email);toast('Contributor approved');renderAdminView()}
    catch(err){toast(err.message||'Could not approve user.')}
   });
   body.querySelectorAll('[data-deny-user]').forEach(b=>b.onclick=async()=>{
    try{await cloud.rejectAccessRequest(b.dataset.denyUser);toast('Request declined');renderAdminView()}
    catch(err){toast(err.message||'Could not decline user.')}
   });
   body.querySelectorAll('[data-rm-user]').forEach(b=>b.onclick=async()=>{
    if(!confirm('Remove this contributor’s access to Hierarchy?'))return;
    try{await cloud.removeContributor(b.dataset.rmUser);toast('Access removed');renderAdminView()}
    catch(err){toast(err.message||'Could not remove user.')}
   });
  }
 }catch(err){body.innerHTML='<div class="empty">'+esc(err.message||'Could not load admin data.')+'</div>'}
}
function refresh(){endPath();stats();if(view==='tree'){layout();if(selected&&$('inspector').classList.contains('open'))renderInspector();initialFit();if(selected)focus(selected)}else renderView()}
function showAppearance(id=selected){
  const current=get(id)||get(selected)||members[0];
  const editor=cloud?.canEdit?.();
  const colorSection=current?'<div class="appearance-group"><h3>Personal connection color</h3><p class="modal-note">Override the palette for a member.'+(editor?' Saved live in Supabase.':' View-only account.')+'</p><div class="form-field"><label for="appearanceMember">Member</label><select id="appearanceMember">'+members.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===current.id?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></div><div class="custom-color-row"><label for="memberColorInput">Connection color</label><input type="color" id="memberColorInput" aria-label="Member connection color"><span id="colorHex"></span><button class="subtle-btn" id="autoMemberColor">Automatic</button></div><div id="customRibbonPreview" class="custom-ribbon-preview"></div><p class="modal-note" id="colorStatus"></p></div>':'';
  openModal('Appearance',
    '<div class="appearance-group"><h3>Theme</h3><div class="theme-options">'+
    [['dark','Dark','◐'],['light','Light','☀'],['system','System','◉']].map(([value,label,icon])=>'<button type="button" class="theme-option '+(appearancePrefs.theme===value?'chosen':'')+'" data-theme-choice="'+value+'" aria-pressed="'+(appearancePrefs.theme===value)+'"><span class="theme-preview '+value+'"><i></i><b></b><i></i></span><span>'+icon+' '+label+'</span></button>').join('')+
    '</div></div><div class="appearance-group"><h3>Member card style</h3><p class="modal-note">Choose a common card design. Photos, relationships, sizes and layout stay unchanged. Saved on this browser.</p><div class="card-style-options">'+Object.entries(cardStyles).map(([key,label])=>'<button type="button" class="card-style-option '+(appearancePrefs.cardStyle===key?'chosen':'')+'" data-card-style-choice="'+key+'" aria-pressed="'+(appearancePrefs.cardStyle===key)+'"><span class="card-style-preview" data-style="'+key+'" aria-hidden="true"><i>'+cardIcon('person')+'</i><b>Sample name</b><small>Family member</small></span><strong>'+label+'</strong></button>').join('')+'</div><button class="subtle-btn" type="button" id="resetCardStyle">Reset card style only</button></div><div class="appearance-group"><h3>Connection palette</h3><p class="modal-note">Choose a ribbon palette, or assign a stable color to every member automatically.</p><div class="palette-options">'+Object.entries(paletteLabels).map(([key,label])=>'<button class="palette-option '+(appearancePrefs.palette===key?'chosen':'')+'" data-palette-choice="'+key+'" aria-pressed="'+(appearancePrefs.palette===key)+'"><span class="palette-preview" style="background:linear-gradient(95deg,'+paletteColors[key].join(',')+')"></span><span>'+label+'</span></button>').join('')+'</div></div>'+
    colorSection+'<div class="form-actions"><button class="subtle-btn" id="resetAppearance">Reset appearance</button><button class="primary" id="doneAppearance">Done</button></div>','appearance');
  let colorTimer;
  function updateSwatches(){if(!current||!$('appearanceMember'))return;const p=get($('appearanceMember').value),c=displayedMemberColor(p);$('memberColorInput').value=c;$('colorHex').textContent=c.toUpperCase();$('customRibbonPreview').style.background='linear-gradient(95deg,'+paletteColors[appearancePrefs.palette][0]+','+c+','+paletteColors[appearancePrefs.palette].at(-1)+')';$('colorStatus').textContent=validColor(p.connectionColor)?'Using a custom color for '+p.name+'.':'No personal override — using the selected palette.'}
  function markChoices(){document.querySelectorAll('[data-theme-choice]').forEach(b=>{const active=b.dataset.themeChoice===appearancePrefs.theme;b.classList.toggle('chosen',active);b.setAttribute('aria-pressed',active)});document.querySelectorAll('[data-palette-choice]').forEach(b=>{const active=b.dataset.paletteChoice===appearancePrefs.palette;b.classList.toggle('chosen',active);b.setAttribute('aria-pressed',active)});document.querySelectorAll('[data-card-style-choice]').forEach(b=>{const active=b.dataset.cardStyleChoice===appearancePrefs.cardStyle;b.classList.toggle('chosen',active);b.setAttribute('aria-pressed',active)});updateSwatches()}
  $('modalBody').querySelectorAll('[data-theme-choice]').forEach(b=>b.onclick=()=>{appearancePrefs.theme=b.dataset.themeChoice;updateAppearance();markChoices()});
  $('modalBody').querySelectorAll('[data-palette-choice]').forEach(b=>b.onclick=()=>{appearancePrefs.palette=b.dataset.paletteChoice;updateAppearance();markChoices()});
  $('modalBody').querySelectorAll('[data-card-style-choice]').forEach(b=>b.onclick=()=>{if(!Object.hasOwn(cardStyles,b.dataset.cardStyleChoice))return;appearancePrefs.cardStyle=b.dataset.cardStyleChoice;setThemeAttribute();syncAlbumPortals();saveAppearance();markChoices()});
  $('resetCardStyle').onclick=()=>{appearancePrefs.cardStyle=defaultAppearance.cardStyle;setThemeAttribute();syncAlbumPortals();saveAppearance();markChoices()};
  if($('appearanceMember')){
   $('appearanceMember').onchange=updateSwatches;
   $('memberColorInput').oninput=()=>{const p=get($('appearanceMember').value),col=$('memberColorInput').value;p.connectionColor=col;updateAppearance();updateSwatches();if(cloud?.canEdit?.()){clearTimeout(colorTimer);colorTimer=setTimeout(()=>cloud.updateColor(p.id,col).catch(err=>toast(err.message||'Could not save color.')),260)}};
   $('autoMemberColor').onclick=async()=>{const p=get($('appearanceMember').value);delete p.connectionColor;updateAppearance();updateSwatches();if(cloud?.canEdit?.()){try{await cloud.updateColor(p.id,null)}catch(err){toast(err.message||'Could not clear color.')}}else toast('Preview only — editor role required to save.')};
  }
  $('resetAppearance').onclick=async()=>{if(confirm('Reset theme, palette and custom member colors?')){appearancePrefs={...defaultAppearance};members.forEach(p=>delete p.connectionColor);updateAppearance();markChoices();if(cloud?.canEdit?.()){try{await Promise.all(members.map(p=>cloud.updateColor(p.id,null)))}catch(err){toast(err.message||'Could not reset saved colors.')}}toast('Appearance restored')}};
  $('doneAppearance').onclick=closeModal;updateSwatches();
}
function exportTreeBackup(){
 if(!members.length)return toast('No records to export yet.');
 const url=URL.createObjectURL(new Blob([JSON.stringify(members.map(({photoUrl,...p})=>p),null,2)],{type:'application/json'}));
 let a=document.createElement('a');a.href=url;a.download='hierarchy-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 toast('Tree structure exported (profiles and links only)');
}
function openMilestones(){
 if(!cloud?.canView?.())return toast('Sign in to view family dates.');
 window.HierarchyMilestones.open({openModal,members,isOwner:cloud.isOwner(),list:()=>cloud.listFamilyEvents(),save:e=>cloud.saveFamilyEvent(e),remove:id=>cloud.removeFamilyEvent(id),onToast:toast});
}
function openFamilyHistory(){
 if(!cloud?.isOwner?.())return toast('Owner access required.');
 window.HierarchyHistory.open({openModal,list:(before,limit)=>cloud.listHistory(before,limit),undo:id=>cloud.undoHistory(id),onRestored:fresh=>{members=fresh.members;pendingRemote=null;refresh();}});
}
function openPartnerships(id){
 const person=get(id);if(!person||!cloud?.canView?.())return;
 window.HierarchyPartnerships.open({openModal,person,members,isOwner:cloud.isOwner(),list:id=>cloud.listFormerPartnerships(id),end:(a,b,status,date)=>cloud.endPartnership(a,b,status,date),link:(child,parent)=>cloud.linkExistingRelation({anchorId:child,targetId:parent,type:'parent',includePartner:false}),onChanged:fresh=>{members=fresh.members;pendingRemote=null;closeModal();refresh();},onToast:toast});
}
function openDuplicateMerge(){
 if(!cloud?.isOwner?.())return toast('Owner access required.');
 window.HierarchyDuplicateMerge.open({openModal,members,merge:(keep,duplicate)=>cloud.mergeDuplicates(keep,duplicate),onMerged:fresh=>{members=fresh.members;pendingRemote=null;if(selected&&!get(selected))selected=null;closeModal();refresh();},onToast:toast,downloadBackup:exportTreeBackup});
}
function closeMobilePopovers(restoreFocus=false){
 for(const [triggerId,menuId] of [['mobileViews','nav'],['treeTools','treeToolMenu']]){
  const trigger=$(triggerId),menu=$(menuId);
  if(menu?.classList.contains('popover-open')){menu.classList.remove('popover-open');trigger?.setAttribute('aria-expanded','false');if(restoreFocus)trigger?.focus()}
 }
}
function toggleMobilePopover(trigger,menu){
 const open=menu.classList.contains('popover-open');closeMobilePopovers();
 if(!open){menu.classList.add('popover-open');trigger.setAttribute('aria-expanded','true')}
}
$('mobileViews').onclick=()=>toggleMobilePopover($('mobileViews'),$('nav'));
$('treeTools').onclick=()=>toggleMobilePopover($('treeTools'),$('treeToolMenu'));
document.addEventListener('click',e=>{
 const t=e.target;
 if(!t.closest('#mobileViews,#treeTools,#nav,#treeToolMenu'))closeMobilePopovers();
 else if(t.closest('#nav button,#treeToolMenu button'))closeMobilePopovers();
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&document.querySelector('.popover-open')){e.preventDefault();e.stopImmediatePropagation();closeMobilePopovers(true)}
},true);
window.addEventListener('resize',()=>{if(!mobile())closeMobilePopovers()});
function settings(){
 const st=cloud?.getState?.()||{};
 const roleText=st.role?st.role[0].toUpperCase()+st.role.slice(1):'Pending';
 openModal('Settings',
  '<p class="modal-note">Private Hierarchy workspace'+(st.projectRef?' ('+esc(st.projectRef)+')':'')+'. Zero dummy data — only authorized signed-in members can view records or download private portraits via signed URLs.</p>'+
  '<div class="settings-row"><div><h3>Account & access</h3><p>'+esc(st.user?.email||'Not signed in')+' · '+esc(roleText)+'</p></div><button class="subtle-btn" id="settingsAuth">Manage</button></div>'+
  '<div class="settings-row"><div><h3>Appearance</h3><p>Choose a theme and personalize ribbon colors.</p></div><button class="subtle-btn" data-appearance>Customize</button></div>'+
  '<div class="settings-row"><div><h3>Export tree structure</h3><p>Download profiles, connections and portrait references as JSON. Photo files, milestones, former partnerships and history are not included. This is not a full backup.</p></div><button class="subtle-btn" id="export">Export</button></div>'+
  '<div class="settings-row"><div><h3>Import tree structure</h3><p>Replace profiles and connections from a JSON file. Profiles missing from the file may be removed; existing dependent records may prevent the import. Other family records and photo files are not restored.</p></div><button class="subtle-btn" id="import">Import</button><input id="importFile" type="file" accept="application/json,.json" hidden></div>'+
  '<div class="settings-row"><div><h3>Family milestones</h3><p>Birthdays, anniversaries and exact family dates.</p></div><button class="subtle-btn" id="settingsMilestones">Open</button></div>'+
  (st.isOwner?'<div class="settings-row"><div><h3>Family history</h3><p>Review recent approved changes and safely undo a profile edit.</p></div><button class="subtle-btn" id="settingsHistory">Open</button></div><div class="settings-row"><div><h3>Review duplicate profiles</h3><p>Merge matching names only after review; conflicting details are rejected.</p></div><button class="subtle-btn" id="settingsDuplicates">Review</button></div>':'')+
  '<div class="settings-row"><div><h3>Sign out</h3><p>Clear your session from this browser.</p></div><button class="subtle-btn danger" id="settingsSignOut">Sign out</button></div>','settings');
 $('settingsAuth').onclick=()=>openAuthModal();
 $('settingsSignOut').onclick=async()=>{try{await cloud.signOut();updateCloudUI(cloud.getState());closeModal();setLocked(true);renderAuthGate('You have signed out safely.');toast('Signed out')}catch(err){toast(err.message||'Could not sign out.')}};
 $('export').onclick=exportTreeBackup;
 $('settingsMilestones').onclick=openMilestones;
 if($('settingsHistory'))$('settingsHistory').onclick=openFamilyHistory;
 if($('settingsDuplicates'))$('settingsDuplicates').onclick=openDuplicateMerge;
 $('import').onclick=()=>{if(!requireEditor('import records to Supabase'))return;$('importFile').click()};
 $('importFile').onchange=async()=>{
  if(!requireEditor('import records to Supabase'))return;
  try{
   const input=$('importFile'),file=input.files[0];
   if(!file)return;
   input.value=''; // Permit retrying the same file after cancellation or validation failure.
   let data=JSON.parse(await file.text());
   if(!Array.isArray(data)||!data.length||data.length>1000)throw Error();
   const ids=new Set(data.map(p=>p.id));
   if(ids.size!==data.length||data.some(p=>typeof p.id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(p.id)||typeof p.name!=='string'||!p.name.trim()||!Number.isInteger(p.gen)||p.gen<0||p.gen>19||!Array.isArray(p.parents)||p.parents.some(id=>!ids.has(id)||id===p.id)||p.spouse&&!ids.has(p.spouse)))throw Error();
   if(!confirm('Replace tree profiles and connections? Profiles missing from the file may be removed. Photo files, milestones, former partnerships and history are not restored. Older files can reinstate a previous partner link. This is not a complete family backup. Continue?'))return;
   const cleaned=data.map(p=>({...p,photoUrl:'',photoPath:typeof p.photoPath==='string'&&/^members\/[A-Za-z0-9._-]+$/.test(p.photoPath)?p.photoPath:''}));
   const fresh=await cloud.replaceAllMembers(cleaned);
   members=fresh.members;selected=members[0]?.id||null;closeModal();refresh();toast('Tree structure imported');
  }catch(err){toast(err?.message||'Invalid Hierarchy tree structure file.')}
 };
}
let pickerCloseTimer;
function openPicker(){if(!members.length){toast('Add members first to browse the carousel.');return}endPath();clearTimeout(pickerCloseTimer);$('picker').classList.remove('closing');if(view!=='tree')setView('tree');pickerIndex=Math.max(0,members.findIndex(p=>p.id===selected));$('arcCards').replaceChildren();$('picker').hidden=false;document.body.classList.add('picker-open');renderArc();$('pickerClose').focus()}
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
$('fit').onclick=fit;$('focus').onclick=()=>selected&&focus(selected);$('zoomIn').onclick=()=>zoom(1.2);$('zoomOut').onclick=()=>zoom(1/1.2);$('addMember').onclick=()=>members.length&&selected?quickConnect(selected):editMember();$('mobileAdd').onclick=()=>members.length&&selected?quickConnect(selected):editMember();if($('emptyAddBtn'))$('emptyAddBtn').onclick=()=>editMember();$('authOpen').onclick=()=>openAuthModal();$('settingsOpen').onclick=settings;$('appearanceOpen').onclick=()=>showAppearance(selected);$('searchOpen').onclick=search;$('mainProfile').onclick=()=>{let p=get(selected)||members[0];if(!p)return editMember();select(p.id,true,false)};$('closeModal').onclick=()=>closeModal(false);let modalPressedBackdrop=false;$('modal').addEventListener('pointerdown',e=>{modalPressedBackdrop=e.target===$('modal')});$('modal').addEventListener('pointerup',e=>{if(modalPressedBackdrop&&e.target===$('modal'))closeModal(false);modalPressedBackdrop=false});
viewport.addEventListener('pointermove',previewSuperRibbon);
viewport.addEventListener('pointerleave',()=>{if(superHovered){superHovered=null;paintSuperHighlight();updateTransform()}});
viewport.addEventListener('click',e=>{if(!familyScope?.overview||dragMoved||route.length||e.target.closest('.node,button,.super-highlight-bar,.empty-tree-card'))return;const next=hitSuperRibbon(e);superHovered=null;superPinned=next&&superPinned?.key!==next.key?next:null;paintSuperHighlight();updateTransform()});
viewport.addEventListener('dblclick',e=>{if(!dragMoved&&!route.length){const group=hitSuperRibbon(e);if(group){e.preventDefault();openSuperBranch(group)}}});
$('superOpenBranch').onclick=()=>openSuperBranch(activeSuperGroup());
$('superHighlightClear').onclick=()=>resetSuperHighlight(true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&familyScope?.overview&&(superHovered||superPinned)&&$('modal').hidden&&$('picker').hidden)resetSuperHighlight(true)});
viewport.addEventListener('click',e=>{if(!dragMoved&&!route.length&&!e.target.closest('.node,.empty-tree-card')&&(selected||$('inspector').classList.contains('open')))closeInspector()});
document.addEventListener('click',e=>{let btn=e.target.closest('button');if(!btn)return;if(btn.dataset.view)setView(btn.dataset.view);else if(btn.dataset.openProfile&&!dragMoved)select(btn.dataset.openProfile,true,false);else if(btn.dataset.node&&!dragMoved){const id=btn.dataset.node,already=selected===id&&btn.closest('.node')?.classList.contains('selected');if(mobile()&&!already)select(id,false,true);else select(id,true,false)}else if(btn.dataset.arc&&!arcMoved){closePicker();select(btn.dataset.arc,true,true)}else if(btn.dataset.jump){if(!$('modal').hidden)closeModal();select(btn.dataset.jump,true,true)}else if(btn.hasAttribute('data-appearance'))showAppearance(btn.dataset.appearance||selected);else if(btn.dataset.connect)quickConnect(btn.dataset.connect);else if(btn.dataset.familyLink)linkFamilyDialog(btn.dataset.familyLink);else if(btn.dataset.mainLineage){if(!$('modal').hidden)closeModal();useLineageAsMain(btn.dataset.mainLineage,btn.dataset.lineageFocus)}else if(btn.dataset.householdMain){if(!$('modal').hidden)closeModal();useHouseholdAsMain(btn.dataset.householdMain)}else if(btn.dataset.partnership)openPartnerships(btn.dataset.partnership);else if(btn.dataset.edit)editMember(btn.dataset.edit);else if(btn.dataset.tab){profileTab=btn.dataset.tab;renderInspector()}else if(btn.dataset.gallery){let p=get(btn.dataset.gallery);openModal(p.name,'<div class="gallery-item">'+avatar(p)+'</div><button class="edit-btn" data-jump="'+esc(p.id)+'">View in tree</button>','gallery')}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('modal').hidden)closeModal();else if(!$('picker').hidden)closePicker();else if(selected||$('inspector').classList.contains('open'))closeInspector()}if(!$('picker').hidden&&members.length){if(e.key==='ArrowRight'){e.preventDefault();turn(1)}if(e.key==='ArrowLeft'){e.preventDefault();turn(-1)}if(e.key==='Enter'&&e.target===$('pickerClose')){e.preventDefault();select(members[pickerIndex].id,true,true);closePicker()}}});
let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(!$('app').hidden&&view==='tree')route.length?showStep(true):initialFit();if(!$('picker').hidden&&members.length)renderArc()},100)});
const memberActions=$('memberActions');
viewport.addEventListener('contextmenu',e=>{
 const card=e.target.closest('.node[data-node]');
 if(!card){closeMemberActions(false);return}
 const opener=card.querySelector('[data-member-menu]');
 if(openMemberActions(card.dataset.node,e.clientX,e.clientY,opener))e.preventDefault();
});
viewport.addEventListener('keydown',e=>{
 if(e.key!=='ContextMenu'&&!(e.shiftKey&&e.key==='F10'))return;
 const card=e.target.closest('.node[data-node]');if(!card)return;
 const opener=card.querySelector('[data-member-menu]'),box=(opener||card).getBoundingClientRect();
 if(openMemberActions(card.dataset.node,box.left,box.bottom,opener)){e.preventDefault();e.stopPropagation()}
});
document.addEventListener('click',e=>{
 const opener=e.target.closest('[data-member-menu]');
 if(opener){
  if(dragMoved)return;
  if(memberActionTarget===opener.dataset.memberMenu&&!memberActions.hidden){closeMemberActions();return}
  const box=opener.getBoundingClientRect();
  openMemberActions(opener.dataset.memberMenu,box.left,box.bottom,opener);
  return;
 }
 const action=e.target.closest('[data-member-action]');
 if(action&&memberActions.contains(action))handleMemberAction(action.dataset.memberAction);
});
memberActions.addEventListener('keydown',e=>{
 const items=[...memberActions.querySelectorAll('[role="menuitem"]')],index=items.indexOf(document.activeElement);
 if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeMemberActions();return}
 if(e.key==='Tab'){closeMemberActions();return}
 if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key)||!items.length)return;
 e.preventDefault();e.stopPropagation();
 const next=e.key==='Home'?0:e.key==='End'?items.length-1:e.key==='ArrowDown'?(index+1)%items.length:(index-1+items.length)%items.length;
 items[next].focus();
});
document.addEventListener('pointerdown',e=>{
 if(!memberActions.hidden&&!memberActions.contains(e.target)&&!e.target.closest('[data-member-menu]'))closeMemberActions(false);
},true);
viewport.addEventListener('wheel',()=>closeMemberActions(false),{passive:true});
window.addEventListener('resize',()=>closeMemberActions(false));
$('familyDrawerClose').onclick=()=>closeFamilyDrawer(true);
$('familyDrawerFull').onclick=()=>closeFamilyDrawer(false);
$('familyModeFull').onclick=()=>setFamilyMode('full');$('familyModeDrawer').onclick=()=>setFamilyMode('drawer');
window.addEventListener('resize',updateFamilyMode);
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||!familyDrawerState||!$('modal').hidden||!$('picker').hidden||!$('memberActions').hidden||route.length)return;
 e.preventDefault();e.stopImmediatePropagation();closeFamilyDrawer(true);
},true);
$('familyToggle').onclick=()=>{if(familyDrawerState)closeFamilyDrawer(false);setFamilySidebar($('familySidebar').hidden,true)};
$('familyClose').onclick=()=>setFamilySidebar(false,true);$('familySidebarBackdrop').onclick=()=>setFamilySidebar(false,true);
$('familySearch').oninput=renderFamilySidebar;
$('superNavigatorToggle').onclick=()=>toggleSuperNavigator($('superNavigator').hidden);
$('superNavigatorClose').onclick=()=>toggleSuperNavigator(false);
$('superNavigatorFit').onclick=()=>fit();
$('superNavigatorExit').onclick=()=>{$('familySuperQuick').click()};
$('superMemberSearch').oninput=renderSuperMembers;
$('superGenerations').onclick=e=>{const b=e.target.closest('[data-super-gen]');if(b){if(mobile())toggleSuperNavigator(false,false);jumpSuperGeneration(Number(b.dataset.superGen))}};
$('superMembers').onclick=e=>{const b=e.target.closest('[data-super-member]');if(b){const id=b.dataset.superMember;if(mobile())toggleSuperNavigator(false,false);select(id,false,true)}};
$('familySuper').onclick=familySuper;$('familySuperQuick').onclick=()=>{if(familyScope?.connection&&familyTrail.at(-1)?.scope?.overview){familyBack();return}if(familyScope?.overview){if(familyTrail.length)familyBack();else familyHome()}else familySuper()};$('familyAll').onclick=familyAll;$('familyBack').onclick=familyBack;$('familyReturn').onclick=familyBack;$('familyNext').onclick=familyForward;$('familyForward').onclick=familyForward;$('familyHome').onclick=familyHome;$('familyHomeQuick').onclick=familyHome;$('familyMakeLineageMain').onclick=()=>{const link=familyScope?.linkKey?savedFamilyLink(familyScope.linkKey):null;if(link?.kind==='parents')useLineageAsMain(link.bridge);};$('familySetMain').onclick=saveMainFamily;$('familyForget').onclick=forgetMainFamily;
document.addEventListener('click',e=>{
 const albumLinks=e.target.closest('[data-album-links]');if(albumLinks&&!dragMoved&&appearancePrefs.cardStyle==='album'){const id=albumLinks.dataset.albumLinks;select(id,false,true);albumLinks.closest('.node')?.querySelector('.album-family-slot button')?.focus();return}
 const partner=e.target.closest('[data-family-partner]');if(partner&&!dragMoved){const id=partner.dataset.familyPartner;const link=HierarchyFamilyViews.recommendPartnerLink(members,id,currentMainScope(),savedFamilyLinks);if(link)separatePartnerHere(id,savedFamilyLinks.includes(id)&&!HierarchyFamilyViews.isBoundaryLink(members,id,savedFamilyLinks,familyMainAnchors,familyMainLineage));return}
 const parentStart=e.target.closest('[data-family-parents-new]');if(parentStart&&!dragMoved){linkFamilyDialog(parentStart.dataset.familyParentsNew,true);return}
 const separate=e.target.closest('[data-family-separate]');if(separate&&!dragMoved){separateFamilyHere(separate.dataset.familySeparate);return}
 const manage=e.target.closest('[data-family-manage]');if(manage){linkFamilyDialog(manage.dataset.familyManage);return}
 const saved=e.target.closest('[data-family-saved]');if(saved&&!dragMoved){openSavedFamily(saved.dataset.familySaved);return}
 const root=e.target.closest('[data-family-root]');
 if(root){familyNavigate({roots:[root.dataset.familyRoot],include:[],stopAt:[]},root.dataset.familyRoot);return}
 const portal=e.target.closest('[data-family-bridge]');
 if(portal&&!dragMoved)openFamilyPortal(portal.dataset.familyBridge,portal.dataset.familyKind);
});
$('familySidebar').addEventListener('keydown',e=>{
 if(e.key!=='Tab')return;
 const nodes=[...$('familySidebar').querySelectorAll('button,input,select,a[href]')].filter(el=>!el.disabled&&!el.closest('[hidden]'));
 if(!nodes.length)return;
 if(e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes.at(-1).focus()}
 else if(!e.shiftKey&&document.activeElement===nodes.at(-1)){e.preventDefault();nodes[0].focus()}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('familySidebar').hidden&&$('modal').hidden&&$('picker').hidden){setFamilySidebar(false,true)}});
setFamilySidebar(false);
updateAppearance();updateCloudUI();setLocked(true);renderAuthGate();
if(cloud?.init){
 cloud.init({
  status:st=>updateCloudUI(st),
  auth:st=>{
   updateCloudUI(st);
   if(!st.canView){setLocked(true);renderAuthGate()}
  },
  counts:()=>updateCloudUI(cloud.getState()),
  inviteError:msg=>toast(msg||'Invite link is invalid or expired.'),
  adminChanged:()=>{
   updateCloudUI(cloud.getState());
   if(view==='admin'&&!$('app').hidden)renderAdminView();
  },
  ready:data=>{
   setLocked(false);
   applyRemoteData(data);
   requestAnimationFrame(initialFit);
  },
  remote:data=>{
   if(!$('modal').hidden||route.length){pendingRemote=data;return}
   applyRemoteData(data);
   toast('Hierarchy updated live');
  },
 }).then(res=>{
  if(res?.state)updateCloudUI(res.state);
  if(res?.loaded&&res?.state?.canView){
   setLocked(false);
   applyRemoteData(res);
   requestAnimationFrame(initialFit);
  }else{
   setLocked(true);
   renderAuthGate();
  }
 });
}
