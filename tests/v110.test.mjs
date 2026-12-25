import fs from 'node:fs';
const a=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8'),
c=fs.readFileSync(new URL('../style.css',import.meta.url),'utf8'),
i=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8'),
p=fs.readFileSync(new URL('../poses.js',import.meta.url),'utf8'),
sw=fs.readFileSync(new URL('../service-worker.js',import.meta.url),'utf8'),
v=JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8'));
if(!a.includes('APP_VERSION = 110')||!i.includes('app.js?v=110')||!i.includes('poses.js?v=110')||!sw.includes("vm-v110")||v.version!==110)throw Error('version');
// Todas las poses normalizadas al lienzo del recuadro (372x440, aspecto 88x104)
// y presentes en poses.js con las mismas claves
const keys=[...p.matchAll(/"([a-z0-9-]+)": "data:image\/webp;base64,/g)].map(m=>m[1]);
if(keys.length!==69)throw Error('claves poses.js '+keys.length);
for(const k of keys){
  const f=new URL(`../poses/${k}.webp`,import.meta.url);
  if(!fs.existsSync(f))throw Error('file '+k);
  const b=fs.readFileSync(f);
  // VP8X: ancho-1 y alto-1 en 24 bits little-endian tras la cabecera
  if(b.toString('ascii',12,16)==='VP8X'){
    const w=1+(b[24]|b[25]<<8|b[26]<<16),h=1+(b[27]|b[28]<<8|b[29]<<16);
    if(w!==372||h!==440)throw Error(`lienzo ${k} ${w}x${h}`);
  }
}
// Recuadros de biblioteca y sesión contienen la pose sin recortarla
for(const s of ['.exic{flex:none;width:88px;height:104px','.exic img{display:block;width:100%;height:100%;min-height:0;object-fit:contain','.seswrap.list .expose img{display:block;width:100%;height:100%;object-fit:contain'])
  if(!c.includes(s))throw Error(s);
console.log('v110 ok');
