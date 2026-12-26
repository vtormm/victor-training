import fs from 'node:fs'; import assert from 'node:assert';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../style.css',import.meta.url),'utf8');
const sql=fs.readFileSync(new URL('../supabase.sql',import.meta.url),'utf8');
assert.match(app,/APP_VERSION = 113/);
assert.equal(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8')).version,113);
// plan puro: mismo día / libre / intercambio / bloqueado por completada
assert.match(app,/const moveDayPlan = \(days, doneSet, day, targetIdx\)/);
assert.match(app,/kind: 'same'/); assert.match(app,/kind: 'blocked'/);
assert.match(app,/kind: 'swap'/); assert.match(app,/kind: 'move'/);
// RPC + fallback entrenador + aviso claro cliente sin SQL
assert.match(app,/sb\.rpc\('move_day_in_week', \{ p_day: day\.id, p_target: targetName \}\)/);
assert.match(app,/VM-MOVE-SQL/);
assert.match(app,/me\.role !== 'TRAINER'\) throw new Error\('VM-MOVE-SQL'\)/);
assert.match(app,/from\('workout_days'\)\.update\(\{ day_name: targetName, day_order: targetIdx \+ 1 \}\)/);
// entradas cliente (tarjeta + pendientes) y entrenador (menú del día)
assert.ok((app.match(/data-moveday=/g)||[]).length>=2,'botones cliente');
assert.match(app,/data-a="moveday" data-d="\$\{d\.id\}">⇄ Mover de día/);
assert.match(app,/Mover de día \(ya completada\)/);
assert.match(app,/moveDayModal\(\{ day: d0, days: st\.days, doneSet: st\.doneSet/);
assert.match(app,/moveDayModal\(\{ day: d0, days, doneSet: dnSet/);
// modal claro: estados y no perder registros
for(const t of ['Mover sesión de día','Ya está aquí','Intercambiar con','Libre · descanso','No se pierde nada','ya está completada']) assert.ok(app.includes(t),t);
// CSS v113 y exclusión de la regla genérica de contraste
assert.match(css,/\.mvday\{/); assert.match(css,/:not\(\.mvday\):not\(\.mvbtn\):not\(\.psmv\)/);
// SQL: RPC segura, no mueve completadas, intercambio atómico, grant solo authenticated
assert.match(sql,/create or replace function public\.move_day_in_week\(p_day uuid, p_target text\)/);
assert.match(sql,/security definer set search_path=public/);
assert.match(sql,/auth\.uid\(\) is distinct from owner and not public\.is_trainer_of\(owner\)/);
assert.match(sql,/La sesión ya está completada y no se puede mover/);
assert.match(sql,/Ese día ya tiene una sesión completada/);
assert.match(sql,/return 'swapped'/); assert.match(sql,/return 'moved'/);
assert.match(sql,/grant execute on function public\.move_day_in_week\(uuid,text\) to authenticated/);
assert.match(sql,/revoke execute on function public\.move_day_in_week\(uuid,text\) from public, anon/);
console.log('v113 ok');

// --- v113 facilitadora: 1 inicio accionable, 2 propuestas, 3 cierre sin examen ---
assert.match(app,/const sessionEstimateMin = \(ex, cfg\)/);
assert.match(app,/const sessionMeta = \(d\)/);
assert.match(app,/≈\$\{sessionEstimateMin\(ex, cfg\)\} min/);
assert.match(app,/class="dcs dmeta">\$\{esc\(sessionMeta\(d\)\.txt\)\}/);
assert.ok(!app.includes('Hoy toca</') && !app.includes('>Entrenar hoy<'),'sin Hoy toca / Entrenar hoy');
assert.match(app,/class="homefacil"/);
// progreso semanal después del carrusel (Empezar visible sin scroll)
assert.ok(app.indexOf('id="car"') < app.indexOf('${wk3}`'),'wk3 tras carrusel');
// propuestas: objetivo/última, marcadas, excluidas hasta Hecha/editar
assert.match(app,/const proposalFor=\(x,n\)/);
assert.match(app,/data-proposed="1" data-auto="1"/);
assert.ok(app.includes('se guarda con Hecha'));
assert.match(app,/propuesta sin confirmar: no es un registro/);
assert.match(app,/i\.dataset\.proposed = '0'; i\.classList\.remove\('proposed'\)/);
assert.ok(!app.includes('data-useprev'),'sin botón Usar última');
// cierre: RPE opcional gym+circuito, sin confirmación parcial, chips
assert.equal((app.match(/¿Cómo te has sentido\? <span class="opt">\(opcional\)<\/span>/g)||[]).length,2);
assert.equal((app.match(/rpe = \+f\.get\('rpe'\) \|\| null/g)||[]).length,2);
assert.ok(!app.includes('Indica tu RPE') && !app.includes('Indica cómo te has sentido'),'RPE no obligatorio');
assert.ok(!app.includes('¿Finalizar igualmente?'),'sin confirmación por parcial');
assert.match(app,/puedes finalizar con lo hecho/);
assert.match(app,/const OBS_CHIPS = \['Todo bien', 'Me ha dolido', 'Material ocupado', 'Poco tiempo'\]/);
assert.match(css,/\.homefacil \.greet h2/); assert.match(css,/input\.proposed/); assert.match(css,/\.obschip\.on/);
assert.match(css,/:not\(\.obschip\)\{color:var\(--onpage\)!important\}/);
// SQL: RPE null permitido en RPC y tabla
assert.ok((sql.match(/p_rpe is not null and p_rpe not between 1 and 10/g)||[]).length>=2);
assert.ok(!sql.includes('check (not completed or (rpe is not null'),'sin check RPE obligatorio');
assert.match(sql,/RPE OPCIONAL \(PENDIENTE de ejecutar\)/);
console.log('v113 facilitadora ok');
