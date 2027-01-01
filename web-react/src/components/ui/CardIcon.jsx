export function CardIcon({name,className=''}) {
 return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={'card-icon '+className} focusable="false" aria-hidden="true">
  {name==='person'?<><circle cx="12" cy="8" r="3.5"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></>:name==='profile'?<path d="M7 17L17 7M7 7h10v10"/>:name==='focus'?<><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M22 12h-3M12 22v-3M2 12h3"/></>:<path d="M10 13a4 4 0 0 0 6 .2l3-3a4 4 0 0 0-5.7-5.7l-1.7 1.7M14 11a4 4 0 0 0-6-.2l-3 3a4 4 0 0 0 5.7 5.7l1.7-1.7"/>}
 </svg>;
}
