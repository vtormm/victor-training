import fs from 'node:fs';import assert from 'node:assert';
const app=fs.readFileSync('app.js','utf8');
assert(app.includes('APP_VERSION = 99'));
assert(app.includes('const effectiveCfg=')&&app.includes('circuitPlayer(d, ex, s, cfg)'));
assert(app.includes("id=\"tplcfg\"")&&app.includes('withCfg(cleanTitle(t)'));
assert(app.includes('isHiitTitle')&&app.includes("track_mode==='time'"));
console.log('v99 ok');
