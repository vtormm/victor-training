import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../style.css',import.meta.url),'utf8');
test('v94 revisión completa',()=>{
 assert.match(css,/#app>\.hero\.pf\{background:transparent!important;color:var\(--onpage\)!important/);
 assert.match(css,/\.wp\.on\{background:var\(--accent-fill\)!important;color:var\(--onpage\)!important/);
 assert.match(css,/\.wf\.tr\{background:var\(--accent-fill\)!important;color:var\(--onpage\)!important/);
 assert.match(css,/\.dcard \.exd small\{flex:1 1 150px/);
 assert.match(css,/\.card \.fmtbar>button\[data-fmt\]\{background:var\(--inset\)!important;color:var\(--oncard\)!important/);
 assert.match(css,/\.card \.dmenu-list>button\[data-a\]\{background:transparent!important;color:var\(--oncard\)!important/);
 assert.match(app,/nPart=payRows\.filter\(x=>x\.pd>0&&x\.pd<x\.e\)/);
 assert.match(app,/Sin semana asignada/);
 assert.match(app,/APP_VERSION = 94/);
 assert.equal(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url))).version,94);
});
