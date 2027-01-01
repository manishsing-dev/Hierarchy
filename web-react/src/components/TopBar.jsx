import {Button} from './ui/Button.jsx';
import {Badge} from './ui/Badge.jsx';
export function TopBar({preference,onTheme,onSidebar,onBloodGuide,preview=true,role,onSignOut}){
 return <header className="topbar">
  <div className="brand"><span aria-hidden="true">✳</span><div><strong>Hierarchy</strong><small>React + Vite foundation</small></div></div>
  <Badge tone="accent">{preview?'Fictional preview · read only':'Private QA · '+role+' · read only'}</Badge>
  <div className="top-actions">{!preview&&<Button onClick={onSignOut}>Sign out</Button>}<Button onClick={onBloodGuide}>Blood groups</Button><Button onClick={onSidebar}>☰ Families</Button><label htmlFor="theme" className="screen-reader">Theme</label><select id="theme" value={preference} onChange={e=>onTheme(e.target.value)}><option value="light">☀ Light</option><option value="dark">◐ Dark</option><option value="system">System</option></select></div>
 </header>;
}
