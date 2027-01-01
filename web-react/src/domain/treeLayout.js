// Pure geometry: source-equivalent to the legacy bottom-up layout.
export const TREE_METRICS=Object.freeze({cardWidth:276,cardHeight:416,coupleGap:76,siblingGap:52,familyGap:136,rowGap:336,labelLeft:144});
export const SUPER_TREE_METRICS=Object.freeze({...TREE_METRICS,coupleGap:100,siblingGap:104,familyGap:272,rowGap:672,labelLeft:172});
export function layoutTree(visibleMembers,overview=false){
 const gs=[...new Set(visibleMembers.map(m=>m.gen))].sort((a,b)=>a-b);
 if(!visibleMembers.length)return {positions:new Map(),generations:[],width:880,height:600,overview};
  const {cardWidth:W,cardHeight:H,coupleGap:COUPLE_GAP,siblingGap:SIBLING_GAP,familyGap:FAMILY_GAP,rowGap:ROW_GAP,labelLeft:LABEL_LEFT}=overview?SUPER_TREE_METRICS:TREE_METRICS;
  const byId=new Map(visibleMembers.map(m=>[m.id,m]));
  const idxMap=new Map(visibleMembers.map((m,i)=>[m.id,i]));
  const parentKey=p=>{const ps=(p.parents||[]).filter(id=>byId.has(id)).sort();return ps.length?ps.join('|'):''};

  // Group every generation into indivisible couple units (mutual spouses) or single units.
  const unitsByGen=new Map(),unitByMember=new Map();
  for(const g of gs){
    const row=visibleMembers.filter(m=>m.gen===g),used=new Set(),units=[];
    for(const p of row){
      if(used.has(p.id))continue;
      const sp=p.spouse&&byId.get(p.spouse);
      if(sp&&sp.gen===g&&sp.spouse===p.id&&!used.has(sp.id)){
        const pair=[p,sp];used.add(p.id);used.add(sp.id);
        const u={id:'u:'+p.id+'|'+sp.id,g,members:pair,w:W*2+COUPLE_GAP,childKeys:[],parentKey:parentKey(p)||parentKey(sp),order:Math.min(idxMap.get(p.id),idxMap.get(sp.id))};
        units.push(u);unitByMember.set(p.id,u);unitByMember.set(sp.id,u);
      }else{
        used.add(p.id);
        const u={id:'u:'+p.id,g,members:[p],w:W,childKeys:[],parentKey:parentKey(p),order:idxMap.get(p.id)};
        units.push(u);unitByMember.set(p.id,u);
      }
    }
    unitsByGen.set(g,units);
  }

  // Link parent units to their direct child units for clean bottom-up centering.
  const childUnitsOf=new Map(),parentUnitOf=new Map();
  for(const g of gs){
    for(const u of unitsByGen.get(g)){
      childUnitsOf.set(u.id,[]);
      const childMemberIds=new Set();
      for(const m of u.members){
        for(const k of visibleMembers){
          if((k.parents||[]).includes(m.id)&&k.gen>g)childMemberIds.add(k.id);
        }
      }
      const seenChildUnits=new Set();
      for(const cid of childMemberIds){
        const cu=unitByMember.get(cid);
        if(cu&&!seenChildUnits.has(cu.id)){
          seenChildUnits.add(cu.id);
          childUnitsOf.get(u.id).push(cu);
          if(!parentUnitOf.has(cu.id))parentUnitOf.set(cu.id,u);
        }
      }
    }
  }

  // Bottom-up subtree widths and deterministic placement, ported from the legacy renderer.
  const unitX=new Map(),placed=new Set(),memoSpan=new Map(),memoKids=new Map();
  const childrenInOrder=u=>{
    if(memoKids.has(u.id))return memoKids.get(u.id);
    const list=childUnitsOf.get(u.id).filter(cu=>parentUnitOf.get(cu.id)?.id===u.id)
      .sort((a,b)=>a.parentKey.localeCompare(b.parentKey)||a.order-b.order);
    memoKids.set(u.id,list);return list;
  };
  const subtreeWidth=u=>{
    if(memoSpan.has(u.id))return memoSpan.get(u.id);
    const kids=childrenInOrder(u);
    if(!kids.length){memoSpan.set(u.id,u.w);return u.w}
    let total=0;
    kids.forEach((k,i)=>{
      if(i>0)total+=(k.parentKey&&k.parentKey===kids[i-1].parentKey?SIBLING_GAP:FAMILY_GAP);
      total+=subtreeWidth(k);
    });
    const span=Math.max(u.w,total);memoSpan.set(u.id,span);return span;
  };
  function placeSubtree(u,left){
    const span=subtreeWidth(u),kids=childrenInOrder(u);
    placed.add(u.id);
    if(!kids.length){unitX.set(u.id,left+(span-u.w)/2);return}
    let kidsTotal=0;
    kids.forEach((k,i)=>{
      if(i>0)kidsTotal+=(k.parentKey&&k.parentKey===kids[i-1].parentKey?SIBLING_GAP:FAMILY_GAP);
      kidsTotal+=subtreeWidth(k);
    });
    let cursor=left+(span-kidsTotal)/2;
    const childAnchors=[];
    kids.forEach((k,i)=>{
      if(i>0)cursor+=(k.parentKey&&k.parentKey===kids[i-1].parentKey?SIBLING_GAP:FAMILY_GAP);
      const kw=subtreeWidth(k);
      placeSubtree(k,cursor);
      // Anchor directly over the bloodline child card(s) inside each couple unit.
      const kMember=k.members.find(m=>(m.parents||[]).some(pid=>u.members.some(pm=>pm.id===pid)))||k.members[0];
      const kIdx=k.members.indexOf(kMember);
      childAnchors.push(unitX.get(k.id)+kIdx*(W+COUPLE_GAP)+W/2);
      cursor+=kw;
    });
    const center=(Math.min(...childAnchors)+Math.max(...childAnchors))/2;
    const minLeft=left,maxLeft=left+span-u.w;
    unitX.set(u.id,Math.max(minLeft,Math.min(maxLeft,center-u.w/2)));
  }

  // Place root units (top-most generation first, then any disconnected components cleanly to the right).
  let rootCursor=0;
  for(const g of gs){
    const roots=unitsByGen.get(g).filter(u=>!parentUnitOf.has(u.id)&&!placed.has(u.id));
    for(const u of roots){
      if(rootCursor>0)rootCursor+=FAMILY_GAP+12;
      placeSubtree(u,rootCursor);
      rootCursor+=subtreeWidth(u);
    }
  }
  // Safety pass for any remaining cyclic or unplaced units.
  for(const g of gs){
    for(const u of unitsByGen.get(g)){
      if(!placed.has(u.id)){
        if(rootCursor>0)rootCursor+=FAMILY_GAP;
        placeSubtree(u,rootCursor);
        rootCursor+=subtreeWidth(u);
      }
    }
  }

  // Normalize horizontal origin to leave generous space for generation badges on the left.
  let minX=Infinity,maxRight=-Infinity;
  for(const g of gs){
    for(const u of unitsByGen.get(g)){
      const ux=unitX.get(u.id)??0;
      minX=Math.min(minX,ux);maxRight=Math.max(maxRight,ux+u.w);
    }
  }
  const shiftX=LABEL_LEFT-(Number.isFinite(minX)?minX:0);
 const positions=new Map(),generations=[];
 let y=28;
 for(const g of gs){
  generations.push({generation:g,y:y+(H-40)/2});
  for(const u of unitsByGen.get(g)){
   const ux=(unitX.get(u.id)??0)+shiftX;
   u.members.forEach((p,idx)=>{
    const x=ux+idx*(W+COUPLE_GAP);
    positions.set(p.id,{id:p.id,x,y,w:W,h:H,g,cx:x+W/2,cy:y+H/2});
   });
  }
  y+=H+ROW_GAP;
 }
 return {positions,generations,width:Math.max(880,(Number.isFinite(maxRight)?maxRight+shiftX:880)+64),height:Math.max(680,y-ROW_GAP+48),overview};
}
