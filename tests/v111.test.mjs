import fs from 'node:fs';
const a=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8'),i=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8'),p=fs.readFileSync(new URL('../poses.js',import.meta.url),'utf8'),sw=fs.readFileSync(new URL('../service-worker.js',import.meta.url),'utf8'),v=JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8'));
if(!a.includes('APP_VERSION = 111')||!i.includes('app.js?v=111')||!i.includes('poses.js?v=111')||!sw.includes('vm-v111')||v.version!==111)throw Error('version');
const keys=[...p.matchAll(/"([a-z0-9-]+)": "data:image\/webp;base64,/g)].map(m=>m[1]);
if(keys.length!==69)throw Error('claves '+keys.length);
for(const k of ['curl-femoral-tumbado','jalon-neutro','remo-maquina','escalador-a','lumbares','plancha-lateral','soldaditos-a','zancada-salto-a','movilidad-cadera-9090-final','movilidad-hombro-puerta-final','movilidad-rotacion-toracica-final']){
 if(!keys.includes(k)||!fs.existsSync(new URL(`../poses/${k}.webp`,import.meta.url)))throw Error(k);
}
if(a.includes('abductores-maquina'))throw Error('abductores enlazada sin >=8');
console.log('v111 ok');
