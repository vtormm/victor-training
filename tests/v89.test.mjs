import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const css=fs.readFileSync('style.css','utf8'),app=fs.readFileSync('app.js','utf8');
test('v90 contraste perfil pagos login',()=>{assert.match(css,/v89 · contraste/);assert.match(css,/\.pflist>\.hero\.pf h2\{color:#111827/);assert.match(css,/#app>\.muted/);assert.match(css,/\.auth>p\.c a/)});
test('versiones v90',()=>{assert.match(app,/APP_VERSION = 94/);assert.equal(JSON.parse(fs.readFileSync('version.json')).version,94);assert.match(fs.readFileSync('index.html','utf8'),/MY=94/);assert.match(fs.readFileSync('service-worker.js','utf8'),/vm-v94/)});
