import {createClient} from '@supabase/supabase-js';
export function makeQaClient(config,factory=createClient){
 if(!config)throw Error('QA project not configured.');
 // Do not use a legacy production session key or share this preview's authentication state.
 return factory(config.origin,config.key,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:false,storageKey:'hierarchy-react-qa-'+new URL(config.origin).hostname}});
}
