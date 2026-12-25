import fs from 'node:fs';
const a=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8'),
c=fs.readFileSync(new URL('../style.css',import.meta.url),'utf8'),
i=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8'),
p=fs.readFileSync(new URL('../poses.js',import.meta.url),'utf8'),
v=JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8'));
// Tutorial sin franja negra: inset del tema, sin margen a sangre
for(const s of ['.pflist .tuthead{background:var(--inset)!important','.pflist .tuthead{margin:0 0 14px!important;border-radius:14px'])if(!c.includes(s))throw Error(s);
// Tanda 2 poses enlazadas y presentes en poses.js
for(const k of ['aperturas-maquina','triceps-polea','curl-biceps-polea','elevaciones-laterales-polea','extension-cuadriceps','curl-femoral-tumbado']){
  if(!a.includes(`['${k}']`))throw Error('map '+k);
  if(!p.includes(`"${k}": "data:image/webp;base64,`))throw Error('pose '+k);
  if(!fs.existsSync(new URL(`../poses/${k}.webp`,import.meta.url)))throw Error('file '+k);
}
// Volver a la base: intercepta clic y re-ejecuta route() si el hash no cambia
if(!a.includes("querySelectorAll('.circuit a[href^=\"#/base/\"]')"))throw Error('backlink bind');
if(!a.includes('if(location.hash===target)route()'))throw Error('backlink route');
if(!a.includes('APP_VERSION = 109')||!i.includes('app.js?v=109')||v.version!==109)throw Error('version');
console.log('v109 ok');
// Tanda 3 poses (>=7); abductores sin pose aprobada, no enlazada
for(const k of ['remo-polea-baja','press-inclinado-maquina','press-hombro-maquina','pallof','crunch-maquina']){
  if(!a.includes(`['${k}']`))throw Error('map3 '+k);
  if(!p.includes(`"${k}": "data:image/webp;base64,`))throw Error('pose3 '+k);
  if(!fs.existsSync(new URL(`../poses/${k}.webp`,import.meta.url)))throw Error('file3 '+k);
}
// abductores aprobada en tanda 5 (ver abajo)

// Tanda 4 poses (>=7), ángulo según acción
for(const k of ['dominadas','remo-unilateral-polea','katana-triceps','press-inclinado-smith','remo-ergometro','abdominales-disco-cabeza']){
  if(!a.includes(`['${k}']`))throw Error('map4 '+k);
  if(!p.includes(`"${k}": "data:image/webp;base64,`))throw Error('pose4 '+k);
  if(!fs.existsSync(new URL(`../poses/${k}.webp`,import.meta.url)))throw Error('file4 '+k);
}

// Tanda 5: remo unilateral rehecho (perfil, polea alta) + resto catálogo >=7
for(const k of ['remo-unilateral-polea','jalon-neutro','curl-cabeza-corta-polea','curl-cabeza-larga-polea']){
  if(!a.includes(`['${k}']`))throw Error('map5 '+k);
  if(!p.includes(`"${k}": "data:image/webp;base64,`))throw Error('pose5 '+k);
  if(!fs.existsSync(new URL(`../poses/${k}.webp`,import.meta.url)))throw Error('file5 '+k);
}
const iCorta=a.indexOf("curl.*cabeza corta"),iGen=a.indexOf("curl de b");
if(!(iCorta>0&&iCorta<iGen))throw Error('orden curl corta antes que generico');
// Mejora tanda5 + auditoría biblioteca: solo >=8 enlazadas; abductores des-enlazada (generador bloqueado, actual <8)
for(const k of ['remo-unilateral-polea','curl-cabeza-corta-polea','curl-cabeza-larga-polea','dominadas','katana-triceps','press-inclinado-smith','remo-polea-baja','press-pecho-maquina','prensa-piernas','lumbares','nordica','abdominal-balon','sentadilla-salto']){
  if(!a.includes(`['${k}']`))throw Error('map-mejora '+k);
  if(!p.includes(`"${k}": "data:image/webp;base64,`))throw Error('pose-mejora '+k);
}
if(a.includes("['abductores-maquina']"))throw Error('abductores no debe enlazarse <8');
// Restauradas tanda4 + ojos normales tercera fila: presentes y enlazadas
for(const k of ['dominadas','press-inclinado-smith','triceps-polea','curl-biceps-polea','elevaciones-laterales-polea','lumbares','nordica']){
  if(!a.includes(`['${k}']`))throw Error('map-ojos '+k);
  if(!p.includes(`"${k}": "data:image/webp;base64,`))throw Error('pose-ojos '+k);
  if(!fs.existsSync(new URL(`../poses/${k}.webp`,import.meta.url)))throw Error('file-ojos '+k);
}
