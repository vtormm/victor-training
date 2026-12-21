import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../style.css',import.meta.url),'utf8');
test('v90 sin check-in en UI cliente ni seguimiento',()=>{
 assert.doesNotMatch(app,/Cómo vas esta semana/);
 assert.doesNotMatch(app,/checkinCardHtml\(cks/);
 assert.doesNotMatch(app,/<small>Check-in<\/small>/);
 assert.doesNotMatch(app,/sin check-in/);
 assert.match(app,/fetchCheckins/); // datos históricos conservados
});
test('v90 contraste chrome y separadores',()=>{
 assert.match(css,/--chrome:/); assert.match(css,/header#top\{background:var\(--chrome\)!important/);
 assert.match(css,/nav\{background:var\(--chrome\)!important/);
 assert.match(css,/\.sechead\{border-top:1px solid var\(--separator\)!important/); assert.match(css,/--separator:color-mix\(in srgb,var\(--p3\)/); assert.match(css,/--chrome:color-mix\(in srgb,var\(--p1\)/); assert.doesNotMatch(css,/border-top:4px solid var\(--separator\)/);
 assert.match(css,/\.seghead b,\.segmetrics b/); assert.match(css,/--oncard:color-mix\(in srgb,var\(--p1\)/);
 assert.match(css,/\.rpe-dot,\.histcard \.rpe-dot\{background:var\(--rpebg/);
 assert.match(app,/--rpebg:\$\{rc\(x\.rpe \?\? 5\)\}/);
});
