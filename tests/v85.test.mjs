import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8'), css=fs.readFileSync(new URL('../style.css',import.meta.url),'utf8');
test('v85 próximas antes que volumen',()=>{assert.ok(app.indexOf("secHead('Tus próximas sesiones'")<app.indexOf("secHead('Tu volumen'"))});
test('v85 seguimiento sin lista duplicada',()=>{assert.ok(!app.includes('tiles cats">${cl.map'));assert.ok(app.includes('seglist'));assert.ok(app.includes('Primero quien necesita un toque'))});
test('v85 pagos orden y resumen',()=>{assert.ok(app.includes('paysummary'));assert.ok(app.includes("'Vencido':0"))});
test('v85 tarjetas tema redondeadas',()=>{assert.ok(css.includes('.tile.catTile'));assert.ok(css.includes('a.card.link.basecard'));assert.ok(css.includes('.wdays{gap:7px}'))});
