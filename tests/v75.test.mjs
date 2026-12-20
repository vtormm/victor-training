// v75 · correcciones visuales tras verificación real v74 (sin red ni Supabase)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('style.css'), app = read('app.js');

test('carrusel: espaciadores flex, sin padding lateral que descentre Domingo', () => {
  assert.match(css, /\.car\{padding-inline:0;scroll-padding-inline:0\}/);
  assert.match(css, /\.car::before,\.car::after\{content:"";flex:0 0 max\(0px,calc\(\(100% - min\(86%,380px\)\)\/2 - 12px\)\)\}/);
  // Geometría: primera y última centradas en anchos de móvil y escritorio
  for (const W of [320, 360, 390, 430, 640]) {
    const card = Math.min(.86 * W, 380), gap = 12, spacer = Math.max(0, (W - card) / 2 - gap);
    const firstCenter = spacer + gap + card / 2;
    const total = 2 * spacer + 7 * card + 8 * gap;
    const lastCenterAtMaxScroll = spacer + gap + 6 * (card + gap) + card / 2 - (total - W);
    assert.ok(Math.abs(firstCenter - W / 2) < .01, `primera W=${W}`);
    assert.ok(Math.abs(lastCenterAtMaxScroll - W / 2) < .01, `última W=${W}`);
  }
});

test('volumen: tarjeta redondeada que gana a la regla oscura antigua', () => {
  assert.match(css, /:root\[data-mode="dark"\] \.card\.vol:not\(\.pend\):not\(\.done\)\{[^}]*border-radius:16px/);
});

test('tipo de serie seleccionado: contraste explícito claro y oscuro', () => {
  assert.match(css, /\.typepick button\.typebtn\.on\{background-color:#1f2937;[^}]*color:#fff/);
  assert.match(css, /:root\[data-mode="dark"\] \.typepick button\.typebtn\.on\{background-color:#f5f5f5;[^}]*color:#111/);
});

test('figura contenida: bloque, overflow y clipPath al viewBox', () => {
  assert.match(css, /\.bodywrap\{display:block;overflow:hidden;contain:paint\}/);
  assert.match(app, /<clipPath id="\$\{clipId\}"><rect x="\$\{vx\}"/);
  assert.match(app, /clip-path="url\(#\$\{clipId\}\)"/);
});

test('versiones v75 alineadas', () => {
  assert.match(app, /APP_VERSION = 75/);
  assert.equal(JSON.parse(read('version.json')).version, 75);
  assert.match(read('index.html'), /app\.js\?v=75/);
  assert.match(read('index.html'), /style\.css\?v=75/);
  assert.match(read('index.html'), /MY=75/);
  assert.match(read('service-worker.js'), /vm-v75/);
  assert.match(read('service-worker.js'), /app\.js\?v=75/);
});
