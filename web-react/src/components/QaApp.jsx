import {useState} from 'react';
import {makeQaClient} from '../services/supabase/client.js';
import {createReadRepository} from '../services/supabase/readRepository.js';
import {ReadOnlyGate} from './ReadOnlyGate.jsx';
export default function QaApp({config,Workspace}){
 const [repository]=useState(()=>{try{return createReadRepository(makeQaClient(config),config)}catch{return null}});
 if(!repository)return <main className="auth-screen"><p role="alert">Could not initialize the isolated QA client.</p></main>;
 return <ReadOnlyGate repository={repository} Workspace={Workspace}/>;
}
