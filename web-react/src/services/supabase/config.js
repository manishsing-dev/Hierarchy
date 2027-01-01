// Explicit preview configuration only. Default fixture mode never calls this factory.
export function qaConfig(env={}){
 if(env.VITE_HIERARCHY_MODE!=='read-only-qa')return null;
 let url;
 try{url=new URL(env.VITE_HIERARCHY_URL)}catch{throw Error('Provide an HTTPS test project URL.')}
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw Error('Use an HTTPS project origin only.');
 const key=String(env.VITE_HIERARCHY_PUBLISHABLE_KEY||'');
 if(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error('A publishable client key is required; server keys are not accepted.');
 const bucket=String(env.VITE_HIERARCHY_BUCKET||'portraits');
 if(!/^[A-Za-z0-9_-]{1,64}$/.test(bucket))throw Error('Invalid portrait bucket.');
 return {origin:url.origin,key,bucket};
}
