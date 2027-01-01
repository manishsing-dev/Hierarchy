/* Calendar precision without inventing dates for year-only records. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.HierarchyLifeDates=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 function parse(value){
  const text=String(value??'').trim();
  if(!text)return {valid:true,precision:'unknown',text};
  const match=/^(\d{4})(?:-(\d{2})-(\d{2}))?$/.exec(text);
  if(!match)return {valid:false,text};
  const year=Number(match[1]);
  if(year<1000||year>2100)return {valid:false,text};
  if(!match[2])return {valid:true,precision:'year',text,earliest:year*10000+101,latest:year*10000+1231};
  const month=Number(match[2]),day=Number(match[3]),date=new Date(Date.UTC(year,month-1,day));
  if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)return {valid:false,text};
  const key=year*10000+month*100+day;
  return {valid:true,precision:'day',text,earliest:key,latest:key};
 }
 function validOrUnchanged(value,original=''){
  return parse(value).valid||String(value??'')===String(original??'');
 }
 function impossibleOrder(birth,death){
  const b=parse(birth),d=parse(death);
  return b.valid&&d.valid&&b.earliest!==undefined&&d.latest!==undefined&&d.latest<b.earliest;
 }
 function sortKey(value){const p=parse(value);return p.valid&&p.earliest!==undefined?p.earliest:Number.POSITIVE_INFINITY}
 return {parse,validOrUnchanged,impossibleOrder,sortKey};
});
