const idPattern=/^[A-Za-z0-9_-]{1,80}$/;
export const memberPortraitPath=path=>typeof path==='string'&&/^members\/[A-Za-z0-9._-]+$/.test(path)&&!path.includes('..');
const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:undefined;
export function parseSnapshot(snapshot){
 if(!snapshot||!Array.isArray(snapshot.members)||!Array.isArray(snapshot.relationships))throw Error('Hierarchy snapshot is incomplete.');
 const ids=new Set();
 for(const row of snapshot.members){
  if(!row||!idPattern.test(String(row.id))||typeof row.id!=='string'||typeof row.name!=='string'||!row.name.trim()||!Number.isInteger(row.gen)||row.gen<0||row.gen>19||ids.has(row.id))throw Error('Invalid member snapshot.');
  ids.add(row.id);
 }
 for(const row of snapshot.members)if(row.spouse_id&&(!ids.has(row.spouse_id)||row.spouse_id===row.id))throw Error('Invalid partner snapshot.');
 for(const relation of snapshot.relationships){
  if(!relation||!ids.has(relation.parent_id)||!ids.has(relation.child_id)||relation.parent_id===relation.child_id||relation.relationship_type&&relation.relationship_type!=='parent_child')throw Error('Invalid recorded family relationship.');
 }
 const parentMap=new Map();
 for(const row of snapshot.relationships){
  if(!parentMap.has(row.child_id))parentMap.set(row.child_id,new Set());
  parentMap.get(row.child_id).add(row.parent_id);
 }
 return {
  members:snapshot.members.map(row=>({
   id:row.id,name:row.name,role:row.role||'Member',gen:row.gen,
   birth:row.birth||'',death:row.death||'',terms:['m','f','n',''].includes(row.terms)?row.terms:'',
   location:row.location||'',bio:row.bio||'',photoPath:memberPortraitPath(row.photo_path)?row.photo_path:'',
   photoUrl:'',connectionColor:color(row.connection_color),spouse:row.spouse_id||undefined,
   sortOrder:Number.isInteger(row.sort_order)?row.sort_order:0,parents:[...(parentMap.get(row.id)||[])]
  })),
  settings:snapshot.settings??null
 };
}
