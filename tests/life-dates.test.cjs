const test=require('node:test');
const assert=require('node:assert/strict');
const {parse,validOrUnchanged,impossibleOrder,sortKey}=require('../dist/life-dates.js');
test('blank, year-only, and exact date have separate precision without inventing a date',()=>{
 assert.equal(parse('').precision,'unknown');
 assert.deepEqual(parse('1988'),{valid:true,precision:'year',text:'1988',earliest:19880101,latest:19881231});
 assert.equal(parse('2000-02-29').precision,'day');
 assert.equal(parse('2000-02-29').earliest,20000229);
});
test('date validation rejects wrong month/day, nonleap days, garbage, and out of range',()=>{
 for(const bad of ['2023-02-29','1900-02-29','2020-04-31','2020-13-01','2020-00-01','2020-05-00','10/02/2000','abc 2000','999','2101','2000-1-1'])assert.equal(parse(bad).valid,false,bad);
 for(const good of ['1904-02-29','2000-02-29','1000','2100-12-31'])assert.equal(parse(good).valid,true,good);
});
test('only definitely impossible birth/death order is rejected',()=>{
 assert(impossibleOrder('1988-12-31','1988-01-01'));
 assert(impossibleOrder('2001','2000'));
 assert(!impossibleOrder('1988-12-31','1988'));
 assert(!impossibleOrder('1988','1988-01-01'));
 assert(!impossibleOrder('1988',''));
});
test('unknown historical formatting remains editable without rewriting the record',()=>{
 assert(validOrUnchanged('c. 1870','c. 1870'));
 assert(!validOrUnchanged('c. 1871','c. 1870'));
 assert.equal(sortKey('1988'),19880101);
 assert.equal(sortKey('1988-09-12'),19880912);
 assert.equal(sortKey('unknown'),Infinity);
});
