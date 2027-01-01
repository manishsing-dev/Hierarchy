import {memberPortraitPath} from './snapshot.js';
const SIGNED_TTL=3600;
const BATCH_SIZE=80;
function safeSignedUrl(value,origin,bucket,path){
 try{
  const url=new URL(value),wanted='/storage/v1/object/sign/'+bucket+'/'+path;
  return url.protocol==='https:'&&url.origin===origin&&!url.username&&!url.password&&decodeURIComponent(url.pathname)===wanted&&url.searchParams.has('token')?url.href:'';
 }catch{return ''}
}
export async function attachPortraits(client,members,{origin,bucket,cancelled=()=>false}){
 const paths=[...new Set(members.map(p=>p.photoPath).filter(memberPortraitPath))],urls=new Map();
 let unavailable=0;
 for(let i=0;i<paths.length;i+=BATCH_SIZE){
  if(cancelled())return null;
  const batch=paths.slice(i,i+BATCH_SIZE),allowed=new Set(batch);
  try{
   const {data,error}=await client.storage.from(bucket).createSignedUrls(batch,SIGNED_TTL);
   if(error)continue;
   for(const entry of data||[]){
    if(!allowed.has(entry?.path))continue;
    const signed=safeSignedUrl(entry?.signedUrl,origin,bucket,entry.path);
    if(signed)urls.set(entry.path,signed);
   }
  }catch{/* Portrait failure never exposes a raw object URL. */}
 }
 if(cancelled())return null;
 unavailable=paths.length-urls.size;
 return {members:members.map(p=>({...p,photoUrl:urls.get(p.photoPath)||''})),unavailable};
}
