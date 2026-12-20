// v76 · Ejercicios minimalista, sin selección, pulsación marcada
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('style.css'), app = read('app.js');
test('gráfica sin etiquetas solapadas: solo inicio, PR y último', () => {
  assert.match(app, /labI = \[\.\.\.new Set\(\[0, bestI, pts\.length - 1\]\)\]/);
  assert.doesNotMatch(app, /pts\.length <= 8 \? `<text/);
});
test('resumen en bloques e historial alineado, sin 0 kg confuso', () => {
  assert.match(app, /class="exstats"/); assert.match(app, /Desde el inicio/);
  assert.match(app, /class="exhrow"/); assert.match(app, /exsum-main/);
});
test('texto no seleccionable salvo campos y copiables', () => {
  assert.match(css, /body\{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none\}/);
  assert.match(css, /input,textarea,select,\[contenteditable="true"\],\.allow-select,\.copyable\{-webkit-user-select:text/);
});
test('pulsación marcada y reduced-motion sin escala', () => {
  assert.match(css, /transform:scale\(\.94\);filter:brightness\(\.82\)/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)[\s\S]*\.mgchip:active,\.vchip:active\{transform:none\}/);
});
test('versiones alineadas (v76 o posterior)', () => {
  const v = JSON.parse(read('version.json')).version;
  assert.ok(v >= 76);
  assert.match(app, new RegExp('APP_VERSION = ' + v));
  assert.match(read('index.html'), new RegExp('app\\.js\\?v=' + v));
  assert.match(read('index.html'), new RegExp('MY=' + v));
  assert.match(read('service-worker.js'), new RegExp('vm-v' + v));
});
