import {lazy,Suspense,useEffect,useState} from 'react';
import {ReadOnlyGate} from './components/ReadOnlyGate.jsx';
import {qaConfig} from './services/supabase/config.js';
const QaApp=lazy(()=>import('./components/QaApp.jsx'));
import {sampleRepository} from './services/sampleFamily.js';
import {scopeName,lineageRole} from './domain/familyGraph.js';
import {useTheme} from './hooks/useTheme.js';
import {useFamilyNavigation} from './hooks/useFamilyNavigation.js';
import {TopBar} from './components/TopBar.jsx';
import {FamilySidebar} from './components/FamilySidebar.jsx';
import {FamilyDrawer} from './components/FamilyDrawer.jsx';
import {TreeCanvas} from './components/TreeCanvas.jsx';
import {ProfilePanel} from './components/ProfilePanel.jsx';
import {BloodGroupGuide} from './components/BloodGroupGuide.jsx';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/tree.css';
import './styles/card.css';
import '../../dist/card-theme-tokens.css';
export function FamilyWorkspace({members,preview=true,role,onSignOut}){
 const theme=useTheme(),navigation=useFamilyNavigation(members);
 const [mobile,setMobile]=useState(()=>globalThis.matchMedia?.('(max-width: 850px)').matches??false);
 const [sidebar,setSidebar]=useState(false);
 const [profile,setProfile]=useState(null),[bloodGuide,setBloodGuide]=useState(false);
 useEffect(()=>{const q=globalThis.matchMedia?.('(max-width: 850px)');if(!q)return;const fn=()=>{setMobile(q.matches);if(q.matches)setSidebar(false)};q.addEventListener('change',fn);return()=>q.removeEventListener('change',fn)},[]);
 function onProfile(id){setProfile(id)}
 function onLocate(id){setProfile(null);navigation.closeDrawer();navigation.select(id)}
 const drawerActive=!!navigation.drawer;
 return <>
  <div className="studio-shell" inert={drawerActive||!!profile||bloodGuide||sidebar?true:undefined}>
   <TopBar preview={preview} role={role} onSignOut={onSignOut} preference={theme.preference} onTheme={theme.setPreference} cardStyle={theme.cardStyle} onCardStyle={theme.setCardStyle} onSidebar={()=>setSidebar(v=>!v)} onBloodGuide={()=>setBloodGuide(true)}/>
   <main className="workspace">
    <TreeCanvas cardStyle={theme.cardStyle} title={scopeName(members,navigation.main.scope)} total={members.length} projection={navigation.primary} selected={navigation.main.selected} onSelect={id=>navigation.select(id)} onPortal={p=>{navigation.openPortal(p,{mobile});if(mobile)setSidebar(false)}} onProfile={onProfile} onLinkParents={onProfile} roleForMember={id=>lineageRole(members,id,navigation.main.scope)} onOpenBranch={navigation.focusConnection} onOverview={()=>navigation.main.scope?.overview||navigation.main.scope?.connection?(navigation.canBack?navigation.back():navigation.home()):navigation.superCanvas()}/>
   </main>
  </div>
  {sidebar&&<FamilySidebar preview={preview} members={members} navigation={navigation} mobile={mobile} onClose={()=>setSidebar(false)}/>}
  <div inert={profile||bloodGuide?true:undefined}><FamilyDrawer cardStyle={theme.cardStyle} members={members} navigation={navigation} mobile={mobile} onProfile={onProfile}/></div>
  {bloodGuide&&<BloodGroupGuide onClose={()=>setBloodGuide(false)}/>}
  <ProfilePanel preview={preview} person={members.find(p=>p.id===profile)} members={members} onClose={()=>setProfile(null)} onLocate={onLocate} linked={navigation.links.some(link=>link.bridge===profile&&link.kind==='parents')} partnerLinked={navigation.links.some(link=>link.bridge===profile&&link.kind==='partner')} onUseMain={id=>{setProfile(null);navigation.useHouseholdMain(id)}} onUseLineage={(id,focusId)=>{setProfile(null);navigation.useLineageMain(id,focusId)}} onSaveLink={(id,asMain)=>{setProfile(null);navigation.saveLink(id,{mobile,asMain})}} onForgetLink={navigation.forgetLink}/>
 </>;
}

export default function App({repository}={}){
 const [source]=useState(()=>{
  if(repository)return {repository};
  try{
   const config=qaConfig(import.meta.env);
   if(config)return {config};
   return {members:sampleRepository.read()};
  }catch{return {error:true}}
 });
 if(source.error)return <main className="auth-screen"><p role="alert">Invalid test workspace configuration. No family data loaded.</p></main>;
 if(source.repository)return <ReadOnlyGate repository={source.repository} Workspace={FamilyWorkspace}/>;
 if(source.config)return <Suspense fallback={<main className="auth-screen">Loading private QA…</main>}><QaApp config={source.config} Workspace={FamilyWorkspace}/></Suspense>;
 return <FamilyWorkspace members={source.members}/>;
}
