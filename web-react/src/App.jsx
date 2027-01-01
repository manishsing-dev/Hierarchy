import {useEffect,useState} from 'react';
import {sampleRepository} from './services/sampleFamily.js';
import {scopeName} from './domain/familyGraph.js';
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
export default function App(){
 const [members]=useState(()=>sampleRepository.read());
 const theme=useTheme(),navigation=useFamilyNavigation(members);
 const [mobile,setMobile]=useState(()=>globalThis.matchMedia?.('(max-width: 850px)').matches??false);
 const [sidebar,setSidebar]=useState(!mobile);
 const [profile,setProfile]=useState(null),[bloodGuide,setBloodGuide]=useState(false);
 useEffect(()=>{const q=globalThis.matchMedia?.('(max-width: 850px)');if(!q)return;const fn=()=>{setMobile(q.matches);if(q.matches)setSidebar(false)};q.addEventListener('change',fn);return()=>q.removeEventListener('change',fn)},[]);
 function onProfile(id){setProfile(id)}
 function onLocate(id){setProfile(null);navigation.closeDrawer();navigation.select(id)}
 const drawerActive=!!navigation.drawer;
 return <>
  <div className="studio-shell" inert={drawerActive||!!profile||bloodGuide?true:undefined}>
   <TopBar preference={theme.preference} onTheme={theme.setPreference} onSidebar={()=>setSidebar(v=>!v)} onBloodGuide={()=>setBloodGuide(true)}/>
   <main className={'workspace'+(sidebar?' has-sidebar':'')}>
    {sidebar&&<FamilySidebar members={members} navigation={navigation} mobile={mobile} onClose={()=>setSidebar(false)}/>}
    <TreeCanvas title={scopeName(members,navigation.main.scope)} total={members.length} projection={navigation.primary} selected={navigation.main.selected} onSelect={id=>navigation.select(id)} onPortal={p=>{navigation.openPortal(p,{mobile});if(mobile)setSidebar(false)}} onProfile={onProfile}/>
   </main>
  </div>
  <div inert={profile||bloodGuide?true:undefined}><FamilyDrawer members={members} navigation={navigation} mobile={mobile} onProfile={onProfile}/></div>
  {bloodGuide&&<BloodGroupGuide onClose={()=>setBloodGuide(false)}/>}
  <ProfilePanel person={members.find(p=>p.id===profile)} members={members} onClose={()=>setProfile(null)} onLocate={onLocate}/>
 </>;
}
