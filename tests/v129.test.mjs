// v129 7 parejas nuevas inicio/final de enero (prensa, remo máquina, press pecho, aperturas, abductores, aductores, extensión)
import fs from 'node:fs'; import assert from 'node:assert'; import crypto from 'node:crypto';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const idx=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sw=fs.readFileSync(new URL('../service-worker.js',import.meta.url),'utf8');
const poses=fs.readFileSync(new URL('../poses.js',import.meta.url),'utf8')+fs.readFileSync(new URL('../poses-enero.js',import.meta.url),'utf8');
assert.match(app,/APP_VERSION = 129/);
assert.equal(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8')).version,129);
assert.ok(idx.includes('app.js?v=129')&&idx.includes('poses.js?v=129')&&idx.includes('poses-enero.js?v=129')&&idx.includes('var MY=129')&&sw.includes('vm-v129'),'versión 129 coherente');
const entries=Object.fromEntries([...poses.matchAll(/"([a-z0-9-]+)": "data:image\/webp;base64,([^"]+)"/g)].map(m=>[m[1],m[2]]));
assert.equal(Object.keys(entries).length,148,'148 claves');
const nuevas=['prensa-piernas-inicio','prensa-piernas-final','remo-maquina-inicio','remo-maquina-final','press-pecho-maquina-inicio','press-pecho-maquina-final','aperturas-maquina-inicio','aperturas-maquina-final','abductores-maquina-inicio','abductores-maquina-final','aductores-maquina-inicio','aductores-maquina-final','extension-cuadriceps-inicio','extension-cuadriceps-final'];
assert.equal(nuevas.length,14);
const hashes={"prensa-piernas-inicio": "cc2aa9eda8d78ec822740cf0389c69c12e33893a0e80dc933f16f95ac66febbf", "prensa-piernas-final": "a13ca7ddd33be5e696212b21878dae743a02657d32a5f0547752789e37027379", "remo-maquina-inicio": "84ddc0dd1b5864a85e6c9dd3383d3b1a1ee7cf317e5a6659af652590d7ee08fd", "remo-maquina-final": "6e9b87ffe537e5b203e306fbe52b8f8644f20fae498c74646685a413c5eb238f", "press-pecho-maquina-inicio": "b94c70a9980dd07a612e2721cdbec4d52ab33c104cb11a298d74e37c0f74d63b", "press-pecho-maquina-final": "8c24eea5d1bc1af63dbe84204ff0d950ce16e0e28902a311d96a1bfae582d595", "aperturas-maquina-inicio": "9c3b2ac7dc51be63dfd4de17dc2018788061628f0bb5554acd7ecbb17ad60e7d", "aperturas-maquina-final": "e2f51ce84a03a6261a098cdc43c5d2ad8becbf74553a2cfbc54fcea0767ec787", "abductores-maquina-inicio": "8e839d428c37fc0d361eb9bdc4f725bacfca05cd159f038dc64525174763c7e0", "abductores-maquina-final": "7e70dbbfc756def03272575a4852ef925a04d5a4c82523809b054e3be6105ec7", "aductores-maquina-inicio": "fee8e5c2a622c61851f2f1524f8c68947f200b138c0eff6477319e16ca348182", "aductores-maquina-final": "c3d9d2f5eaca6e70a14dfa6443a0fe3c6b96e9edcd853b7c6b7a61546af026c7", "extension-cuadriceps-inicio": "b5de1ed1dcbf77bf5e87b8ec050afa7b83801649eb0c753275fed9f468425f2e", "extension-cuadriceps-final": "43e96f15ce96a3aec3fe73f9d854d5191d8a40df95a81b432b717e9d3ea06b7f"};
for(const k of nuevas){
  assert.ok(entries[k],'clave '+k);
  assert.equal(crypto.createHash('sha256').update(Buffer.from(entries[k],'base64')).digest('hex'),hashes[k],'hash '+k);
}
// Curl femoral sin tocar: sigue la clave antigua
assert.ok(entries['curl-femoral-sentado'],'curl femoral antiguo intacto');
const grab=(name)=>{const i=app.indexOf('const '+name+'=[');const j=app.indexOf('];',i);return eval(app.slice(i+('const '+name+'=').length,j+1));};
const POSE_MAP=grab('POSE_MAP'), LIB_POSE_MAP=grab('LIB_POSE_MAP');
const libPoseFor=name=>{const n=(name||'').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');const p=LIB_POSE_MAP.find(([re])=>re.test(n));return p?p[1]:null};
const poseFor=name=>{const p=POSE_MAP.find(([re])=>re.test(name||''));return p?p[1]:null};
const casos={
 'Prensa de piernas':['prensa-piernas-inicio','prensa-piernas-final'],
 'Prensa':['prensa-piernas-inicio','prensa-piernas-final'],
 'Remo en máquina con apoyo de pecho':['remo-maquina-inicio','remo-maquina-final'],
 'Press de pecho en máquina':['press-pecho-maquina-inicio','press-pecho-maquina-final'],
 'Aperturas en máquina':['aperturas-maquina-inicio','aperturas-maquina-final'],
 'Aperturas de pecho':['aperturas-maquina-inicio','aperturas-maquina-final'],
 'Abductores en máquina':['abductores-maquina-inicio','abductores-maquina-final'],
 'Aductores en máquina':['aductores-maquina-inicio','aductores-maquina-final'],
 'Extensión de cuádriceps':['extension-cuadriceps-inicio','extension-cuadriceps-final'],
 'Patada de cuádriceps':['extension-cuadriceps-inicio','extension-cuadriceps-final'],
};
for(const [nombre,esperado] of Object.entries(casos)){
  assert.deepEqual(libPoseFor(nombre),esperado,'LIB enlace '+nombre);
  assert.deepEqual(poseFor(nombre),esperado,'POSE enlace '+nombre);
  for(const k of esperado) assert.ok(entries[k],'pose existe '+k);
}
// Específicos no tapados por genéricos
assert.deepEqual(libPoseFor('Press inclinado en Smith'),['press-inclinado-smith']);
assert.deepEqual(libPoseFor('Press inclinado en máquina'),['press-inclinado-maquina-inicio','press-inclinado-maquina-final']);
assert.deepEqual(libPoseFor('Remo unilateral en polea'),['remo-unilateral-polea']);
assert.deepEqual(libPoseFor('Remo en polea baja agarre neutro'),['remo-polea-baja-inicio','remo-polea-baja-final']);
assert.deepEqual(libPoseFor('Abducción en polea'),['abduccion-polea-inicio','abduccion-polea-final']);
assert.deepEqual(libPoseFor('Extensión de tríceps en polea'),['triceps-polea-inicio','triceps-polea-final']);
assert.deepEqual(libPoseFor('Curl femoral'),['curl-femoral-sentado']);
console.log('v129 ok · 7 parejas inicio/final, 148 claves, enlaces por nombre real');
