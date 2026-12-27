import fs from 'node:fs'; import assert from 'node:assert';
// v115: nombres reales de Supabase que en v114 seguían con emoji + Subir Escaleras
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
assert.match(app,/APP_VERSION = 115/);
assert.equal(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8')).version,115);
const ini=app.indexOf('const LIB_POSE_MAP='), fin=app.indexOf('function circuitSteps');
assert.ok(ini>0 && fin>ini,'bloque LIB_POSE_MAP');
const libPoseFor=new Function(app.slice(ini,fin)+';return libPoseFor;')();
const casos={
  // nombres reales exactos verificados en la app v114
  'Fondo de tríceps en banco':'fondo-en-banco',
  'Copenhagen':'plancha-copenhagen',
  'Patada de cuádriceps':'extension-cuadriceps',
  'Subir Escaleras':'subir-escaleras',
  // los que ya funcionaban en v114, no romper
  'Caminar en cinta con inclinación':'caminar-en-cinta',
  'Hiperextension de Isquios':'hiperextension-banco-romano',
  'Patada de glúteo':'patada-gluteo-polea',
  'Flexiones (push-ups)':'flexiones-arriba',
  'Hack squat (sentadilla en máquina)':'hack-squat',
  // regresión: específicos no tapados por los patrones ampliados
  'Fondos en paralelas':'fondos-paralelas',
  'Fondo en banco':'fondo-en-banco',
  'Plancha Copenhagen':'plancha-copenhagen',
  'Plancha lateral derecha':'plancha-lateral',
  'Plancha lateral izquierda':'plancha-lateral-b',
  'Extensión de cuádriceps':'extension-cuadriceps',
  'Patada de glúteo en polea':'patada-gluteo-polea',
  'Flexiones diamante':'flexiones-diamante',
  'Flexiones tocando pecho':'flexiones-pecho',
  'Press inclinado en Smith':'press-inclinado-smith',
  'Press inclinado en máquina':'press-inclinado-maquina',
  'Remo unilateral en polea':'remo-unilateral-polea',
  'Sentadilla búlgara':'sentadilla-bulgara',
  'Sentadilla con pausa':'sentadilla-pausa',
  'Sentadilla con salto':'sentadilla-salto',
  'Curl de bíceps en polea':'curl-biceps-polea',
  'Elevaciones laterales en polea':'elevaciones-laterales-polea',
  'Jalón neutro':'jalon-neutro',
  // variantes plausibles: sin acentos, sufijos y artículos
  'Fondo de triceps en banco':'fondo-en-banco',
  'Patada de cuadriceps':'extension-cuadriceps',
  'Extension de cuadriceps en maquina':'extension-cuadriceps',
  'Subida de escaleras':'subir-escaleras',
  'Máquina de escaleras':'subir-escaleras',
  'Hiperextensión en banco romano':'hiperextension-banco-romano',
  'Bicicleta estatica':'bici-estatica',
  'Eliptica':'eliptica',
  'Sentadilla':'sentadilla-barra',
  'Sentadilla con barra':'sentadilla-barra',
  'Press de banca':'press-banca',
  'Remo con barra':'remo-inclinado-barra',
  'Curl de bíceps con mancuernas':'curl-biceps-mancuernas',
  'Elevaciones laterales con mancuernas':'elevaciones-laterales-mancuernas',
  'Desplazamiento lateral con cono':'desplazamientos-laterales',
  'Flexiones tocando el pecho':'flexiones-pecho',
  'Plancha tocando hombros':'plancha-hombro',
  'Lumbares en suelo':'lumbares',
  'Abdominales contra la pared con balón':'abdominal-balon',
  'Sentadilla con banda':'movilidad-sentadilla-profunda-banda-final',
  'Prensa de piernas':'prensa-piernas',
  'Plancha':'plancha',
  'Plancha frontal':'plancha',
};
for(const [nombre,esperada] of Object.entries(casos)){
  const got=libPoseFor(nombre);
  assert.ok(got && got[0]===esperada,`${nombre} -> ${got} (esperada ${esperada})`);
}
const posesJs=fs.readFileSync(new URL('../poses.js',import.meta.url),'utf8');
for(const k of ['subir-escaleras','fondo-en-banco','plancha-copenhagen','extension-cuadriceps']){
  assert.ok(fs.existsSync(new URL(`../poses/${k}.webp`,import.meta.url)),`falta poses/${k}.webp`);
  assert.ok(posesJs.includes(`"${k}": "data:image/webp;base64,`),`poses.js sin ${k}`);
}
assert.equal((posesJs.match(/"data:image\/webp;base64,/g)||[]).length,102,'102 claves en poses.js');
console.log('v115 ok');
