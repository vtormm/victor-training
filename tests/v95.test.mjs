import assert from 'node:assert';import fs from 'node:fs';
const css=fs.readFileSync('style.css','utf8'),js=fs.readFileSync('app.js','utf8');
assert.match(css,/\.dcard \.ex,\.card>\.ex\{display:grid/);
assert.match(css,/\.mgchips\{flex-wrap:wrap/);
assert.match(js,/Destacados, los músculos/);assert.match(js,/APP_VERSION = 95/);
console.log('v95 ok');
