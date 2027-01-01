import {useMemo,useState} from 'react';
import {describe,rootScope,suggestedMainRoots} from '../domain/familyGraph.js';
export function useFamilyNavigation(members){
 const [homeRoots,setHomeRoots]=useState(()=>suggestedMainRoots(members));
 const [main,setMain]=useState(()=>{const roots=suggestedMainRoots(members);return {scope:roots.length?rootScope(roots):null,selected:null}});
 const [trail,setTrail]=useState([]);
 const [drawer,setDrawer]=useState(null);
 const [drawerTrail,setDrawerTrail]=useState([]);
 const [openMode,setOpenMode]=useState('drawer');
 const primary=useMemo(()=>describe(members,main.scope),[members,main.scope]);
 const secondary=useMemo(()=>drawer?describe(members,drawer.scope):null,[members,drawer]);
 const remember=()=>setTrail(prev=>[...prev,main].slice(-50));
 function openFull(scope,selected=null){
  remember();setMain({scope,selected});setDrawer(null);setDrawerTrail([]);
 }
 function openPortal(portal,{mobile=false,fromDrawer=false}={}){
  const next={scope:portal.scope,selected:portal.bridge};
  if(mobile||openMode==='full'&&!fromDrawer){openFull(next.scope,next.selected);return}
  if(drawer){setDrawerTrail(prev=>[...prev,drawer].slice(-50))}else setDrawerTrail([]);
  setDrawer(next);
 }
 function back(){
  if(!trail.length){setMain({scope:homeRoots.length?rootScope(homeRoots):null,selected:null});return}
  setMain(trail.at(-1));setTrail(prev=>prev.slice(0,-1));
 }
 function drawerBack(){
  if(!drawerTrail.length){setDrawer(null);return}
  setDrawer(drawerTrail.at(-1));setDrawerTrail(prev=>prev.slice(0,-1));
 }
 function all(){setTrail([]);setMain({scope:null,selected:null});setDrawer(null);setDrawerTrail([])}
 function home(){setTrail([]);setMain({scope:homeRoots.length?rootScope(homeRoots):null,selected:null});setDrawer(null);setDrawerTrail([])}
 function setHome(){
  if(!main.scope||main.scope.include?.length)return;
  setHomeRoots([...main.scope.roots]);
 }
 function select(id,fromDrawer=false){
  if(fromDrawer){setDrawer(prev=>prev?{...prev,selected:id}:null);return}
  if(!primary.visible.has(id)){openFull(null,id);return}
  setMain(prev=>({...prev,selected:id}));
 }
 function promoteDrawer(){
  if(drawer)openFull(drawer.scope,drawer.selected);
 }
 return {main,drawer,primary,secondary,openMode,setOpenMode,homeRoots,setHome,home,all,back,canBack:trail.length>0,
  openFull,openPortal,select,drawerBack,closeDrawer:()=>{setDrawer(null);setDrawerTrail([])},promoteDrawer};
}
