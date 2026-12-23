import fs from 'node:fs';import assert from 'node:assert';
const app=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('style.css','utf8');
assert(app.includes('APP_VERSION = 102'),'version app');
assert(fs.readFileSync('version.json','utf8').includes('102'),'version.json');
assert(fs.readFileSync('index.html','utf8').includes('app.js?v=102'),'index cache bust');
assert(fs.readFileSync('service-worker.js','utf8').includes('vm-v102'),'sw cache');
// Tanda 1
for(const t of ['alertGroups','Copiar al lunes','Programar semana que viene','Editar semana actual','Editar actual','Copiar última al lunes','v102stats','v102more','toggleday','data-step','exnote','pdfshare'])assert(app.includes(t),'T1 falta '+t);
// Tanda 2
for(const t of ['data-batch','batchdose','batchmove','deleteExercises','Deshacer','ondragstart','onpointerdown','patternKey','applyPatternToWeek','Guardar como patrón','Aplicar patrón','manyModal','vm_ex_recent','vm_ex_fav','materialLabel','manymg','manymat'])assert(app.includes(t),'T2 falta '+t);
for(const t of ['.batchbar','.stepper','.alertrow','.daytoggle','.exnote','.manytabs'])assert(css.includes(t),'CSS falta '+t);
assert(app.includes('await deleteExercises([{d:d0,x:x0}])'),'borrar en semana usa deshacer, sin confirmación');
console.log('v102 ok');
