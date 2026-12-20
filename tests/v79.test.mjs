import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const app=read('app.js'),css=read('style.css'),sql=read('supabase.sql');
test('apartados diferenciados sin rediseñar',()=>{
 assert.match(css,/\.sechead\{margin:30px/);
 for(const t of ['Tu semana','Cómo vas esta semana','Programación','Resumen del mes'])assert.ok(app.includes(t),t);
});
test('check-in en Inicio e invitación manual',()=>{
 assert.match(app,/secHead\('Cómo vas esta semana'[\s\S]*checkinCardHtml/);
 assert.match(app,/Tengo un enlace o código de invitación/);
 assert.match(app,/Vincular mi cuenta/);
});
test('pagos solo entrenador con fallback y SQL RLS',()=>{
 assert.match(app,/async pagos\(h\)/);assert.match(app,/Solo lo ves tú/);
 assert.match(app,/Por ahora, Pagos se guarda solo en este móvil/);
 assert.match(sql,/create table if not exists public\.trainer_payments/);
 assert.match(sql,/trainer_id = auth\.uid\(\) and public\.is_trainer\(\)/);
});
test('programar L-V y añadir varios ejercicios',()=>{
 assert.match(app,/Programar L-V de golpe/);assert.match(app,/Añadir varios ejercicios/);
 assert.match(app,/Nueva semana/);assert.match(app,/monday\(new FormData/);
});
test('borrador restaura hechas, 0 kg y circuito reps reales',()=>{
 assert.match(app,/done=\[\.\.\.sf\.querySelectorAll\('\.doneb\.on'\)\]/);
 assert.match(app,/raw\?\.done/);assert.match(app,/peso corporal, deja 0 kg/);
 assert.match(app,/actualReps/);assert.match(css,/\.circuit \.cbtns\{position:sticky/);
});
test('versiones v84 alineadas',()=>{
 assert.match(app,/APP_VERSION = 84/);assert.equal(JSON.parse(read('version.json')).version,84);
 assert.match(read('index.html'),/app\.js\?v=84/);assert.match(read('index.html'),/MY=84/);
 assert.match(read('service-worker.js'),/vm-v84/);
});
