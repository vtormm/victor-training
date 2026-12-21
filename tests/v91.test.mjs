import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../style.css',import.meta.url),'utf8');
test('v91 sesión limpia: ayudas discretas del tema, KG/REPS protagonistas',()=>{
 assert.match(css,/\.seswrap\.list \.exhelp \.actbtn/);
 assert.match(css,/:root\[data-mode="dark"\] \.seswrap\.list \.setactions \.act-video/);
 assert.match(css,/\.seswrap\.list \.setrow\.open \.setedit\{display:grid;grid-template-columns:1fr 1fr/);
 assert.match(css,/\.seswrap\.list \.setedit \.step input\{[^}]*background:var\(--inset\)!important/);
 assert.match(css,/\.finishbar\{position:static/);
});
test('v91 bugs: circuito, modal X, bases, ejercicios',()=>{
 assert.match(css,/\.circuit \.cbtns\{position:static;display:flex/);
 assert.match(css,/\.circuit \.cbtns #cdone/);
 assert.match(app,/window\.scrollTo\(0, 0\); \/\* v91/);
 assert.match(css,/\.mod>button\.modx\{[^}]*width:44px;height:44px/);
 assert.match(css,/#app>\.row\{flex-wrap:wrap/);
 assert.match(css,/\.card\.row\.it \.exm b,\.card\.row\.it \.exm \.desc\{color:var\(--oncard\)!important\}/);
 assert.match(app,/APP_VERSION = 92/);
});
