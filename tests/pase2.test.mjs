import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const app=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('style.css','utf8');
test('pase2 cliente',()=>{assert.match(app,/todayCta/);assert.match(app,/Empezar sesión de hoy/);assert.match(app,/id="exq"/);assert.match(app,/data-q=/);assert.match(app,/keepAwake/);assert.match(app,/wakeLock/);assert.match(app,/'Deshacer'/);assert.match(css,/\.todaycta/);assert.match(css,/\.toastact/)});
test('pase2 entrenador',()=>{assert.match(app,/Ya está en este día/);assert.match(app,/Ya está en esta base/);assert.match(app,/data-a="addmany"/);assert.match(app,/template_exercises'\)\.insert\(ids\.map/);assert.match(app,/Ya hay un día de /)});
test('pase2 publica v91',()=>{assert.match(app,/APP_VERSION = 91/);assert.equal(JSON.parse(fs.readFileSync('version.json')).version,91)});
