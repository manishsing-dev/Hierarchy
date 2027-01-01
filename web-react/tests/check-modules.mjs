import fs from 'node:fs';
import path from 'node:path';
const files=[];
function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,entry.name);if(entry.isDirectory())walk(p);else if(/\.(?:js|jsx|css|mjs)$/.test(entry.name))files.push(p)}}
walk('src');
let max={path:'',lines:0};
for(const file of files){const lines=fs.readFileSync(file,'utf8').split('\n').length;if(lines>max.lines)max={path:file,lines};if(lines>300)throw Error(file+' exceeds 300 lines: '+lines)}
console.log(files.length+' source modules checked; largest '+max.path+' ('+max.lines+' lines)');
