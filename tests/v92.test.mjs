import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../style.css',import.meta.url),'utf8');
test('v92 contraste editor y perfil',()=>{
 assert.match(css,/\.fmtbar button\{background:var\(--inset\)!important;color:var\(--oncard\)!important/);
 assert.match(css,/\.pfcard \.segtabbtn\{color:var\(--oncard\)!important/);
 assert.match(css,/\.pfcard \.segtabbtn\.on\{background:var\(--accent-fill\)!important;color:var\(--onpage\)!important/);
 assert.match(app,/APP_VERSION = 92/);
});
