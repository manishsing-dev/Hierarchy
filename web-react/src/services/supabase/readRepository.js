import {parseSnapshot} from './snapshot.js';
import {attachPortraits} from './portraits.js';
const empty=(status,message='')=>({status,message,user:null,role:null,members:[],settings:null,unavailablePortraits:0});
export function createReadRepository(client,{origin,bucket='portraits'}){
 let generation=0;
 const cancel=()=>{generation++};
 async function load(){
  const ticket=++generation,cancelled=()=>ticket!==generation;
  try{
   // Server-verified user and server-owned workspace role, never user_metadata.
   const auth=await client.auth.getUser();
   if(cancelled())return null;
   const user=auth.data?.user;
   if(auth.error||!user?.id)return empty('signed-out','Sign in with an authorized test account.');
   const membership=await client.from('workspace_members').select('role').eq('user_id',user.id).maybeSingle();
   if(cancelled())return null;
   const role=membership.data?.role;
   if(membership.error||!['owner','contributor'].includes(role))return empty('denied','Family access was not verified.');
   const snapshot=await client.rpc('hierarchy_snapshot');
   if(cancelled())return null;
   if(snapshot.error)return empty('error','Could not load the private family tree.');
   const parsed=parseSnapshot(snapshot.data);
   const portraits=await attachPortraits(client,parsed.members,{origin,bucket,cancelled});
   if(cancelled()||!portraits)return null;
   return {status:'ready',message:'Read-only test workspace',user:{id:user.id},role,settings:parsed.settings,members:portraits.members,unavailablePortraits:portraits.unavailable};
  }catch{
   if(cancelled())return null;
   return empty('error','The private workspace could not be verified.');
  }
 }
 // No family mutations, invitations, account registration, password reset or role changes exposed here.
 async function signIn(email,password){
  cancel();
  const {error}=await client.auth.signInWithPassword({email,password});
  if(error)return false;
  return true;
 }
 async function signOut(){
  cancel();const {error}=await client.auth.signOut({scope:'local'});return !error;
 }
 function subscribe(listener){
  const {data}=client.auth.onAuthStateChange((event,session)=>{
   // Do not await Supabase methods in this callback; session identity is only an invalidation hint.
   cancel();listener({event,identity:session?.user?.id||null});
  });
  return()=>{cancel();data?.subscription?.unsubscribe()};
 }
 return {load,signIn,signOut,subscribe,cancel};
}
export {empty as emptyWorkspaceState};
