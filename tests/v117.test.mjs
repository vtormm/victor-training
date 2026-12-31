import fs from 'node:fs'; import assert from 'node:assert';
// v117: poses nuevas Glúteo en máquina y Abducción en polea + enlace de los 16 de Rocío
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const idx=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sw=fs.readFileSync(new URL('../service-worker.js',import.meta.url),'utf8');
assert.match(app,/APP_VERSION = 1(16|17|18|19|20|21|22|23|24|25|26)/);
assert.equal(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8' )).version>=119,true);
assert.ok(/app\.js\?v=1(19|20|21|22|23|24|25|26)/.test(idx)&&/poses\.js\?v=1(19|20|21|22|23|24|25|26)/.test(idx)&&/var MY=1(19|20|21|22|23|24|25|26)/.test(idx),'index v119');
assert.ok(/vm-v1(19|20|21|22|23|24|25|26)/.test(sw)&&/poses\.js\?v=1(19|20|21|22|23|24|25|26)/.test(sw),'sw v119');
const ini=app.indexOf('const LIB_POSE_MAP='), fin=app.indexOf('function circuitSteps');
assert.ok(ini>0&&fin>ini,'bloque LIB_POSE_MAP');
const libPoseFor=new Function(app.slice(ini,fin)+';return libPoseFor;')();
const posesSrc=fs.readFileSync(new URL('../poses.js',import.meta.url),'utf8');
const keys=new Set([...posesSrc.matchAll(/"([a-z0-9-]+)":/g)].map(m=>m[1]));
const casos={
 'Elíptica':'eliptica','Bicicleta':'bici-estatica','Remo ergómetro':'remo-ergometro',
 'Press de pecho en máquina':'press-pecho-maquina','Aperturas en máquina':'aperturas-maquina',
 'Press inclinado en máquina':'press-inclinado-maquina','Press de hombro en máquina':'press-hombro-maquina',
 'Curl de bíceps en polea':'curl-biceps-polea','Remo en máquina con apoyo de pecho':'remo-maquina',
 'Remo en polea baja agarre neutro':'remo-polea-baja','Abductores en máquina':'abductores-maquina',
 'Glúteo en máquina':'gluteo-maquina','Patada de glúteo en polea':'patada-gluteo-polea',
 'Abducción en polea':'abduccion-polea','Crunch abdominal en máquina':'crunch-maquina','Press Pallof':'pallof',
 // regresión: no tapar vecinos
 'Puente de glúteo':'puente-final','Patada de glúteo':'patada-gluteo-polea','Abductores':'abductores-maquina'};
for(const [nombre,esperada] of Object.entries(casos)){
  const p=libPoseFor(nombre);
  assert.ok(p&&p[0]===esperada,`${nombre} -> ${p&&p[0]} (esperada ${esperada})`);
  assert.ok(keys.has(esperada),`falta ${esperada} en poses.js`);
}
assert.ok(keys.has('gluteo-maquina')&&keys.has('abduccion-polea'),'poses nuevas en poses.js');
console.log('v117 ok · 16/16 nombres de Rocío enlazados · claves poses.js',keys.size);
