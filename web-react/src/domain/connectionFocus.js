function connectionScope(group){
 try{
  const [kind,parents]=JSON.parse(group.key);
  if(!['parent','partner'].includes(kind)||kind!==group.kind||!Array.isArray(parents)||parents.length<1||parents.length>2||new Set(parents).size!==parents.length||parents.some(id=>typeof id!=='string'||!id)||(kind==='partner'&&parents.length!==2))return null;
  return {connection:{kind,parents:[...parents].sort()},roots:[...parents].sort(),include:[],stopAt:[]};
 }catch{return null}
}
function connectionProjection(members,connection){
 const byId=new Map(members.map(p=>[p.id,p])),children=new Map(members.map(p=>[p.id,[]]));
 const parents=Array.isArray(connection?.parents)?[...new Set(connection.parents)].sort():[];
 const rootsValid=parents.length>0&&parents.length<=2&&parents.every(id=>byId.has(id));
 const partner=connection?.kind==='partner',valid=rootsValid&&(connection?.kind==='parent'||partner&&parents.length===2&&byId.get(parents[0]).spouse===parents[1]&&byId.get(parents[1]).spouse===parents[0]);
 const visible=new Set(valid?parents:[]),descendants=new Set();
 if(valid){
  for(const p of members){
   const ids=[...new Set(p.parents||[])].sort();
   for(const id of ids)if(id!==p.id&&children.has(id))children.get(id).push(p.id);
   if(!parents.includes(p.id)&&ids.length===parents.length&&ids.every((id,i)=>id===parents[i]))descendants.add(p.id);
  }
  for(const id of descendants){if(visible.has(id))continue;visible.add(id);for(const child of children.get(id)||[])if(!visible.has(child))descendants.add(child)}
  for(const id of descendants){const mate=byId.get(id)?.spouse;if(mate&&byId.get(mate)?.spouse===id)visible.add(mate)}
 }
 return {valid:true,connection:true,recovered:false,visible,portals:new Map(),members:members.filter(p=>visible.has(p.id))};
}

export {connectionScope,connectionProjection};
