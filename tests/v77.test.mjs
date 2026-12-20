// v77 · Historial minimalista: tarjetas redondeadas separadas, sin cuadrado
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('style.css'), app = read('app.js');
test('historial con lista y tarjetas propias, jerarquía sesión/fecha', () => {
  assert.match(app, /class="histlist"/);
  assert.match(app, /class="card link histcard"/);
  assert.match(app, /class="histmain"/);
  assert.match(app, /cleanTitle\(x\.workout_days\)/);
  assert.match(app, /class="card histex"/);
  assert.match(app, /class="set histset"/);
});
test('tarjetas redondeadas separadas ganan a la fila cuadrada v70, claro y oscuro', () => {
  assert.match(css, /\.histlist\{display:flex;flex-direction:column;gap:10px\}/);
  assert.match(css, /a\.card\.link\.histcard,:root\[data-mode="dark"\] a\.card\.link\.histcard:not\(\.pend\):not\(\.done\)\{[^}]*border-radius:16px/);
  assert.match(css, /\.card\.histexport,:root\[data-mode="dark"\] \.card\.histexport/);
  // la regla cuadrada antigua sigue existiendo pero la v77 va después
  assert.ok(css.lastIndexOf('a.card.link.histcard') > css.lastIndexOf('.card.link{background:transparent'));
});
test('versiones v85 alineadas', () => {
  assert.match(app, /APP_VERSION = 85/);
  assert.equal(JSON.parse(read('version.json')).version, 85);
  assert.match(read('index.html'), /app\.js\?v=85/);
  assert.match(read('index.html'), /MY=85/);
  assert.match(read('service-worker.js'), /vm-v85/);
});
