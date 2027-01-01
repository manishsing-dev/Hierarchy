import {useCallback,useEffect,useRef,useState} from 'react';
import {emptyWorkspaceState} from '../services/supabase/readRepository.js';
export function useReadWorkspace(repository){
 const [state,setState]=useState(()=>emptyWorkspaceState('loading'));
 const epoch=useRef(0),timer=useRef(null),operation=useRef(0),blocked=useRef(false),active=useRef(false);
 function publish(next){if(active.current)setState(next)}
 function invalidate(){epoch.current++;clearTimeout(timer.current);repository.cancel()}
 const refresh=useCallback(async()=>{
  if(!active.current||blocked.current)return;
  const ticket=++epoch.current;
  // Hide the previous snapshot during re-verification, even for a refreshed token.
  publish(emptyWorkspaceState('loading'));
  try{
   const next=await repository.load();
   if(active.current&&!blocked.current&&ticket===epoch.current&&next)publish(next);
  }catch{
   if(active.current&&!blocked.current&&ticket===epoch.current)publish(emptyWorkspaceState('error','Could not verify family access.'));
  }
 },[repository]);
 useEffect(()=>{
  active.current=true;
  const unsub=repository.subscribe(({event,identity})=>{
   invalidate();
   if(blocked.current)return;
   if(event==='SIGNED_OUT'||!identity){
    operation.current++;publish(emptyWorkspaceState('signed-out'));return;
   }
   publish(emptyWorkspaceState('loading'));
   // Don't call async Supabase methods in the auth callback.
   timer.current=setTimeout(refresh,0);
  });
  refresh();
  return()=>{active.current=false;operation.current++;invalidate();unsub()};
 },[repository,refresh]);
 async function signIn(email,password){
  invalidate();const request=++operation.current;blocked.current=false;publish(emptyWorkspaceState('loading'));
  try{
   const ok=await repository.signIn(email,password);
   if(request!==operation.current||!active.current||blocked.current)return false;
   if(!ok){publish(emptyWorkspaceState('signed-out','Sign-in failed. Check credentials or access.'));return false}
   clearTimeout(timer.current);await refresh();return true;
  }catch{
   if(request===operation.current&&!blocked.current)publish(emptyWorkspaceState('signed-out','Sign-in failed.'));
   return false;
  }
 }
 async function signOut(){
  // Never restore a private snapshot after this explicit action, even on provider failure.
  blocked.current=true;invalidate();const request=++operation.current;
  publish(emptyWorkspaceState('loading','Signing out…'));
  let ok=false;
  try{ok=await repository.signOut()}catch{}
  if(request!==operation.current||!active.current)return;
  publish(emptyWorkspaceState(ok?'signed-out':'signout-error',ok?'':'Could not confirm sign-out. Retry before leaving this browser.'));
 }
 return {state,refresh,signIn,signOut};
}
