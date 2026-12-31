// v122 auditoría completa: causa raíz animación, toast pago, enlaces poses, contraste/tap
import fs from 'node:fs'; import assert from 'node:assert';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../style.css',import.meta.url),'utf8');
const idx=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sw=fs.readFileSync(new URL('../service-worker.js',import.meta.url),'utf8');
assert.match(app,/APP_VERSION = 12[2345]/);
assert.ok(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8')).version>=122);
assert.ok(/app\.js\?v=12[2345]/.test(idx)&&/var MY=12[2345]/.test(idx)&&/vm-v12[2345]/.test(sw),'versión coherente');
// Sin fill forwards: transform permanente tapaba restbar fixed y menús
assert.ok(!css.includes('animation:v107in .28s ease both'),'sin both en main>*');
assert.ok(css.includes('animation:v107in .28s ease backwards'));
// Toast pago parcial en euros, no céntimos
assert.ok(app.includes('quedan ${eur(left/100)}'),'toast parcial /100');
// Cuota pausada sin aviso
assert.ok(app.includes('sin aviso mientras esté pausada'));
// Enlaces específicos antes que genéricos
const lib=app.slice(app.indexOf('LIB_POSE_MAP'));
assert.ok(lib.indexOf('zancada con salto')<lib.indexOf("[/zancadas?/"),'zancada salto antes que genérica');
assert.ok(lib.includes('abdominales contra'),'contra pared enlazada');
const pose=app.slice(app.indexOf('POSE_MAP'),app.indexOf('LIB_POSE_MAP'));
assert.ok(pose.indexOf('abdominales inferiores')<pose.indexOf('[/abdominales/i'),'inferiores antes que genérico circuito');
assert.ok(pose.indexOf('flexiones diamante')<pose.indexOf('[/flexi|push'),'diamante antes que genérico circuito');
// Tap targets / contraste v122
assert.ok(css.includes('.stepper .doseval{min-height:44px'),'doseval 44');
assert.ok(css.includes('.avedit{width:40px!important'),'avedit 40');
assert.ok(css.includes('background:#166534!important'),'verde contraste');
console.log('v122 ok · auditoría: animación, pago, poses, contraste/tap');
