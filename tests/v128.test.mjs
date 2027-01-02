// v128 39 poses nuevas inicio/final (10 ámbar enero, 6 secundarias, escalador/skipping/zancada, plancha única)
import fs from 'node:fs'; import assert from 'node:assert'; import crypto from 'node:crypto';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const idx=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sw=fs.readFileSync(new URL('../service-worker.js',import.meta.url),'utf8');
const poses=fs.readFileSync(new URL('../poses.js',import.meta.url),'utf8');
assert.match(app,/APP_VERSION = 128/);
assert.equal(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8')).version,128);
assert.ok(idx.includes('app.js?v=128')&&idx.includes('poses.js?v=128')&&idx.includes('var MY=128')&&sw.includes('vm-v128'),'versión 128 coherente');
const entries=Object.fromEntries([...poses.matchAll(/"([a-z0-9-]+)": "data:image\/webp;base64,([^"]+)"/g)].map(m=>[m[1],m[2]]));
assert.equal(Object.keys(entries).length,134,'134 claves');
const nuevas=['pallof-inicio','pallof-final','jalon-pecho-inicio','jalon-pecho-final','triceps-polea-inicio','triceps-polea-final','remo-polea-baja-inicio','remo-polea-baja-final','elevaciones-laterales-polea-inicio','elevaciones-laterales-polea-final','patada-gluteo-polea-inicio','patada-gluteo-polea-final','curl-biceps-polea-inicio','curl-biceps-polea-final','abduccion-polea-inicio','abduccion-polea-final','gluteo-maquina-inicio','gluteo-maquina-final','remo-ergometro-inicio','remo-ergometro-final','flexiones-arriba','flexiones-abajo','puente-inicio','puente-final','nordica-inicio','nordica-final','press-inclinado-maquina-inicio','press-inclinado-maquina-final','remo-inclinado-barra-inicio','remo-inclinado-barra-final','remo-unilateral-mancuerna-inicio','remo-unilateral-mancuerna-final','escalador-a','escalador-b','soldaditos-a','soldaditos-b','zancada-salto-inicio','zancada-salto-a','plancha-hombro'];
assert.equal(nuevas.length,39);
for(const k of nuevas){
  assert.ok(entries[k],'clave '+k);
  const file=fs.readFileSync(new URL('../poses/'+k+'.webp',import.meta.url));
  assert.equal(crypto.createHash('sha256').update(Buffer.from(entries[k],'base64')).digest('hex'),
               crypto.createHash('sha256').update(file).digest('hex'),'poses.js coincide con poses/'+k);
}
// Enlace por nombres reales del catálogo (POSE_MAP + LIB_POSE_MAP extraídos de app.js)
const grab=(name)=>{const i=app.indexOf('const '+name+'=[');const j=app.indexOf('];',i);return eval(app.slice(i+('const '+name+'=').length,j+1));};
const POSE_MAP=grab('POSE_MAP'), LIB_POSE_MAP=grab('LIB_POSE_MAP');
const libPoseFor=name=>{const n=(name||'').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');const p=LIB_POSE_MAP.find(([re])=>re.test(n));return p?p[1]:null};
const poseFor=name=>{const p=POSE_MAP.find(([re])=>re.test(name||''));return p?p[1]:null};
const casos={
 'Press Pallof':['pallof-inicio','pallof-final'],
 'Jalón al pecho':['jalon-pecho-inicio','jalon-pecho-final'],
 'Extensión de tríceps en polea':['triceps-polea-inicio','triceps-polea-final'],
 'Remo en polea baja agarre neutro':['remo-polea-baja-inicio','remo-polea-baja-final'],
 'Elevaciones laterales en polea':['elevaciones-laterales-polea-inicio','elevaciones-laterales-polea-final'],
 'Patada de glúteo en polea':['patada-gluteo-polea-inicio','patada-gluteo-polea-final'],
 'Curl de bíceps en polea':['curl-biceps-polea-inicio','curl-biceps-polea-final'],
 'Abducción en polea':['abduccion-polea-inicio','abduccion-polea-final'],
 'Glúteo en máquina':['gluteo-maquina-inicio','gluteo-maquina-final'],
 'Remo ergómetro':['remo-ergometro-inicio','remo-ergometro-final'],
 'Flexiones':['flexiones-arriba','flexiones-abajo'],
 'Elevación de isquios':['puente-inicio','puente-final'],
 'Curl nórdico':['nordica-inicio','nordica-final'],
 'Press inclinado en máquina':['press-inclinado-maquina-inicio','press-inclinado-maquina-final'],
 'Remo inclinado con barra':['remo-inclinado-barra-inicio','remo-inclinado-barra-final'],
 'Remo unilateral con mancuerna':['remo-unilateral-mancuerna-inicio','remo-unilateral-mancuerna-final'],
 'Escalador':['escalador-a','escalador-b'],
 'Soldaditos':['soldaditos-a','soldaditos-b'],
 'Skipping / carreras cortas en el sitio':['soldaditos-a','soldaditos-b'],
 'Zancada con salto':['zancada-salto-inicio','zancada-salto-a'],
 'Plancha tocando hombro contrario':['plancha-hombro'],
};
for(const [nombre,esperado] of Object.entries(casos)){
  assert.deepEqual(poseFor(nombre)||libPoseFor(nombre),esperado,'enlace '+nombre);
  for(const k of esperado) assert.ok(entries[k],'pose existe '+k);
}
// Específicos no tapados por genéricos
assert.deepEqual(libPoseFor('Press inclinado en Smith'),['press-inclinado-smith']);
assert.deepEqual(libPoseFor('Remo unilateral en polea'),['remo-unilateral-polea']);
assert.deepEqual(libPoseFor('Jalón neutro'),['jalon-neutro']);
console.log('v128 ok · 39 poses inicio/final, 134 claves, enlaces por nombre real');
