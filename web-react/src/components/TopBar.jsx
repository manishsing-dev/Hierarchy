import {Button} from './ui/Button.jsx';
import {cardStyles} from '../hooks/useTheme.js';
import {Badge} from './ui/Badge.jsx';
export function TopBar({preference,onTheme,onSidebar,onBloodGuide,preview=true,role,onSignOut,cardStyle,onCardStyle}){
 return <header className="topbar">
  <div className="brand"><span aria-hidden="true">✳</span><div><strong>Hierarchy</strong><small>React + Vite foundation</small></div></div>
  <Badge tone="accent">{preview?'Fictional preview · read only':'Private QA · '+role+' · read only'}</Badge>
  <div className="top-actions">{!preview&&<Button onClick={onSignOut}>Sign out</Button>}<Button onClick={onBloodGuide}>Blood groups</Button><Button onClick={onSidebar}>☰ Families</Button><label htmlFor="theme" className="screen-reader">Theme</label><select id="theme" value={preference} onChange={e=>onTheme(e.target.value)}><option value="light">☀ Light</option><option value="dark">◐ Dark</option><option value="system">System</option></select><label htmlFor="card-style" className="screen-reader">Member card style</label><select id="card-style" value={cardStyle} onChange={e=>onCardStyle(e.target.value)}>{Object.entries(cardStyles).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></div>
 </header>;
}
