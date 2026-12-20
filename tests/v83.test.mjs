import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const app=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('style.css','utf8');
test('v83 pdf feedback y descarga visible',()=>{assert.match(app,/Generando PDF/);assert.match(app,/PDF listo/);assert.match(app,/Abrir \/ descargar PDF/);assert.doesNotMatch(app,/profiles\(nombre,apellidos,training_goal\)/)});
test('v83 avisos lenguaje llano',()=>{assert.doesNotMatch(app,/SQL v(73|74|80|81)/);assert.match(app,/Guardado solo en este móvil por ahora/)});
test('v83 móvil entrenador',()=>{assert.match(css,/clientcard-pct/);assert.match(css,/paymonth/);assert.match(css,/\.avedit\{[^}]*aspect-ratio:1/);assert.match(app,/consentimiento de salud lo acepta cada cliente/)});
test('versiones v86',()=>{assert.match(app,/APP_VERSION = 86/);assert.equal(JSON.parse(fs.readFileSync('version.json')).version,86)});
