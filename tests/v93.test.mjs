import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../style.css',import.meta.url),'utf8');
test('v93 segmentados contraste de raíz',()=>{
 assert.match(css,/\.card button:not\(\.ghost\):not\(\.segtabbtn\):not\(\.prevuse\)/);
 assert.match(css,/\.card \.segtab>button\.segtabbtn:not\(\.on\)[^}]*color:var\(--oncard\)!important/);
 assert.match(css,/\.card \.segtab>button\.segtabbtn\.on[^}]*background:var\(--accent-fill\)!important;color:var\(--onpage\)!important/);
 assert.match(css,/\.clienttabs>a:not\(\.on\)[^}]*color:var\(--mutedcard\)!important/);
 assert.match(css,/\.seg2 label\{background:var\(--inset\)!important;color:var\(--oncard\)!important/);
 assert.match(css,/button\.prevuse\{background:var\(--inset\)!important;color:var\(--accent-text\)!important/);
 assert.match(app,/APP_VERSION = 94/);
 assert.equal(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url))).version,94);
});
