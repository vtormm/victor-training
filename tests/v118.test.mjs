// v119: cargar una base de sesión en un día (semana base y semana de cliente)
import fs from 'node:fs'; import assert from 'node:assert';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const idx=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sw=fs.readFileSync(new URL('../service-worker.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../style.css',import.meta.url),'utf8');
assert.match(app,/APP_VERSION = 1(16|17|18|19|20|21|22|23|24|25|26)/);
assert.equal(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8' )).version>=119,true);
assert.ok(/app\.js\?v=1(19|20|21|22|23|24|25|26)/.test(idx)&&/var MY=1(19|20|21|22|23|24|25|26)/.test(idx),'index v119');
assert.ok(/vm-v1(19|20|21|22|23|24|25|26)/.test(sw)&&/app\.js\?v=1(19|20|21|22|23|24|25|26)/.test(sw),'sw v119');
// selector compartido con buscador, favoritas y recientes
for(const needle of ['Cargar desde una base','pickbaseq','data-btab="recent"','data-btab="fav"',
  'data-pickbase','data-pickfav','baseFavIds()','baseRecentIds()','pushBaseRecent(full.id)'])
  assert.ok(app.includes(needle),'falta '+needle);
// sustituir / añadir / cancelar, nunca pisar en silencio
for(const needle of ['data-loadmode="replace"','data-loadmode="append"','data-loadcancel',
  'Sustituir el día','Añadir debajo','currentCount'])
  assert.ok(app.includes(needle),'falta '+needle);
// base vacía con mensaje claro
assert.ok(app.includes('no tiene ejercicios todavía'),'mensaje base vacía');
// dos puntos de entrada: semana base y programar cliente
assert.ok(app.includes('data-weekloadbase'),'botón en semana base');
assert.ok(app.includes(`data-a="loadbase"`),'botón al programar cliente');
assert.ok(app.includes('loadBaseIntoWeekDay(state, t, d, full, mode, lib)'),'carga semana base');
assert.ok(app.includes('loadBaseIntoClientDay(d0, full, mode)'),'carga cliente');
// copia independiente y circuito con rondas/descanso
assert.ok(app.includes('session_type:cfg?\'circuit\':\'gym\''),'tipo circuito semana base');
assert.ok(app.includes('circuit_round_rest:cfg?cfg.roundRest:null'),'descanso rondas semana base');
assert.ok(app.includes('title:withCfg(tplTitle(full),cfg)'),'título+circuito cliente');
assert.ok(css.includes('.basepick')&&css.includes('.loadbaseacts'),'css v119');
console.log('v119 ok · cargar base en semana base y en semana de cliente');
