import {useState} from 'react';
import {useReadWorkspace} from '../hooks/useReadWorkspace.js';
import {Button} from './ui/Button.jsx';
import {Panel} from './ui/Panel.jsx';
export function ReadOnlyGate({repository,Workspace}){
 const {state,refresh,signIn,signOut}=useReadWorkspace(repository);
 const [busy,setBusy]=useState(false);
 async function submit(event){
  event.preventDefault();
  if(busy)return;
  const form=event.currentTarget;
  const values=new form.ownerDocument.defaultView.FormData(form);
  const email=String(values.get('email')||'').trim();
  const password=String(values.get('password')||'');
  form.reset();
  if(!email||!password)return;
  setBusy(true);
  try{await signIn(email,password)}finally{setBusy(false)}
 }
 if(state.status==='ready')return <Workspace key={state.user.id} members={state.members} preview={false} role={state.role} onSignOut={signOut}/>;
 return <main className="auth-screen">
  <Panel className="auth-card">
   <h1>Hierarchy</h1><p className="muted">Private read-only QA workspace. Use only an authorized test account.</p>
   {state.message&&<p role="status">{state.message}</p>}
   {state.status==='loading'?<p role="status">Verifying access…</p>:state.status==='signed-out'?
    <form className="auth-form" onSubmit={submit}>
     <label>Email<input name="email" type="email" autoComplete="username" required/></label>
     <label>Password<input name="password" type="password" autoComplete="current-password" required/></label>
     <Button type="submit" variant="accent" disabled={busy}>Sign in</Button>
    </form>:state.status==='signout-error'?null:<Button onClick={refresh}>Retry access check</Button>}
   {state.status!=='loading'&&<Button onClick={signOut}>Sign out / clear session</Button>}
  </Panel>
 </main>;
}
