// v78 · Perfil minimalista: tarjetas redondeadas separadas, sin cuadrado
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('style.css'), app = read('app.js');
test('perfil envuelto en lista con secciones y versión propias', () => {
  assert.match(app, /class="pflist"><div class="hero pf">/);
  assert.match(app, /class="muted pfversion">Versión \$\{APP_VERSION\} de la app<\/p><\/div>/);
  for (const t of ['Aspecto de la app','Figura de Ejercicios','Privacidad y tus datos','Salir'])
    assert.ok(app.includes(t), t);
});
test('tarjetas redondeadas separadas ganan a la fila cuadrada v70, claro y oscuro', () => {
  assert.match(css, /\.pflist\{display:flex;flex-direction:column;gap:12px\}/);
  assert.match(css, /\.pflist>\.card\.pfcard,:root\[data-mode="dark"\] \.pflist>\.card\.pfcard:not\(\.pend\):not\(\.done\)/);
  assert.match(css, /\.pflist>\.card\.tutcard/);
  assert.ok(css.lastIndexOf('.pflist>.card.pfcard') > css.lastIndexOf('.pfcard{background:transparent'));
});
test('círculos uniformes, selector y botones de al menos 44px', () => {
  assert.match(css, /\.pflist \.sw\{display:grid/);
  assert.match(css, /\.pflist \.swb\{width:52px;height:52px/);
  assert.match(css, /\.pflist \.segtabbtn\{[^}]*min-height:52px/);
  assert.match(css, /\.pflist \.pfbtn\{[^}]*min-height:56px/);
});
test('versiones v83 alineadas', () => {
  assert.match(app, /APP_VERSION = 83/);
  assert.equal(JSON.parse(read('version.json')).version, 83);
  assert.match(read('index.html'), /app\.js\?v=83/);
  assert.match(read('index.html'), /MY=83/);
  assert.match(read('service-worker.js'), /vm-v83/);
});
