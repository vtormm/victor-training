import fs from 'node:fs'; import assert from 'node:assert';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const poses=fs.readFileSync(new URL('../poses.js',import.meta.url),'utf8');
assert.match(app,/APP_VERSION = 112/);
for(const k of ['sentadilla-bulgara','press-banca','fondos-paralelas','flexiones-diamante','abductores-maquina','aductores-maquina','gemelo-pie','hip-thrust','triceps-tras-nuca','face-pull']) assert.ok(poses.includes('"'+k+'"'),k);
for(const k of ['hip-thrust','triceps-tras-nuca','face-pull']) assert.ok(app.includes("['"+k+"']"),'mapa '+k);
assert.equal(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8')).version,112);

// fix19 + mapeo específico antes que genérico
const idx=k=>app.indexOf("['"+k+"']");
assert.ok(idx('press-inclinado-smith')<idx('press-inclinado-barra'));
assert.ok(idx('press-inclinado-maquina')<idx('press-inclinado-barra'));
assert.ok(idx('press-hombro-maquina')<idx('press-hombro-mancuernas'));
assert.ok(idx('remo-unilateral-polea')<idx('remo-unilateral-mancuerna'));
for(const k of ['aductores-maquina','correr-derecha','correr-izquierda','curl-biceps-mancuernas','escalador-a','flexiones-abajo','flexiones-pecho','gemelo-pie','movilidad-cadera-9090-final','movilidad-cadera-9090-inicio','movilidad-hombro-puerta-inicio','movilidad-rotacion-toracica-inicio','movilidad-sentadilla-profunda-banda-inicio','movilidad-tobillo-pared-final','movilidad-tobillo-pared-inicio','nordica','plancha','plancha-lateral-b','puente-inicio']) assert.ok(poses.includes('"'+k+'"'),k);
console.log('v112 ok');
