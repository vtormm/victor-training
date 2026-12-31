import fs from 'node:fs';
import assert from 'node:assert';

const app = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
const sql = fs.readFileSync(new URL('../supabase.sql', import.meta.url), 'utf8');
const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = fs.readFileSync(new URL('../service-worker.js', import.meta.url), 'utf8');
const migration = fs.readFileSync(new URL('../../migracion-v116-clientes.sql', import.meta.url), 'utf8');

assert.match(app, /APP_VERSION = 1(16|17|18|19|20|21|22|23|24|25|26)/);
assert.equal(JSON.parse(fs.readFileSync(new URL('../version.json', import.meta.url), 'utf8' )).version>=116,true);
assert.match(index, /style\.css\?v=1(16|17|18|19|20|21|22|23|24|25|26)/);
assert.match(index, /app\.js\?v=1(16|17|18|19|20|21|22|23|24|25|26)/);
assert.match(index, /var MY=1(16|17|18|19|20|21|22|23|24|25|26)/);
assert.match(sw, /vm-v1(16|17|18|19|20|21|22|23|24|25|26)/);
assert.match(sw, /app\.js\?v=1(16|17|18|19|20|21|22|23|24|25|26)/);

// Lógica pura de prioridad/orden/archivados extraída del código real.
const start = app.indexOf('const ORG_PRIORITY = {');
const end = app.indexOf('async function loadClientOrg()', start);
assert.ok(start > 0 && end > start, 'bloque organización');
const helpers = new Function(
  'displayName',
  app.slice(start, end) + '; return { ORG_PRIORITY, orgOf, orgSortClients, orgActiveClients, orgIsArchived };'
)(c => c.nombre);
const org = {
  folders: [{ id: 'f1', name: 'Online' }],
  clients: {
    a: { folder_id: 'f1', priority: 'baja', archived_at: null },
    b: { folder_id: null, priority: 'alta', archived_at: null },
    c: { folder_id: 'f1', priority: 'normal', archived_at: null },
    d: { folder_id: null, priority: 'alta', archived_at: '2026-12-28T10:00:00Z' }
  }
};
const clients = [
  { id: 'a', nombre: 'Anna' },
  { id: 'b', nombre: 'Bruno' },
  { id: 'c', nombre: 'Carla' },
  { id: 'd', nombre: 'Dani' }
];
assert.deepEqual(helpers.orgSortClients(clients, org).map(c => c.id), ['b', 'd', 'c', 'a']);
assert.deepEqual(helpers.orgActiveClients(clients, org).map(c => c.id), ['a', 'b', 'c']);
assert.deepEqual(helpers.orgActiveClients(clients, org, 'd').map(c => c.id), ['a', 'b', 'c', 'd']);
assert.equal(helpers.orgOf(org, 'missing').priority, 'normal');
assert.equal(helpers.orgIsArchived(org, 'd'), true);

// UI: carpetas propias, filtros, organizar, restaurar y elección al eliminar.
for (const text of [
  '+ Nueva carpeta', 'Gestionar carpetas', '★ Prioritarios', 'Sin carpeta', 'Archivados',
  'Organizar', 'Prioridad', 'Quitar de mi lista', 'Eliminar todos sus datos',
  'Escribe ELIMINAR para confirmar', 'Esto no tiene vuelta atrás',
  'Restaurar en mi lista', 'Eliminar definitivamente…',
  'Al eliminar una carpeta, sus clientes pasan a «Sin carpeta»'
]) assert.ok(app.includes(text), text);
assert.match(app, /input\.value !== 'ELIMINAR'/);
assert.match(app, /data-org-delete disabled/);
assert.match(app, /sb\.rpc\('delete_client_account', \{ p_client: client\.id, p_confirmation: input\.value \}\)/);
assert.match(app, /clearClientLocalData\(client\.id\)/);
assert.match(app, /pendingSync/);
assert.match(app, /se subirán solos/);
assert.match(app, /El borrado total necesita activar primero la actualización del servidor/);
assert.match(app, /const active = orgActiveClients\(cl, org\)/);
assert.match(app, /const cl = orgActiveClients\(clAll, org\)/);
assert.match(app, /const rows=allPayRows\.filter\(r=>feeMonthFirst\(r\.month\)===first&&cl\.some\(c=>c\.id===r\.client_id\)\)/);
assert.match(css, /\.orgfilters\{/);
assert.match(css, /\.orgchip\.on\{/);
assert.match(css, /\.orgpri button\.on\{/);
assert.match(css, /\.orgchoice\.dangerzone\{/);

// SQL: aditivo, RLS y RPC con validaciones en servidor.
for (const source of [sql, migration]) {
  assert.match(source, /create table if not exists public\.trainer_client_folders/);
  assert.match(source, /add column if not exists folder_id uuid references public\.trainer_client_folders\(id\) on delete set null/);
  assert.match(source, /add column if not exists priority text not null default 'normal'/);
  assert.match(source, /add column if not exists archived_at timestamptz/);
  assert.match(source, /create policy tcf_tr on public\.trainer_client_folders/);
  assert.match(source, /f\.trainer_id = auth\.uid\(\)/);
  assert.match(source, /create or replace function public\.delete_client_account\(p_client uuid, p_confirmation text\)/);
  assert.match(source, /p_confirmation is distinct from 'ELIMINAR'/);
  assert.match(source, /c\.role <> 'CLIENT' or c\.trainer_id is distinct from auth\.uid\(\)/);
  assert.match(source, /p_client = auth\.uid\(\)/);
  assert.match(source, /delete from public\.invitations where used_by = p_client/);
  assert.match(source, /delete from auth\.users where id = p_client/);
  assert.match(source, /revoke execute on function public\.delete_client_account\(uuid, text\) from public, anon/);
  assert.match(source, /grant execute on function public\.delete_client_account\(uuid, text\) to authenticated/);
}

// Cuota mensual: lógica pura extraída del código real.
const feeStart = app.indexOf('/* v116-cuota-helpers-start */');
const feeEnd = app.indexOf('/* v116-cuota-helpers-end */', feeStart);
assert.ok(feeStart > 0 && feeEnd > feeStart, 'bloque cuota');
const feeHelpers = new Function(
  'me', 'today', 'eurFmt', 'fd',
  app.slice(feeStart, feeEnd) + '; return { feeMonthFirst, feeAddMonths, feeDueDate, feeNormalizeConfig, feeNextDue, feeDerivedRow, feeEffectiveRow, feePendingSummary, feeConfigSummary, feeNoticeCopy };'
)(
  { id: 'me' },
  () => '2027-02-28',
  v => (+v).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' }),
  d => String(d).slice(0, 10)
);
assert.equal(feeHelpers.feeDueDate('2027-02-01', 31), '2027-02-28');
assert.equal(feeHelpers.feeDueDate('2028-02-01', 31), '2028-02-29');
assert.equal(feeHelpers.feeDueDate('2027-04-01', 31), '2027-04-30');
assert.equal(feeHelpers.feeAddMonths('2026-12-01', 1), '2027-01-01');
const feeCfg = feeHelpers.feeNormalizeConfig({
  id: 'cfg1', trainer_id: 'me', client_id: 'c1', amount_cents: 8000, due_day: 31,
  start_month: '2027-01-01', next_month: '2027-01-01', active: true, notify_client: true
}, 'c1');
assert.equal(feeHelpers.feeNextDue({ ...feeCfg, start_month: '2027-04-01' }, '2027-02-28'), '2027-04-30');
assert.equal(feeHelpers.feeNextDue(feeCfg, '2027-02-28', [
  { month: '2027-02-01', expected_cents: 8000, paid_cents: 8000, due_date: '2027-02-28' }
]), '2027-03-31');
assert.equal(feeHelpers.feePendingSummary({ ...feeCfg, start_month: '2027-04-01' }, [], '2027-02-28'), null);
const feePartial = feeHelpers.feePendingSummary(feeCfg, [
  { month: '2027-01-01', expected_cents: 8000, paid_cents: 3000, due_date: '2027-01-31', client_reported_at: null },
  { month: '2027-02-01', expected_cents: 8000, paid_cents: 0, due_date: '2027-02-28', client_reported_at: null }
], '2027-02-28');
assert.equal(feePartial.oldest.month, '2027-01-01');
assert.equal(feePartial.count, 2);
assert.equal(feePartial.total_cents, 13000);
assert.equal(feePartial.reported, false);
const feeReported = feeHelpers.feePendingSummary({ ...feeCfg, start_month: '2027-02-01' }, [
  { month: '2027-02-01', expected_cents: 8000, paid_cents: 3000, due_date: '2027-02-28', client_reported_at: '2027-02-28T10:00:00Z' }
], '2027-02-28');
assert.equal(feeReported.reported, true);
assert.equal(feeHelpers.feePendingSummary({ ...feeCfg, start_month: '2027-02-01' }, [
  { month: '2027-02-01', expected_cents: 8000, paid_cents: 8000, due_date: '2027-02-28' }
], '2027-02-28'), null);
assert.equal(feeHelpers.feePendingSummary(feeCfg, [], '2027-02-28', true), null);
assert.match(feeHelpers.feeConfigSummary({ ...feeCfg, start_month: '2027-02-01' }, '2027-02-01'), /Cuota 80,00\s€\/mes · día 31 · próximo vencimiento 2027-02-28 · aviso al cliente sí/);
assert.match(feeHelpers.feeNoticeCopy({
  month: '2027-02-01', expected_cents: 8000, paid_cents: 0, pending_cents: 8000,
  due_date: '2027-02-28', pending_months: 1, total_pending_cents: 8000
}, '2027-02-28').body, /Nuevo mes, nueva etapa\. Toca renovar tu cuota de 80,00\s€/);
assert.match(feeHelpers.feeNoticeCopy({
  month: '2027-01-01', expected_cents: 8000, paid_cents: 3000, pending_cents: 5000,
  due_date: '2027-01-31', pending_months: 2, total_pending_cents: 13000
}, '2027-02-28').body, /Te quedan 50,00\s€.*2 cuotas pendientes/);
assert.match(feeHelpers.feeNoticeCopy({
  month: '2027-02-01', expected_cents: 8000, paid_cents: 0, pending_cents: 8000,
  due_date: '2027-02-28', client_reported_at: '2027-02-28T10:00:00Z',
  pending_months: 1, total_pending_cents: 8000
}, '2027-02-28').title, /Aviso enviado/);

// UI cuota: configuración, aviso cliente, confirmación y degradación honesta.
for (const text of [
  'Cuota mensual', 'Configurar cuota', 'Avisar al cliente', 'Ya he pagado',
  'Dice que ha pagado · pendiente de confirmar', 'Confirmar pago',
  'Nuevo mes, nueva etapa. Toca renovar tu cuota',
  'El aviso todavía no llega al cliente hasta activar la actualización del servidor',
  'no es una notificación push', 'Sin cuota mensual configurada',
  'próximo vencimiento', 'Cuota vence hoy'
]) assert.ok(app.includes(text), text);
assert.match(app, /sb\.rpc\('ensure_recurring_fee_payments'\)/);
assert.match(app, /sb\.rpc\('get_my_fee_notice'\)/);
assert.match(app, /sb\.rpc\('report_my_fee_payment', \{ p_month: feeMonthFirst\(n\.month\) \}\)/);
assert.match(app, /client_reported_at:null/);
assert.match(app, /fee_config_id:null/);
assert.match(css, /\.payfee\{/);
assert.match(css, /\.feenotice\{/);
assert.match(css, /\.feereported\{/);
assert.match(css, /\.tag\.pay-por-confirmar\{/);

// SQL cuota: tabla privada, generación sin pisar manuales y RPCs seguras.
for (const source of [sql, migration]) {
  assert.match(source, /create table if not exists public\.trainer_client_fee_configs/);
  assert.match(source, /client_id uuid not null references public\.profiles\(id\) on delete cascade/);
  assert.match(source, /create policy tffc_tr on public\.trainer_client_fee_configs/);
  assert.match(source, /add column if not exists client_reported_at timestamptz/);
  assert.match(source, /add column if not exists fee_config_id uuid references public\.trainer_client_fee_configs\(id\) on delete set null/);
  assert.match(source, /create or replace function public\.ensure_fee_payments_for_client\(p_client uuid\)/);
  assert.match(source, /on conflict \(trainer_id, client_id, month\) do nothing/);
  assert.match(source, /least\(cfg\.due_day, extract\(day from \(m \+ interval '1 month - 1 day'\)\)::int\)/);
  assert.match(source, /create or replace function public\.ensure_recurring_fee_payments\(p_client uuid default null\)/);
  assert.match(source, /create or replace function public\.get_my_fee_notice\(\)/);
  assert.match(source, /create or replace function public\.report_my_fee_payment\(p_month date\)/);
  assert.match(source, /cfg\.active\s+and cfg\.notify_client/);
  assert.match(source, /tcp\.archived_at is not null/);
  assert.match(source, /set client_reported_at = now\(\)/);
  assert.match(source, /security definer\s+set search_path = public/);
  assert.match(source, /revoke execute on function public\.get_my_fee_notice\(\) from public, anon/);
  assert.match(source, /grant execute on function public\.get_my_fee_notice\(\) to authenticated/);
  assert.match(source, /revoke execute on function public\.report_my_fee_payment\(date\) from public, anon/);
  assert.match(source, /grant execute on function public\.report_my_fee_payment\(date\) to authenticated/);
  assert.match(source, /revoke execute on function public\.ensure_fee_payments_for_client\(uuid\) from public, anon, authenticated/);
  assert.doesNotMatch(source, /grant select[^;]*trainer_client_fee_configs[^;]*to anon/);
}

// Bases de semana: helpers reales, UI y SQL/RLS/RPC.
const weekStart = app.indexOf('/* v116-weekbase-helpers-start */');
const weekEnd = app.indexOf('/* v116-weekbase-helpers-end */', weekStart);
assert.ok(weekStart > 0 && weekEnd > weekStart, 'bloque bases de semana');
const weekHelpers = new Function(
  'DAY_NAMES', 'normTxt', 'cleanTitle', 'dayCfg',
  app.slice(weekStart, weekEnd) +
  '; return { weekTplCleanName, weekExSnapshot, weekTplNormalizeDays, weekTplNormalize, weekTplStats, weekTplSnapshotFromDays, weekTplApplyPlan };'
)(
  ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'],
  v => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
  d => String(d?.title ?? d?.name ?? '').replace(/\s*\[\[VM-CIRCUIT:\{.*?\}\]\]\s*$/, '').trim(),
  d => {
    const m = String(d?.title || '').match(/\[\[VM-CIRCUIT:(\{.*?\})\]\]/);
    if (!m) return null;
    const c = JSON.parse(m[1]);
    return c.type === 'circuit' ? c : null;
  }
);
assert.equal(weekHelpers.weekTplCleanName('  Rocío   Semana 1 ', []), 'Rocío Semana 1');
assert.throws(() => weekHelpers.weekTplCleanName('Rocío · Semana 1', [{ id: 'a', name: 'Rocio · Semana 1' }]), /Ya tienes/);
const weekSnapshot = weekHelpers.weekTplSnapshotFromDays([
  { day_name: 'Lunes', day_order: 1, title: 'Tren superior [[VM-CIRCUIT:{"type":"circuit","kind":"hiit","rounds":3,"roundRest":60}]]',
    workout_exercises: [{ exercise_id: 'e1', exercise_order: 2, sets: 3, reps_min: 12, reps_max: 15, rir_min: 3, rir_max: 4,
      trainer_notes: 'Suave', track_mode: 'reps', duration_target: null, variant: null, target_weight: 40, rest_seconds: 90,
      exercises: { name: 'Jalón al pecho', category: 'superior-posterior' } }] },
  { day_name: 'Lunes', day_order: 2, title: 'Extra', workout_exercises: [
    { exercise_id: 'e2', exercise_order: 1, sets: 1, reps_min: 1, reps_max: 1, rir_min: 0, rir_max: 0,
      trainer_notes: null, track_mode: 'time', duration_target: 600, variant: null, exercises: { name: 'Elíptica' } }] }
]);
assert.equal(weekSnapshot.length, 7);
assert.equal(weekSnapshot[0].title, 'Tren superior');
assert.equal(weekSnapshot[0].session_type, 'circuit');
assert.equal(weekSnapshot[0].exercises.length, 2);
assert.match(weekSnapshot[0].exercises[0].trainer_notes, /\[\[VM-LOAD:40\]\]/);
assert.match(weekSnapshot[0].exercises[0].trainer_notes, /\[\[VM-REST:90\]\]/);
assert.equal(weekSnapshot[1].title, '');
assert.deepEqual(weekHelpers.weekTplStats({ days: weekSnapshot }), { training: 1, rest: 6, exercises: 2 });
assert.equal(weekHelpers.weekTplApplyPlan([], '2027-01-11').kind, 'create');
assert.equal(weekHelpers.weekTplApplyPlan([{ id: 'w', week_start: '2027-01-11', workout_days: [] }], '2027-01-11').kind, 'reuse-empty');
assert.equal(weekHelpers.weekTplApplyPlan([{ id: 'w', week_start: '2027-01-11', workout_days: [{ id: 'd' }] }], '2027-01-11').kind, 'clash');
for (const text of [
  'Sesiones', 'Semanas', '+ Nueva semana', 'Guardar como base de semana',
  'Usar semana en un cliente', 'Crear semana completa',
  'Esa semana ya tiene días programados. Elige otro lunes para no pisarla.',
  'Bases de semana guardadas solo en este móvil hasta activar la actualización del servidor',
  'Cambiar esta base no toca semanas ya asignadas',
  'Si lo dejas en descanso, se quitarán también sus ejercicios de esta base'
]) assert.ok(app.includes(text), text);
assert.match(app, /sb\.rpc\('apply_week_template',\{p_template:t\.id,p_client:cid,p_week_start:start\}\)/);
assert.match(app, /weekTplApplyPlan\(weeks,start\)/);
assert.match(app, /data-basetab="sesiones"/);
assert.match(app, /data-basetab="semanas"/);
assert.match(css, /\.basestabs\{/);
assert.match(css, /\.weekdays\{/);
assert.match(css, /\.weekbaseday\{/);
for (const source of [sql, migration]) {
  assert.match(source, /create table if not exists public\.week_templates\(/);
  assert.match(source, /create table if not exists public\.week_template_days\(/);
  assert.match(source, /create table if not exists public\.week_template_exercises\(/);
  assert.match(source, /week_template_id uuid not null references public\.week_templates\(id\) on delete cascade/);
  assert.match(source, /week_template_day_id uuid not null references public\.week_template_days\(id\) on delete cascade/);
  assert.match(source, /exercise_id uuid not null references public\.exercises\(id\) on delete restrict/);
  assert.match(source, /unique\(week_template_id, day_name\)/);
  assert.match(source, /create policy wt_tr on public\.week_templates/);
  assert.match(source, /create policy wtd_tr on public\.week_template_days/);
  assert.match(source, /create policy wte_tr on public\.week_template_exercises/);
  assert.match(source, /wt\.trainer_id = auth\.uid\(\)/);
  assert.match(source, /e\.trainer_id = auth\.uid\(\)/);
  assert.match(source, /create or replace function public\.apply_week_template\(/);
  assert.match(source, /extract\(isodow from p_week_start\) <> 1/);
  assert.match(source, /client_profile\.role <> 'CLIENT'/);
  assert.match(source, /client_profile\.trainer_id is distinct from auth\.uid\(\)/);
  assert.match(source, /tcp\.archived_at is not null/);
  assert.match(source, /Ya existe una semana con días programados en esa fecha/);
  assert.match(source, /insert into public\.workout_weeks\(client_id, week_number, week_start\)/);
  assert.match(source, /insert into public\.workout_days\(week_id, day_name, title, day_order\)/);
  assert.match(source, /insert into public\.workout_exercises\(/);
  assert.match(source, /revoke execute on function public\.apply_week_template\(uuid, uuid, date\) from public, anon/);
  assert.match(source, /grant execute on function public\.apply_week_template\(uuid, uuid, date\) to authenticated/);
  assert.doesNotMatch(source, /grant [^;]*week_templates[^;]*to anon/);
}


console.log('v116 ok');
