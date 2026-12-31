// v124 mismas 7 poses con ojos corregidos (más pequeños y normales)
import fs from 'node:fs'; import assert from 'node:assert'; import crypto from 'node:crypto';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const idx=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sw=fs.readFileSync(new URL('../service-worker.js',import.meta.url),'utf8');
const poses=fs.readFileSync(new URL('../poses.js',import.meta.url),'utf8');
assert.match(app,/APP_VERSION = 124/);
assert.equal(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8')).version,124);
assert.ok(idx.includes('app.js?v=124')&&idx.includes('poses.js?v=124')&&idx.includes('var MY=124')&&sw.includes('vm-v124'),'versión 124 coherente');
const entries=Object.fromEntries([...poses.matchAll(/"([a-z0-9-]+)": "data:image\/webp;base64,([^"]+)"/g)].map(m=>[m[1],m[2]]));
assert.equal(Object.keys(entries).length,105,'105 claves');
for(const k of ['curl-femoral-sentado','eliptica','remo-ergometro','gemelo-pie','sentadilla-salto','triceps-polea','crunch-maquina']){
  assert.ok(entries[k],'clave '+k);
  const file=fs.readFileSync(new URL('../poses/'+k+'.webp',import.meta.url));
  assert.equal(crypto.createHash('sha256').update(Buffer.from(entries[k],'base64')).digest('hex'),
               crypto.createHash('sha256').update(file).digest('hex'),'poses.js coincide con poses/'+k);
}
console.log('v124 ok · 7 poses ojos corregidos, 105 claves');
