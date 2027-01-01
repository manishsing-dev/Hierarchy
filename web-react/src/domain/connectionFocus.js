function connectionScope(group){
 try{
  const [kind,parents]=JSON.parse(group.key);
  if(!['parent','partner'].includes(kind)||kind!==group.kind||!Array.isArray(parents)||parents.length<1||parents.length>2||new Set(parents).size!==parents.length||parents.some(id=>typeof id!=='string'||!id)||(kind==='partner'&&parents.length!==2))return null;
  return {connection:{kind,parents:[...parents].sort()},roots:[...parents].sort(),include:[],stopAt:[]};
 }catch{return null}
}
function exactChild(person,parents){
 const ids=[...new Set(person.parents||[])];
 return !parents.includes(person.id)&&ids.length===parents.length&&parents.every(id=>ids.includes(id));
}
function connectionValid(members,connection){
 const parents=connection?.parents;
 if(!Array.isArray(parents)||parents.length<1||parents.length>2||new Set(parents).size!==parents.length)return false;
 const roots=parents.map(id=>members.find(p=>p.id===id));
 if(roots.some(p=>!p))return false;
 if(connection.kind==='partner')return roots.length===2&&roots[0].spouse===roots[1].id&&roots[1].spouse===roots[0].id;
 return connection.kind==='parent'&&members.some(p=>exactChild(p,parents));
}
function connectionProjection(members,connection){
 const byId=new Map(members.map(p=>[p.id,p])),children=new Map(members.map(p=>[p.id,[]]));
 const parents=Array.isArray(connection?.parents)?[...new Set(connection.parents)].sort():[];
 const valid=connectionValid(members,connection);
 const visible=new Set(valid?parents:[]),descendants=new Set();
 if(valid){
  for(const p of members){
   const ids=[...new Set(p.parents||[])].sort();
   for(const id of ids)if(id!==p.id&&children.has(id))children.get(id).push(p.id);
   if(exactChild(p,parents))descendants.add(p.id);
  }
  for(const id of descendants){if(visible.has(id))continue;visible.add(id);for(const child of children.get(id)||[])if(!visible.has(child))descendants.add(child)}
  for(const id of descendants){const mate=byId.get(id)?.spouse;if(mate&&byId.get(mate)?.spouse===id)visible.add(mate)}
 }
 return {valid,connection:true,recovered:false,visible,portals:new Map(),members:members.filter(p=>visible.has(p.id))};
}

export {connectionScope,connectionProjection,connectionValid};
