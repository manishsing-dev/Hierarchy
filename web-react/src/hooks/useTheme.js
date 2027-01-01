import {useEffect,useState} from 'react';
const key='hierarchy-react-preview-theme';
const cardKey='hierarchy-react-card-style';
export const cardStyles={gallery:'Gallery',ticket:'Heritage ticket',certificate:'Certificate',minimal:'Minimal',album:'Album View'};
function initialCard(){try{const v=localStorage.getItem(cardKey);if(Object.hasOwn(cardStyles,v))return v}catch{}return 'gallery'}
function initial(){
 try{const v=localStorage.getItem(key);if(v==='light'||v==='dark'||v==='system')return v}catch{}
 return 'light';
}
export function useTheme(){
 const [preference,setPreference]=useState(initial);
 const [cardStyle,updateCardStyle]=useState(initialCard);
 function setCardStyle(value){if(Object.hasOwn(cardStyles,value))updateCardStyle(value)}
 const [systemDark,setSystemDark]=useState(()=>globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches??false);
 useEffect(()=>{
  const query=globalThis.matchMedia?.('(prefers-color-scheme: dark)');
  if(!query)return;
  const update=()=>setSystemDark(query.matches);
  query.addEventListener('change',update);return()=>query.removeEventListener('change',update);
 },[]);
 const theme=preference==='system'?(systemDark?'dark':'light'):preference;
 useEffect(()=>{
  document.documentElement.dataset.theme=theme;document.documentElement.dataset.cardStyle=cardStyle;
  try{localStorage.setItem(key,preference);localStorage.setItem(cardKey,cardStyle)}catch{}
 },[theme,preference,cardStyle]);
 return {preference,theme,setPreference,cardStyle,setCardStyle};
}
