import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8'), css=fs.readFileSync(new URL('../style.css',import.meta.url),'utf8');
test('v86 sin selector tipo ni discos, tipo guardado intacto',()=>{assert.ok(!app.includes('data-settype="${x.id}'));assert.ok(!app.includes('>Discos por lado</button>'));assert.ok(app.includes('name="ty_${x.id}_${n}" value="${lgType(x, n)}"'));assert.ok(app.includes("encodeVariant(baseVar, ty"))});
test('v86 serie hecha inequívoca',()=>{assert.ok(app.includes('sumbadge'));assert.ok(css.includes('.setrow.done .sumbadge'));assert.ok(css.includes('inset 6px 0 0 #16a34a'))});
test('v86 ayudas de colores',()=>{['act-info','act-video','act-last'].forEach(c=>assert.ok(app.includes(c)&&css.includes('.'+c)))});
test('v86 semana separada a ancho completo',()=>{assert.ok(css.includes('grid-template-areas:"days days days"'));assert.ok(css.includes('.wdays{grid-area:days;display:flex;gap:12px}'))});
