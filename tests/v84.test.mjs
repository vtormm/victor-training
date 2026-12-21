import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const app=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('style.css','utf8');
test('v84 clientes: programar principal y ver perfil',()=>{assert.match(app,/clientprog[^>]*>Programar/);assert.match(app,/clientprofile[^>]*>Ver perfil/);assert.match(app,/clienttabs/);assert.doesNotMatch(app,/Resumen de la semana','Quién va al día/);assert.match(app,/Necesitan un toque/)});
test('v84 bordes color del tema y apartados',()=>{assert.match(css,/--themelin:color-mix\(in srgb,var\(--b\)/);assert.match(css,/\.sechead\{border-top:3px solid var\(--b\)/);assert.match(css,/\.clientcard\{[^}]*border-radius:18px/)});
test('versiones v90',()=>{assert.match(app,/APP_VERSION = 94/);assert.equal(JSON.parse(fs.readFileSync('version.json')).version,94);assert.match(fs.readFileSync('index.html','utf8'),/MY=94/);assert.match(fs.readFileSync('service-worker.js','utf8'),/vm-v94/)});
