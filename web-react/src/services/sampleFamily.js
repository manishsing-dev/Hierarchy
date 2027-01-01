// Fictional only. This is not a Supabase integration or a write-capable repository.
const records=[
 {id:'pg-a',name:'Evelyn Morgan',gen:0,role:'Grandmother',terms:'f',spouse:'pg-b',parents:[]},
 {id:'pg-b',name:'Daniel Morgan',gen:0,role:'Grandfather',terms:'m',spouse:'pg-a',parents:[]},
 {id:'mg-a',name:'Maya Taylor',gen:0,role:'Grandmother',terms:'f',spouse:'mg-b',parents:[]},
 {id:'mg-b',name:'Sam Taylor',gen:0,role:'Grandfather',terms:'m',spouse:'mg-a',parents:[]},
 {id:'father',name:'Alex Morgan',gen:1,role:'Father',terms:'m',spouse:'mother',parents:['pg-a','pg-b']},
 {id:'mother',name:'Jordan Taylor',gen:1,role:'Mother',terms:'f',spouse:'father',parents:['mg-a','mg-b']},
 {id:'aunt',name:'Riley Taylor',gen:1,role:'Aunt',parents:['mg-a','mg-b']},
 {id:'self',name:'Casey Morgan',gen:2,role:'You',parents:['father','mother'],birth:'2002'},
 {id:'sister',name:'Jamie Morgan',gen:2,role:'Sister',spouse:'husband',parents:['father','mother']},
 {id:'ip',name:'Drew Patel',gen:1,role:'Member',parents:[]},
 {id:'husband',name:'Lee Patel',gen:2,role:'Partner',spouse:'sister',parents:['ip']},
 {id:'child',name:'Quinn Patel',gen:3,role:'Child',parents:['sister','husband']},
 {id:'cousin',name:'Avery Taylor',gen:2,role:'Cousin',parents:['aunt']}
];
export const sampleRepository={
 read(){return structuredClone(records)},
 get mode(){return 'Fictional, read only'}
};
