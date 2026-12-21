import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const app=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('style.css','utf8');
test('pase3 modal se desbloquea tras error o cancelación',()=>{assert.match(app,/const unlockForm/);assert.ok((app.match(/unlockForm\(ev\.target\)/g)||[]).length>=18)});
test('pase3 circuito ayuda atrás y saltar',()=>{assert.match(app,/id="cback"/);assert.match(app,/← Anterior/);assert.match(app,/chelp/);assert.match(app,/Volver al circuito/);assert.match(app,/step\.kind === 'work'[\s\S]{0,200}st\.rows = st\.rows\.filter/)});
test('pase3 sustituto actualiza ayuda',()=>{assert.match(app,/data-exhelp/);assert.match(app,/helpHtml\(a\.name/);assert.match(app,/description,video_url/ )});
test('pase3 pagos y orden y seguimiento',()=>{assert.match(app,/0\[1-9\]\|1\[0-2\]/);assert.match(app,/prevRows/);assert.match(app,/wdIdx\(a\.day_name\)/);assert.match(app,/Cargas recientes/);assert.match(css,/\.loadrow/)});
test('pase3 publica v88',()=>{assert.match(app,/APP_VERSION = 88/);assert.equal(JSON.parse(fs.readFileSync('version.json')).version,88)});
