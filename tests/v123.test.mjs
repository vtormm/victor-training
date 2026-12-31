// v123 poses regeneradas con método eficiente (láminas 2x2)
import fs from 'node:fs'; import assert from 'node:assert';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const idx=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sw=fs.readFileSync(new URL('../service-worker.js',import.meta.url),'utf8');
const poses=fs.readFileSync(new URL('../poses.js',import.meta.url),'utf8');
assert.ok(Number(app.match(/APP_VERSION = (\d+)/)[1])>=123);
assert.ok(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8')).version>=123);
assert.ok(/app\.js\?v=\d+/.test(idx)&&/poses\.js\?v=\d+/.test(idx)&&/var MY=\d+/.test(idx)&&/vm-v\d+/.test(sw),'versión coherente');
const keys=[...poses.matchAll(/"([a-z0-9-]+)": "data:image\/webp;base64,/g)].map(m=>m[1]);
assert.equal(keys.length,105,'105 claves');
for(const k of ['curl-femoral-sentado','eliptica','remo-ergometro','gemelo-pie','sentadilla-salto','triceps-polea','crunch-maquina'])
  assert.ok(keys.includes(k),'clave '+k);
// Mapeo curl femoral: tumbado explícito antes que genérico sentado
const lib=app.slice(app.indexOf('LIB_POSE_MAP'));
const tumb=lib.indexOf("curl femoral.*tumbado"), gen=lib.indexOf("[/curl femoral/i,['curl-femoral-sentado']]");
assert.ok(tumb>-1&&gen>-1&&tumb<gen,'tumbado antes que genérico sentado');
assert.ok(lib.includes("['curl-femoral-tumbado']"),'tumbado conservado');
console.log('v123 ok · 7 poses, 105 claves, curl femoral sentado/tumbado');
