// Stable card colors and family accents. Both use design tokens in CSS.
export const memberColors=['#8752ee','#de3f93','#f08032','#33b2e4','#23b88d','#e6be2c','#3b60ec','#b751d9','#55ba49','#df5368','#2e9bc7','#bc7838'];
export function colorFor(id){
 let hash=0x811c9dc5;
 for(const char of String(id))hash=Math.imul(hash^char.charCodeAt(0),16777619);
 return memberColors[(hash>>>0)%memberColors.length];
}
export function initials(name){
 return String(name||'').split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0].toUpperCase()).join('')||'?';
}
export function years(person){
 return person.birth?(person.death?person.birth+'–'+person.death:'b. '+person.birth):person.death?'d. '+person.death:'';
}

// Explicit terms only; absence is neutral. Never infer from a portrait or a name.
export function cardVariant(person){
 if(String(person.death||'').trim())return 'memorial';
 return person.terms==='m'?'male':person.terms==='f'?'female':'neutral';
}
