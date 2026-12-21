import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const app=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('style.css','utf8');
test('v87 cliente rápido',()=>{assert.match(app,/data-useprev/);assert.match(app,/startRest\(exRest/);assert.match(app,/data-restminus/);assert.match(app,/exhelp/);assert.match(app,/const nxt=all\.find\(a=>!a\.dn\)/)});
test('v87 entrenador',()=>{assert.match(app,/dataset\.sending/);assert.match(app,/keepY/);assert.match(app,/vm_manydose/);assert.match(app,/Peso objetivo/);assert.match(app,/parseVariant\(x\?\.variant\)\.base/)});
test('v87 visual claro',()=>{assert.match(css,/\.dcard,\.endcard,\.ccard/);assert.match(css,/tag\.pay-pagado/);assert.match(css,/\.prevuse/)});
test('versiones v88',()=>{assert.match(app,/APP_VERSION = 88/);assert.equal(JSON.parse(fs.readFileSync('version.json')).version,88);assert.match(fs.readFileSync('index.html','utf8'),/MY=88/);assert.match(fs.readFileSync('service-worker.js','utf8'),/vm-v88/)});
