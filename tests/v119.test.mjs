// v119: revisión visual móvil (local, pendiente de aprobación)
import fs from 'node:fs'; import assert from 'node:assert';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const idx=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sw=fs.readFileSync(new URL('../service-worker.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../style.css',import.meta.url),'utf8');
assert.match(app,/APP_VERSION = 1(16|17|18|19|20|21|22|23|24|25|26)/);
assert.ok([119,120,121,122,123,124,125,126].includes(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8')).version));
assert.ok(/app\.js\?v=1(19|20|21|22|23|24|25|26)/.test(idx)&&/var MY=1(19|20|21|22|23|24|25|26)/.test(idx),'index v119+');
assert.ok(/vm-v1(19|20|21|22|23|24|25|26)/.test(sw)&&/app\.js\?v=1(19|20|21|22|23|24|25|26)/.test(sw),'sw v119+');
// circuito: pose de biblioteca como respaldo (elíptica, crunch en máquina…)
assert.ok(app.includes('poseFor(name) || libPoseFor(name)'),'fallback pose circuito');
// «crunch» ya no casa con correr por contener «run»
assert.ok(app.includes(String.raw`correr|carrera|\brun\b`),'run con límite de palabra');
// Pagos a 360px sin desborde y filas que envuelven en móvil estrecho
assert.ok(css.includes('.paymonth{grid-template-columns:auto 1fr auto'),'paymonth 360');
assert.ok(css.includes('excard.open>.matwrap{display:flex!important;flex-wrap:wrap'),'material envuelve');
assert.ok(css.includes('.exfull .exm{flex:1 1 150px'),'título ejercicio no se estruja');
assert.ok(css.includes('.stepper button{min-width:40px;min-height:40px}'),'steppers táctiles');
console.log('v119 ok · revisión móvil: pagos 360, poses circuito, títulos y táctil');
// splash premium: avatar peso muerto incrustado, sin depender de poses.js
assert.ok(idx.includes('sp-pose sp-down')&&idx.includes('sp-pose sp-up'),'splash poses');
assert.equal((idx.match(/data:image\/webp;base64,/g)||[]).length,2,'splash 2 webp incrustados');
assert.ok(idx.includes('Tu salud no se negocia')&&idx.includes('sp-badge'),'splash frase y VM');
assert.ok(css.includes('@keyframes spdown')&&css.includes('@keyframes spup'),'splash avatar en bucle');
assert.ok(css.includes('prefers-reduced-motion:reduce')&&css.includes('.sp-up{opacity:1}'),'splash reduced motion');
// splash claro azul + oscuro profundo + disco 5 kg rodando, sin placas laterales
const splashCss=css.slice(css.indexOf('/* v119/v120 · pantalla de carga premium'),css.indexOf('@media (max-height:760px)'));
assert.ok(splashCss.includes(':root[data-mode="dark"] #splash'),'splash variante oscura');
assert.ok(!splashCss.includes('var(--p'),'splash sin variables de tema de color');
assert.ok(idx.includes('sp-disc')&&idx.includes('5&nbsp;kg')&&!idx.includes('sp-plate'),'disco 5 kg sin placas');
assert.ok(css.includes('left:calc((100% - 46px) * var(--sp-p,4) / 100)'),'disco por % de carga (v120)');
assert.ok(css.includes('.sp-disc{transform:none!important}'),'disco sin giro en reduced-motion, posición por %');
// v3: nueva pose abajo generada desde la de arriba (mismo perfil), sin V en ninguna pose
// biblioteca: nueva pose peso-muerto-abajo en poses.js (105 claves) y en poses/
const posesJs=fs.readFileSync(new URL('../poses.js',import.meta.url),'utf8');
assert.equal((posesJs.match(/"data:image\/webp;base64,/g)||[]).length,105,'poses.js 105 claves');
assert.ok(posesJs.includes('"peso-muerto-abajo": "data:image/webp;base64,'),'pose nueva en poses.js');
assert.ok(fs.statSync(new URL('../poses/peso-muerto-abajo.webp',import.meta.url)).size>10000,'pose nueva en poses/');
console.log('v119 splash ok · claro/oscuro, disco 5 kg rodando, poses sin V, pose nueva en biblioteca');
