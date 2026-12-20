// Pruebas con mocks de las funciones puras v73, extraídas del app.js real.
// Ejecutar: node --test tests/v73.test.mjs   (sin red, sin Supabase, sin datos reales)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const block = src.split('// v73-helpers-start')[1].split('\n').slice(1).join('\n').split('// v73-helpers-end')[0];
// Mocks mínimos que el bloque necesita
const VARIANTS = { maquina: 'Máquina', barra: 'Barra', mancuerna: 'Peso libre', polea: 'Polea', libre: 'Sin material' };
const exRest = x => x.rest ?? 20;
const H = new Function('VARIANTS', 'exRest', block + '; return {SET_TYPES,parseVariant,encodeVariant,plateCalc,altDefined,altFromDesc,cleanDesc,materialOf,easyHard,circuitEstimate};')(VARIANTS, exRest);

test('calculadora de discos', () => {
  assert.deepEqual(H.plateCalc(60, 20), { plates: [20], rest: 0, exact: true });
  assert.deepEqual(H.plateCalc(102.5, 20).plates, [25, 15, 1.25]);
  assert.equal(H.plateCalc(61, 20).exact, false);
  assert.equal(H.plateCalc(15, 20), null);
});
test('tipo de serie y sustitución: ida y vuelta compatible', () => {
  assert.deepEqual(H.parseVariant('barra|fallo'), { base: 'barra', type: 'fallo', sub: '', subName: '' });
  assert.equal(H.encodeVariant('barra', 'calentamiento', 'abc-123', ''), 'barra|calentamiento|sub:abc-123');
  assert.equal(H.parseVariant(H.encodeVariant('', 'normal', '', 'Flexiones')).subName, 'Flexiones');
  assert.equal(H.parseVariant('mancuerna').type, 'normal'); // datos antiguos
  assert.equal(H.encodeVariant('polea', 'normal', '', ''), 'polea');
});
test('alternativas definidas y del entrenador', () => {
  assert.ok(H.altDefined('Press banca con barra').some(a => /mancuernas/i.test(a.name)));
  assert.deepEqual(H.altFromDesc('Texto [[VM-ALT:Flexiones|Press máquina]]').map(a => a.name), ['Flexiones', 'Press máquina']);
  assert.equal(H.cleanDesc('Texto [[VM-ALT:Flexiones]]'), 'Texto');
});
test('circuito: duración, material y fácil/difícil', () => {
  const ex = [
    { track_mode: 'time', duration_target: 40, rest: 20, exercises: { name: 'Sentadilla con banda' } },
    { track_mode: 'reps', reps_min: 8, reps_max: 12, rest: 20, exercises: { name: 'Flexiones' } }
  ];
  // ronda: 40 + 30 (10 reps x 3s) + 20 descanso = 90; 2 rondas + 60 entre rondas = 240
  assert.equal(H.circuitEstimate(ex, { rounds: 2, roundRest: 60 }), 240);
  assert.deepEqual(H.materialOf(ex[0]), ['Banda elástica']);
  assert.match(H.easyHard(ex[1])[0], /rodillas/);
});
test('versiones alineadas (v75)', () => {
  const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  assert.match(src, /APP_VERSION = 75/);
  assert.equal(JSON.parse(read('version.json')).version, 75);
  assert.match(read('index.html'), /app\.js\?v=75/);
  assert.match(read('index.html'), /style\.css\?v=75/);
  assert.match(read('index.html'), /MY=75/);
  assert.match(read('service-worker.js'), /vm-v75/);
  assert.match(read('service-worker.js'), /app\.js\?v=75/);
});
test('sin teléfono personal en el repo', () => {
  const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  for (const f of ['app.js', 'config.js', 'index.html', 'README.md']) assert.doesNotMatch(read(f), /645181229/, f);
});
