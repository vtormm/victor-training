import fs from 'node:fs'; import assert from 'node:assert';
// v114: los 9 ejercicios sin avatar de la biblioteca real v113
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
assert.match(app,/APP_VERSION = 114/);
assert.equal(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8')).version,114);
// extrae LIB_POSE_MAP y libPoseFor del código real y los ejecuta
const ini=app.indexOf('const LIB_POSE_MAP='), fin=app.indexOf('function circuitSteps');
assert.ok(ini>0 && fin>ini,'bloque LIB_POSE_MAP');
const libPoseFor=new Function(app.slice(ini,fin)+';return libPoseFor;')();
const casos={
  'Flexiones (push-ups)':'flexiones-arriba',
  'Flexiones':'flexiones-arriba',
  'Flexiones diamante':'flexiones-diamante',
  'Flexiones tocando pecho':'flexiones-pecho',
  'Fondo en banco':'fondo-en-banco',
  'Fondos en paralelas':'fondos-paralelas',
  'Plancha Copenhagen':'plancha-copenhagen',
  'Plancha lateral derecha':'plancha-lateral',
  'Plancha lateral izquierda':'plancha-lateral-b',
  'Hack squat (sentadilla en máquina)':'hack-squat',
  'Sentadilla búlgara':'sentadilla-bulgara',
  'Patada de glúteo en polea':'patada-gluteo-polea',
  'Hiperextensión en banco romano':'hiperextension-banco-romano',
  'Bicicleta estática':'bici-estatica',
  'Caminar en cinta':'caminar-en-cinta',
  'Elíptica':'eliptica',
  'Press inclinado en Smith':'press-inclinado-smith',
  'Press inclinado en máquina':'press-inclinado-maquina',
  'Remo unilateral en polea':'remo-unilateral-polea',
};
for(const [nombre,esperada] of Object.entries(casos)){
  const got=libPoseFor(nombre);
  assert.ok(got && got[0]===esperada,`${nombre} -> ${got} (esperada ${esperada})`);
}
// las 6 poses nuevas existen como archivo y están incrustadas en poses.js
const posesJs=fs.readFileSync(new URL('../poses.js',import.meta.url),'utf8');
for(const k of ['fondo-en-banco','plancha-copenhagen','hack-squat','patada-gluteo-polea','hiperextension-banco-romano','caminar-en-cinta','flexiones-arriba','bici-estatica']){
  assert.ok(fs.existsSync(new URL(`../poses/${k}.webp`,import.meta.url)),`falta poses/${k}.webp`);
  assert.ok(posesJs.includes(`"${k}": "data:image/webp;base64,`),`poses.js sin ${k}`);
}
assert.equal((posesJs.match(/"data:image\/webp;base64,/g)||[]).length,101,'101 claves en poses.js');
console.log('v114 ok');
