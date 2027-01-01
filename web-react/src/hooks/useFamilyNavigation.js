import {connectionScope,connectionValid} from '../domain/connectionFocus.js';
import {useMemo,useState} from 'react';
import {describe,rootScope,suggestedMainRoots,parentFamilyLink,partnerHomeForLink,scopeForMember,repairMainRoots,familyLink,householdForMember,mainLineageForMember,suggestMainHousehold} from '../domain/familyGraph.js';
export function useFamilyNavigation(members){
 const [homeRoots,setHomeRoots]=useState(()=>suggestedMainRoots(members));
 const [mainState,setMain]=useState(()=>{const roots=suggestedMainRoots(members);return {scope:roots.length?{...rootScope(roots),main:true}:null,selected:null}});
 const [trailState,setTrail]=useState([]);const [aheadState,setAhead]=useState([]);
 const [drawer,setDrawer]=useState(null);
 const [drawerTrail,setDrawerTrail]=useState([]);const [drawerAhead,setDrawerAhead]=useState([]);
 const [openMode,setOpenMode]=useState('drawer');
 const [savedLinks,setSavedLinks]=useState([]);
 const [anchors,setAnchors]=useState([]);const [lineage,setLineage]=useState(null);
 // Prune stale ribbon history before rendering or permitting navigation.
 const validEntry=entry=>!entry.scope?.connection||connectionValid(members,entry.scope.connection);
 let trail=trailState.filter(validEntry),ahead=aheadState.filter(validEntry),main=mainState;
 if(!validEntry(mainState)){
  main={scope:{overview:true,roots:[],include:[],stopAt:[]},selected:null};
  if(trail.at(-1)?.scope?.overview)trail=trail.slice(0,-1);
  if(ahead.at(-1)?.scope?.overview)ahead=ahead.slice(0,-1);
  setMain(main);
 }
 if(trail.length!==trailState.length)setTrail(trail);
 if(ahead.length!==aheadState.length)setAhead(ahead);
 const repairedHome=useMemo(()=>repairMainRoots(members,homeRoots,savedLinks,anchors,lineage),[members,homeRoots,savedLinks,anchors,lineage]);
 const homeScope=repairedHome.length?{...rootScope(repairedHome),main:true}:null;
 const links=useMemo(()=>savedLinks.map(id=>familyLink(members,id)).filter(Boolean),[savedLinks,members]);
 const primary=useMemo(()=>{
  const projection=describe(members,main.scope,savedLinks,anchors,lineage);
  if(main.scope?.overview||main.scope?.connection)return projection;
  for(const link of links){
   if(!projection.visible.has(link.bridge)||main.scope?.stopAt?.includes(link.bridge))continue;
   const entries=projection.portals.get(link.bridge)||[];
   if(!entries.some(p=>p.kind===link.kind))projection.portals.set(link.bridge,[...entries,link]);
  }
  return projection;
 },[members,main.scope,links,savedLinks,anchors,lineage]);
 const secondary=useMemo(()=>drawer?describe(members,drawer.scope,savedLinks,anchors,lineage):null,[members,drawer,savedLinks,anchors,lineage]);
 const remember=()=>{setAhead([]);setTrail(prev=>[...prev,main].slice(-50))};
 function openFull(scope,selected=null){
  remember();setMain({scope,selected});setDrawer(null);setDrawerTrail([]);setDrawerAhead([]);
 }
 function openPortal(portal,{mobile=false,fromDrawer=false}={}){
  const next={scope:portal.scope,selected:portal.bridge};
  if(mobile||openMode==='full'&&!fromDrawer){openFull(next.scope,next.selected);return}
  setDrawerAhead([]);if(drawer){setDrawerTrail(prev=>[...prev,drawer].slice(-50))}else setDrawerTrail([]);
  setDrawer(next);
 }
 function back(){
  if(!trail.length)return;
  setAhead(prev=>[...prev,main].slice(-50));setMain(trail.at(-1));setTrail(prev=>prev.slice(0,-1));
 }
 function forward(){if(!ahead.length)return;setTrail(prev=>[...prev,main].slice(-50));setMain(ahead.at(-1));setAhead(prev=>prev.slice(0,-1))}
 function drawerBack(){
  if(!drawerTrail.length){setDrawer(null);return}
  setDrawerAhead(prev=>[...prev,drawer].slice(-50));setDrawer(drawerTrail.at(-1));setDrawerTrail(prev=>prev.slice(0,-1));
 }
 function drawerForward(){if(!drawerAhead.length)return;setDrawerTrail(prev=>[...prev,drawer].slice(-50));setDrawer(drawerAhead.at(-1));setDrawerAhead(prev=>prev.slice(0,-1))}
 function all(){setTrail([]);setAhead([]);setMain({scope:links.length?homeScope:null,selected:null});setDrawer(null);setDrawerTrail([]);setDrawerAhead([])}
 function home(){remember();setMain({scope:homeScope,selected:null});setDrawer(null);setDrawerTrail([]);setDrawerAhead([])}
 function superCanvas(){if(!main.scope?.overview)openFull({overview:true,roots:[],include:[],stopAt:[]})}
 function focusConnection(group){const scope=connectionScope(group);if(main.scope?.overview&&scope&&connectionValid(members,scope.connection))openFull(scope)}
 function setHome(){
  if(!main.scope||main.scope.overview||main.scope.connection||main.scope.include?.length)return;
  setLineage(null);const roots=repairMainRoots(members,main.scope.roots,savedLinks,anchors);setHomeRoots(roots);setMain(prev=>({...prev,scope:{...rootScope(roots),main:true}}));
 }
 function select(id,fromDrawer=false){
  if(fromDrawer){setDrawer(prev=>prev?{...prev,selected:id}:null);return}
  if(!primary.visible.has(id)){const home=homeScope;openFull(savedLinks.length&&home&&describe(members,home,savedLinks,anchors,lineage).visible.has(id)?home:scopeForMember(members,id,savedLinks,anchors,lineage),id);return}
  setMain(prev=>({...prev,selected:id}));
 }
 function saveLink(id,{mobile=false,asMain=false}={}){
  const link=familyLink(members,id);if(!link)return;
  setSavedLinks(prev=>prev.includes(id)?prev:[...prev,id].slice(0,100));
  const roots=link.kind==='partner'?householdForMember(members,link.bridge):partnerHomeForLink(members,id);
  if(asMain){setLineage(null);setHomeRoots(roots.length?roots:[id]);openFull({...rootScope(roots.length?roots:[id]),main:true},id);return}
  if(!main.scope&&!homeRoots.length){setHomeRoots(roots.length?roots:[id]);setMain({scope:{...rootScope(roots.length?roots:[id]),main:true},selected:id})}
  openPortal(link,{mobile});
 }
 function useHouseholdMain(id){const roots=householdForMember(members,id);if(!roots.length)return;setLineage(null);setAnchors(roots);setHomeRoots(roots);setMain({scope:{...rootScope(roots),main:true},selected:id});setDrawer(null);setDrawerTrail([]);setDrawerAhead([]);setTrail([]);setAhead([])}
 function useLineageMain(id,focusId=id){
  const choice=mainLineageForMember(members,id);if(!choice)return;
  setLineage(choice.lineage);setAnchors(choice.anchors);setHomeRoots(choice.roots);setMain({scope:{...rootScope(choice.roots),main:true},selected:focusId});setDrawer(null);setTrail([]);setAhead([]);setDrawerTrail([]);setDrawerAhead([]);
 }
 function forgetLink(id){setSavedLinks(prev=>prev.filter(x=>x!==id))}
 function promoteDrawer(){
  if(drawer)openFull(drawer.scope,drawer.selected);
 }
 return {main,drawer,primary,secondary,openMode,setOpenMode,homeRoots,setHome,home,all,superCanvas,focusConnection,back,forward,canBack:trail.length>0,canForward:ahead.length>0,
  openFull,openPortal,saveLink,forgetLink,useHouseholdMain,useLineageMain,ambiguous:suggestMainHousehold(members,savedLinks,anchors).ambiguous,links,select,drawerBack,drawerForward,canDrawerForward:drawerAhead.length>0,closeDrawer:()=>{setDrawer(null);setDrawerTrail([]);setDrawerAhead([])},promoteDrawer};
}
