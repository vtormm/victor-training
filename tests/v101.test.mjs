import fs from 'node:fs';import assert from 'node:assert';
const app=fs.readFileSync('app.js','utf8');
assert(app.includes('APP_VERSION = 101'));
assert(app.includes('tplTitle'));
assert(app.includes("'HIIT 1'"),'fallback HIIT1 sin nombre');
assert(app.includes('<b>${esc(tplTitle(t))}</b>'),'tarjeta bases usa tplTitle');
assert(fs.readFileSync('version.json','utf8').includes('101'));
console.log('v101 ok');
