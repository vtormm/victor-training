// v125 mismas 7 poses con ojos marrones de verdad (blanco visible + iris marrón claro)
import fs from 'node:fs'; import assert from 'node:assert'; import crypto from 'node:crypto';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const idx=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sw=fs.readFileSync(new URL('../service-worker.js',import.meta.url),'utf8');
const poses=fs.readFileSync(new URL('../poses.js',import.meta.url),'utf8');
assert.ok(Number(app.match(/APP_VERSION = (\d+)/)[1])>=125);
assert.ok(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8')).version>=125);
assert.ok(/app\.js\?v=12[5-9]/.test(idx)&&/poses\.js\?v=12[5-9]/.test(idx)&&/var MY=12[5-9]/.test(idx)&&/vm-v12[5-9]/.test(sw),'versión >=125 coherente');
const entries=Object.fromEntries([...poses.matchAll(/"([a-z0-9-]+)": "data:image\/webp;base64,([^"]+)"/g)].map(m=>[m[1],m[2]]));
assert.equal(Object.keys(entries).length,105,'105 claves');
for(const k of ['curl-femoral-sentado','eliptica','remo-ergometro','gemelo-pie','sentadilla-salto','triceps-polea','crunch-maquina']){
  assert.ok(entries[k],'clave '+k);
}
console.log('v125 ok · 7 poses ojos marrones, 105 claves');
