import fs from 'node:fs';import assert from 'node:assert';
const app=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('style.css','utf8');
assert(app.includes('APP_VERSION = 98'));
assert(!app.includes('Plantillas por objetivo')&&!app.includes('data-goal'));
assert(app.includes("st === 'current' ? '● Ahora'")&&app.includes("'Siguiente'"));
assert(css.includes('.seswrap.list .setrow.done')&&css.includes('border-radius:16px!important'));
console.log('v98 ok');
