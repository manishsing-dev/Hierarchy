// Run from this project against the exact published Hierarchy dist/app.js.
// Only synthetic names/ids are used; no browser session or cloud request.
const fs = require('fs');
const vm = require('vm');
const src=fs.readFileSync(process.argv[2],'utf8');
const code=src.slice(src.indexOf('function layout(){'),src.indexOf('// Each branch uses a coherent palette'));
const fixtures=[
  [ {id:'a',gen:0,parents:[]},{id:'b',gen:0,parents:[]},{id:'c',gen:1,parents:['a','b']},{id:'d',gen:1,parents:[]},{id:'e',gen:2,parents:['c','d']},{id:'f',gen:2,parents:['c','d']} ],
  [{id:'a',gen:0,parents:[]},{id:'b',gen:1,parents:['a']}],
  [{id:'a',gen:0,parents:[]},{id:'b',gen:0,parents:[]},{id:'c',gen:0,parents:[]},{id:'d',gen:1,parents:['c']},{id:'e',gen:1,parents:['a']}],
  Array.from({length:20},(_,i)=>({id:'p'+i,gen:0,parents:[]})),
  []
];
const output=fixtures.map(members=>{
 const ctx={cloud:{canEdit:()=>true},members,positions:{},cords:[],partnerships:[],selected:null,stageW:920,stageH:760,$:()=>({style:{}}),
 gens:()=>[...new Set(members.map(x=>x.gen))].sort((a,b)=>a-b),generationLabel:()=>'Gen',esc:x=>String(x??''),
 cardYears:()=>'',years:()=>'',cardIcon:()=>'',cardVariant:()=> 'neutral',refreshFamilyProjection:()=>({members}),familyPortalMarkup:()=>'',closeMemberActions(){},syncAlbumPortals(){},cancelCamera(){},prepareConnections(){},updateTransform(){}};
 vm.createContext(ctx);vm.runInContext(code+'\nlayout();',ctx);
 return {members, width:ctx.stageW,height:ctx.stageH, boxes:Object.values(ctx.positions).map(({id,x,y,w,h})=>({id,x,y,w,h}))};
});
process.stdout.write(JSON.stringify(output,null,2)+'\n');
