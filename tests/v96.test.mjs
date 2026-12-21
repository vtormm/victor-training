import assert from 'node:assert';import fs from 'node:fs';
const js=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('style.css','utf8');
assert.match(js,/APP_VERSION = 96/);
assert.match(js,/Cliente destino/);assert.match(js,/Semana destino \(lunes\)/);
assert.match(js,/Plantillas por objetivo/);assert.match(js,/Pérdida de grasa/);assert.match(js,/Vuelta tras pausa/);
assert.match(js,/Pendiente hoy/);assert.match(js,/pago vencido/);assert.match(js,/sin semana para el lunes que viene/);
assert.match(css,/\.goalgrid/);
console.log('v96 ok');
