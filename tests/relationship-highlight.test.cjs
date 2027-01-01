const test=require('node:test'),assert=require('node:assert/strict'),H=require('../dist/relationship-highlight.js');
test('group includes only exact recorded endpoints and is stable regardless of parent order',()=>{
 const a=H.group('parent',['b','a'],['c','d','c']),b=H.group('parent',['a','b'],['d','c']);
 assert.deepEqual(a,b);assert.deepEqual(a.ids,['a','b','c','d']);
 assert.notEqual(a.key,H.group('partner',['a','b']).key);
});
test('hit testing picks the nearest sampled ribbon or partner, never an unrelated off-path group',()=>{
 const group=H.group('parent',['a','b'],['c']),pair=H.group('partner',['a','b']);
 const line={group,minX:0,maxX:100,minY:20,maxY:20,samples:[{x:0,y:20},{x:100,y:20}]};
 const partner={group:pair,x1:0,x2:100,y:60};
 assert.deepEqual(H.hit([line],[partner],20,24,5),group);
 assert.deepEqual(H.hit([line],[partner],20,59,5),pair);
 assert.equal(H.hit([line],[partner],20,40,5),null);
 assert.equal(H.hit([line],[partner],NaN,40,5),null);
});
