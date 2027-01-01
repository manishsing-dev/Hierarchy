import {useEffect,useState} from 'react';
const key='hierarchy-react-preview-theme';
function initial(){
 try{const v=localStorage.getItem(key);if(v==='light'||v==='dark'||v==='system')return v}catch{}
 return 'light';
}
export function useTheme(){
 const [preference,setPreference]=useState(initial);
 const [systemDark,setSystemDark]=useState(()=>globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches??false);
 useEffect(()=>{
  const query=globalThis.matchMedia?.('(prefers-color-scheme: dark)');
  if(!query)return;
  const update=()=>setSystemDark(query.matches);
  query.addEventListener('change',update);return()=>query.removeEventListener('change',update);
 },[]);
 const theme=preference==='system'?(systemDark?'dark':'light'):preference;
 useEffect(()=>{
  document.documentElement.dataset.theme=theme;
  try{localStorage.setItem(key,preference)}catch{}
 },[theme,preference]);
 return {preference,theme,setPreference};
}
