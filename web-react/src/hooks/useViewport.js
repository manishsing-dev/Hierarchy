import {useCallback,useEffect,useRef,useState} from 'react';
const clamp=(s,min=.22)=>Math.max(min,Math.min(2.1,s));
export function useViewport(layout){
 const ref=useRef(null),pointers=useRef(new Map()),moved=useRef(false),pinch=useRef(null);
 const [transform,setTransform]=useState({x:0,y:0,scale:1});
 const fitScale=el=>Math.max(.0001,Math.min(1.16,Math.max(1,el.clientWidth-18)/layout.width,Math.max(1,el.clientHeight-28)/layout.height));
 const minimum=()=>layout.overview&&ref.current?Math.min(.22,fitScale(ref.current)):.22;
 const fit=useCallback(()=>{
  const el=ref.current;if(!el||!el.clientWidth||!el.clientHeight)return;
  const scale=layout.overview?fitScale(el):clamp(Math.min(1.16,(el.clientWidth-18)/layout.width,(el.clientHeight-28)/layout.height));
  setTransform({x:(el.clientWidth-layout.width*scale)/2,y:Math.max(0,(el.clientHeight-layout.height*scale)/2),scale});
 },[layout.width,layout.height,layout.overview]);
 useEffect(()=>{fit();const el=ref.current;if(!el)return;
  const observer=globalThis.ResizeObserver?new ResizeObserver(fit):null;observer?.observe(el);
  return()=>observer?.disconnect();
 },[fit]);
 function zoom(factor,x=(ref.current?.clientWidth||0)/2,y=(ref.current?.clientHeight||0)/2){
  setTransform(t=>{const scale=clamp(t.scale*factor,minimum());return {scale,x:x-(x-t.x)*scale/t.scale,y:y-(y-t.y)*scale/t.scale}});
 }
 useEffect(()=>{
  const el=ref.current;if(!el)return;
  function wheel(e){e.preventDefault();const r=el.getBoundingClientRect();zoom(Math.exp(-e.deltaY*.0018),e.clientX-r.left,e.clientY-r.top)}
  el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel);
 },[layout.width,layout.height,layout.overview]);
 function onPointerDown(e){
  if(e.pointerType==='mouse'&&e.button!==0)return;
  if(e.target.closest('button'))return;
  pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointers.current.size===1){moved.current=false;pinch.current=null}
  ref.current?.setPointerCapture?.(e.pointerId);
 }
 function onPointerMove(e){
  const prev=pointers.current.get(e.pointerId);if(!prev)return;
  const point={x:e.clientX,y:e.clientY};pointers.current.set(e.pointerId,point);
  if(pointers.current.size===2){
   const [a,b]=[...pointers.current.values()],distance=Math.hypot(a.x-b.x,a.y-b.y),box=ref.current.getBoundingClientRect();
   const mid={x:(a.x+b.x)/2-box.left,y:(a.y+b.y)/2-box.top};
   if(pinch.current&&pinch.current.distance>2){
    const before=pinch.current;
    setTransform(t=>{const scale=clamp(t.scale*distance/before.distance,minimum());return{scale,x:mid.x-(before.mid.x-t.x)*scale/t.scale,y:mid.y-(before.mid.y-t.y)*scale/t.scale}});
   }
   pinch.current={distance,mid};moved.current=true;
  }else if(pointers.current.size===1){
   const dx=point.x-prev.x,dy=point.y-prev.y;if(Math.abs(dx)+Math.abs(dy)>2)moved.current=true;
   setTransform(t=>({...t,x:t.x+dx,y:t.y+dy}));
  }
 }
 function endPointer(e){pointers.current.delete(e.pointerId);if(pointers.current.size<2)pinch.current=null}
 function focus(id){
  const b=layout.positions.get(id),el=ref.current;if(!b||!el)return;
  if(!el.clientWidth||!el.clientHeight)return;
  const comfortable=clamp(Math.min(.95,(el.clientWidth-30)/b.w,(el.clientHeight-54)/b.h));
  setTransform(t=>{const scale=Math.max(t.scale,comfortable);return{scale,x:el.clientWidth/2-b.cx*scale,y:el.clientHeight/2-b.cy*scale}});
 }
 function jumpGeneration(g){
  const row=[...layout.positions.values()].filter(p=>p.g===g),el=ref.current;if(!row.length||!el?.clientWidth||!el.clientHeight)return;
  const left=Math.min(...row.map(p=>p.x)),right=Math.max(...row.map(p=>p.x+p.w)),top=Math.min(...row.map(p=>p.y)),bottom=Math.max(...row.map(p=>p.y+p.h));
  const scale=Math.max(minimum(),Math.min(1.16,Math.max(1,el.clientWidth-30)/(right-left),Math.max(1,el.clientHeight-30)/(bottom-top)));
  setTransform({x:el.clientWidth/2-(left+right)/2*scale,y:el.clientHeight/2-(top+bottom)/2*scale,scale});
 }
 return {ref,transform,fit,zoom,focus,jumpGeneration,events:{onPointerDown,onPointerMove,onPointerUp:endPointer,onPointerCancel:endPointer}};
}
