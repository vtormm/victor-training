import fs from 'node:fs';import assert from 'node:assert';
const app=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('style.css','utf8');
assert(app.includes('APP_VERSION = 103'),'version app');
assert(fs.readFileSync('version.json','utf8').includes('103'),'version.json');
assert(fs.readFileSync('index.html','utf8').includes('app.js?v=103'),'index cache bust');
assert(fs.readFileSync('index.html','utf8').includes('MY=103'),'index MY');
assert(fs.readFileSync('service-worker.js','utf8').includes('vm-v103'),'sw cache');
// Barra entrenador: Clientes/Hoy/Ejercicios/Bases/Pagos, sin Perfil abajo
assert(app.includes("[['', 'Clientes'], ['seg', 'Hoy'], ['ej', 'Ejercicios'], ['bases', 'Bases'], ['pagos', 'Pagos']]"),'barra entrenador v103');
assert(app.includes("[['', 'Inicio'], ['hist', 'Historial'], ['ej', 'Ejercicios'], ['perfil', 'Perfil']]"),'barra cliente intacta');
// Tanda 3 · Hoy (misma ruta #/seg)
for(const t of ['<h2>Hoy</h2>','Entrena hoy','Comentarios sin responder','Molestias','Sesiones perdidas','Pagos vencidos','Semanas que faltan','Resumen de la semana','Por cliente','Todo hecho por hoy','← Hoy','session_comments','v74ParseComments','VM-REPLY','trainer_payments','vm_payments_','data-copyweek','Copiar al lunes','Responder','Ver sesión','wa.me/','prevMon','RPE medio'])assert(app.includes(t),'T3 falta '+t);
assert(!app.includes('<h2>Seguimiento</h2>'),'Seguimiento sustituido por Hoy');
// Tanda 4 · biblioteca y bases rápidas
for(const t of ['id="exq"','Buscar ejercicio, músculo','★ Favoritos','Recientes','newex','+ Crear ejercicio','data-fav','id="baseq"','vm_base_fav','vm_base_recent','Usar en un cliente','useBaseModal','add_day_from_template','duplicateBase',' copia','tplcfgbox','Tipo de sesión:','data-usebase','data-dupbase','data-basefav'])assert(app.includes(t),'T4 falta '+t);
for(const t of ['.hoyrow','.hoyacts','.hoybadge','.libsearch','.minirow','.basecard2','.baseacts','details.newex','details.tplcfgbox'])assert(css.includes(t),'CSS falta '+t);
// Acciones de Hoy y bases con objetivo táctil >=44px
assert(css.includes('.hoyacts .btn,.hoyacts button{flex:1 1 120px;width:auto;min-height:44px'),'acciones Hoy >=44px');
assert(css.includes('.baseacts .btn,.baseacts button{flex:1 1 110px;width:auto;min-height:44px'),'acciones bases >=44px');
console.log('v103 ok');
