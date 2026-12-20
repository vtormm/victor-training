// Pruebas con mocks de las funciones puras v74, extraídas del app.js real.
// Ejecutar: node --test tests/v74.test.mjs   (sin red, sin Supabase, sin datos reales)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const block = src.split('// v74-helpers-start')[1].split('\n').slice(1).join('\n').split('// v74-helpers-end')[0];
const H = new Function(block + `; return {v74Monday,v74AddDays,v74ProgExercise,v74PlanWeeks,v74Compliance,v74Trend,v74SetsByMuscle,v74EncodeCheckin,v74DecodeCheckin,v74ParseComments,v74StripComments,v74ParseReplies,v74ReminderDue,v74BuildCsv,v74PrsInWeek,v74WeightSeries};`)();

const ex = (over = {}) => ({ exercise_id: 'e1', exercise_order: 1, sets: 3, reps_min: 8, reps_max: 10, rir_min: 1, rir_max: 2, trainer_notes: 'Técnica primero', track_mode: 'reps', duration_target: null, variant: 'barra', exercises: { name: 'Press banca' }, ...over });
const week = (n, start, days) => ({ week_number: n, week_start: start, workout_days: days });
const day = (name, exs = [ex()]) => ({ day_name: name, title: 'Empuje', day_order: 1, workout_exercises: exs });

test('mesociclo: repetir semana con progresión +kg/+reps/+serie editable', () => {
  const plan = H.v74PlanWeeks([week(1, '2026-12-14', [day('Lunes')])],
    { weeks: 3, mode: 'repeat', start: '2026-12-23', addKg: 2.5, addReps: 1, addSets: 0, baseLoads: { e1: 60 } });
  assert.deepEqual(plan.map(p => p.week_start), ['2026-12-21', '2026-12-28', '2027-01-04']); // lunes
  const loads = plan.map(p => p.days[0].exercises[0].target_weight);
  assert.deepEqual(loads, [60, 62.5, 65]);
  assert.match(plan[2].days[0].exercises[0].trainer_notes, /\[\[VM-LOAD:65\]\]/);
  assert.deepEqual(plan.map(p => p.days[0].exercises[0].reps_max), [10, 11, 12]);
  const plan2 = H.v74PlanWeeks([week(1, '2026-12-14', [day('Lunes')])],
    { weeks: 2, mode: 'repeat', start: '2026-12-21', addKg: 0, addReps: 0, addSets: 1 });
  assert.deepEqual(plan2.map(p => p.days[0].exercises[0].sets), [3, 4]);
});

test('copiar a otro cliente: secuencia de semanas y +kg sin carga base deja nota', () => {
  const srcW = [week(1, '2026-12-14', [day('Lunes')]), week(2, '2026-12-21', [day('Martes')])];
  const plan = H.v74PlanWeeks(srcW, { weeks: 3, mode: 'sequence', start: '2027-01-04', addKg: 2, addReps: 0, addSets: 0 });
  assert.deepEqual(plan.map(p => p.source_week_number), [1, 2, 2]); // si faltan, repite la última
  assert.match(plan[1].days[0].exercises[0].trainer_notes, /\+2 kg respecto/);
  assert.equal(plan[1].days[0].exercises[0].target_weight, null);
});

test('cumplimiento esta semana: hechas, perdidas, RPE medio', () => {
  const wk = { week_start: '2026-12-14', workout_days: [{ id: 'd1', day_name: 'Lunes' }, { id: 'd2', day_name: 'Miércoles' }, { id: 'd3', day_name: 'Viernes' }] };
  const ses = [{ workout_day_id: 'd1', rpe: 7 }, { workout_day_id: 'd3', rpe: 9 }];
  const cp = H.v74Compliance(wk, ses, '2026-12-17'); // jueves: lunes y miércoles debidas
  assert.deepEqual([cp.done, cp.due, cp.missed, cp.pending], [2, 2, 1, 1]);
  assert.equal(cp.rpeAvg, 8);
  assert.equal(H.v74Compliance(null, [], '2026-12-17').planned, 0);
});

test('check-in: ida y vuelta del marcador compatible', () => {
  const c = { sleep: 4, energy: 3, discomfort: 'Leves', note: 'rodilla', weight_kg: 72.5 };
  const dec = H.v74DecodeCheckin(H.v74EncodeCheckin(c), '2026-12-14', 'cli1');
  assert.deepEqual(dec, { client_id: 'cli1', week_start: '2026-12-14', ...c });
  assert.equal(H.v74DecodeCheckin('movilidad', '2026-12-14', 'x'), null);
});

test('comentarios anclados y respuestas: marcadores compatibles', () => {
  const obs = 'Buena sesión\n[[VM-CMT|ex9|2026-12-20T10:00:00Z]] me molestó el hombro';
  assert.deepEqual(H.v74ParseComments(obs), [{ workout_exercise_id: 'ex9', created_at: '2026-12-20T10:00:00Z', body: 'me molestó el hombro', author_role: 'CLIENT' }]);
  assert.equal(H.v74StripComments(obs), 'Buena sesión');
  const rep = H.v74ParseReplies('nota\n[[VM-REPLY|ses1|ex9]] baja 5 kg la próxima');
  assert.deepEqual(rep, [{ session_id: 'ses1', workout_exercise_id: 'ex9', body: 'baja 5 kg la próxima', author_role: 'TRAINER' }]);
});

test('progreso: tendencia 4/12 semanas y series por músculo', () => {
  const pts = [{ d: '2026-09-28', w: 50, r: 8 }, { d: '2026-11-23', w: 55, r: 8 }, { d: '2026-12-21', w: 60, r: 8 }];
  assert.deepEqual(H.v74Trend(pts, 4, '2026-12-21'), { pct: 9.1, diff: 5, from: 55, to: 60 });
  assert.equal(H.v74Trend(pts, 12, '2026-12-21').diff, 10);
  assert.equal(H.v74Trend([{ d: '2026-12-21', w: 60 }], 4, '2026-12-21'), null);
  const by = H.v74SetsByMuscle([
    { d: '2026-12-15', mg: 'Pecho', type: 'normal' }, { d: '2026-12-15', mg: 'Pecho', type: 'calentamiento' },
    { d: '2026-12-16', mg: 'Espalda', type: 'fallo' }, { d: '2026-12-08', mg: 'Pecho', type: 'normal' }], '2026-12-14');
  assert.deepEqual(by, { Pecho: 1, Espalda: 1 });
});

test('resumen semanal: PR solo si supera lo anterior; peso corporal del check-in', () => {
  const logs = [
    { d: '2026-12-07', w: 60, r: 8, exercise_id: 'e1', name: 'Press banca' },
    { d: '2026-12-15', w: 62.5, r: 8, exercise_id: 'e1', name: 'Press banca' },
    { d: '2026-12-16', w: 40, r: 10, exercise_id: 'e2', name: 'Curl' }];
  const prs = H.v74PrsInWeek(logs, '2026-12-14');
  assert.equal(prs.length, 1); assert.equal(prs[0].name, 'Press banca');
  assert.deepEqual(H.v74WeightSeries([{ week_start: '2026-12-14', weight_kg: 72.5 }, { week_start: '2026-12-07', weight_kg: null }]),
    [{ d: '2026-12-14', w: 72.5, r: 0 }]);
});

test('recordatorio amable configurable y desactivable', () => {
  assert.deepEqual(H.v74ReminderDue('2026-12-14', '2026-12-20', 4), { days: 6, due: true });
  assert.equal(H.v74ReminderDue('2026-12-19', '2026-12-20', 4).due, false);
  assert.equal(H.v74ReminderDue('2026-12-01', '2026-12-20', 0), null); // desactivado
});

test('exportar CSV con comillas y separador de Excel', () => {
  const csv = H.v74BuildCsv([['fecha', 'observaciones'], ['20/12/2026', 'bien; "ok"']]);
  assert.equal(csv, 'fecha;observaciones\r\n20/12/2026;"bien; ""ok"""');
});

test('versiones v75 alineadas y SQL v74 pendiente versionado', () => {
  const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  assert.match(src, /APP_VERSION = 75/);
  assert.equal(JSON.parse(read('version.json')).version, 75);
  assert.match(read('index.html'), /app\.js\?v=75/);
  assert.match(read('index.html'), /style\.css\?v=75/);
  assert.match(read('index.html'), /MY=75/);
  assert.match(read('service-worker.js'), /vm-v75/);
  assert.match(read('service-worker.js'), /app\.js\?v=75/);
  const sql = read('supabase.sql');
  assert.match(sql, /v74 · CHECK-IN, COMENTARIOS/);
  assert.match(sql, /create table if not exists public\.weekly_checkins/);
  assert.match(sql, /create table if not exists public\.session_comments/);
  assert.match(sql, /PENDIENTE/);
});

test('sin teléfono personal hardcodeado en lo nuevo', () => {
  assert.doesNotMatch(src, /wa\.me\/\d/);
  assert.match(src, /api\.whatsapp\.com\/send\?text=/);
});
