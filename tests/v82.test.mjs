import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const app=read('app.js'),css=read('style.css');

test('datos cliente resumidos y formulario plegado',()=>{
 for(const t of ['Datos para tu entrenamiento','clientdata-summary','Completo','Editar datos','Completar datos','aria-expanded="false"','<form id="clientdataform" hidden>','clientdatacancel','Solo los ve Víctor'])
  assert.ok(app.includes(t),t);
 assert.match(app,/cdCore === 4/);
 assert.match(app,/cdMissing === 1 \? 'falta 1 dato básico'/);
 assert.match(app,/setClientDataOpen\(true\)/);
 assert.match(app,/cdf\.reset\(\); setClientDataOpen\(false\)/);
 assert.match(css,/\.clientdata-summary p\{/);
 assert.match(css,/#clientdataform\[hidden\],#clientdataedit\[hidden\]\{display:none!important\}/);
});

test('al guardar se repliega y reconoce fallback local',()=>{
 assert.match(app,/localStorage\.getItem\('vm_clientdata_' \+ me\.id\)/);
 assert.match(app,/Object\.assign\(me, row\); await perfil\(\);/);
 assert.match(app,/clientdatacard'\)\?\.scrollIntoView/);
 assert.match(app,/Guardado en este móvil; Víctor lo verá cuando se active el SQL v80/);
});

test('versiones v82 alineadas',()=>{
 assert.match(app,/APP_VERSION = 82/);assert.equal(JSON.parse(read('version.json')).version,82);
 assert.match(read('index.html'),/app\.js\?v=82/);assert.match(read('index.html'),/MY=82/);
 assert.match(read('service-worker.js'),/vm-v82/);
});
