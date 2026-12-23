import fs from 'node:fs';import assert from 'node:assert';
const app=fs.readFileSync('app.js','utf8');
assert(app.includes('APP_VERSION = 100'));
assert(app.includes("d?.title??d?.name"),'cleanTitle debe leer name de bases');
assert(app.includes('cstart-top')&&app.includes('EMPEZAR'));
assert(app.includes("data-a=\"preview\"")&&app.includes('circuitPlayer({id,title:t.name'));
assert(app.includes('Fin de la vista previa'));
console.log('v100 ok');
