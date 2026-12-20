import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const app=read('app.js'),css=read('style.css'),sql=read('supabase.sql');

test('ficha entrenador completa con contacto, pago y notas',()=>{
 for(const t of ['Ficha del cliente','Correo','Teléfono','Alta en la app','Objetivo','Días por semana','Dónde entrena','Material','Lesiones / limitaciones compartidas','Abrir Pagos de este mes','Última sesión','Último check-in','Cumplimiento','Notas privadas','Editar ficha y notas privadas'])
  assert.ok(app.includes(t),t);
 assert.match(app,/href="tel:\+\$\{intl\}"/);
 assert.match(app,/https:\/\/wa\.me\/\$\{intl\}/);
 assert.match(app,/trainer_payments[\s\S]*eq\('client_id', id\)[\s\S]*eq\('month', monthFirst\)/);
 assert.match(css,/\.clientfile\{/); assert.match(css,/\.cfrow\{display:grid/);
});

test('cliente puede compartir datos opcionales solo con Víctor',()=>{
 for(const t of ['Datos para tu entrenamiento','Tu teléfono / WhatsApp','Tu objetivo','Dónde entrenas','Material que tienes','Lesiones o limitaciones que quieras compartir','No los ven otros clientes'])
  assert.ok(app.includes(t),t);
 assert.match(app,/training_goal/); assert.match(app,/training_days_per_week/);
 assert.match(app,/Guardado en este móvil; Víctor lo verá cuando se active el SQL v80/);
});

test('fallback local y SQL privado sin ejecutar',()=>{
 assert.match(app,/readClientFileLocal\(id\)/);
 assert.match(app,/Ficha guardada solo en este móvil hasta ejecutar el SQL v80/);
 assert.match(sql,/create table if not exists public\.trainer_client_profiles/);
 assert.match(sql,/trainer_id = auth\.uid\(\) and public\.is_trainer\(\)/);
 assert.match(sql,/public\.is_trainer_of\(client_id\)/);
 assert.match(sql,/grant update\(training_goal, training_days_per_week, training_place, equipment, limitations\)/);
});

test('versiones v80 alineadas',()=>{
 assert.match(app,/APP_VERSION = 80/);assert.equal(JSON.parse(read('version.json')).version,80);
 assert.match(read('index.html'),/app\.js\?v=80/);assert.match(read('index.html'),/MY=80/);
 assert.match(read('service-worker.js'),/vm-v80/);
});
