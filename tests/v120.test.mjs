// v120: disco de carga por hitos reales (local, pendiente de aprobación)
import fs from 'node:fs'; import assert from 'node:assert';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const idx=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sw=fs.readFileSync(new URL('../service-worker.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../style.css',import.meta.url),'utf8');
assert.match(app,/APP_VERSION = 1(20|21|22|23|24|25|26)/);
assert.ok(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8')).version>=120);
assert.ok(/app\.js\?v=12[0-9]/.test(idx)&&/var MY=12[0-9]/.test(idx)&&/vm-v12[0-9]/.test(sw),'versión >=120 coherente');
// hitos reales y pesos
for(const m of ["html:10","assets:30","poses:45","app:55","session:70","data:85","render:100"])
  assert.ok(idx.includes(m),'hito '+m);
assert.ok(idx.includes("milestone('assets')")&&idx.includes("milestone('poses')")&&idx.includes("milestone('app')"),'hitos de scripts');
assert.ok(app.includes("loadMilestone('session')")&&app.includes("loadMilestone('data')"),'hitos sesión/datos');
assert.ok(app.includes('window.__vmLoad.finish()'),'100% solo al renderizar (hideSplash)');
// disco y relleno comparten %; sin bucle temporal del disco
assert.ok(css.includes('width:calc(var(--sp-p,4)*1%)'),'relleno = %');
assert.ok(css.includes('left:calc((100% - 46px) * var(--sp-p,4) / 100)'),'disco = %');
assert.ok(!css.includes('@keyframes spdisc')&&!css.includes('@keyframes spload'),'sin bucle disco/barra');
assert.ok(idx.includes('dist/23*180/Math.PI'),'giro por distancia recorrida');
assert.ok(idx.includes('ORDER[i]-3'),'avance suave sin alcanzar el siguiente hito');
assert.ok(idx.includes('__vmLoad.finish()},8000)'),'timeout de seguridad completa a 100');
// avatar independiente
assert.ok(css.includes('@keyframes spdown')&&css.includes('@keyframes spup'),'avatar sigue su ciclo');
console.log('v120 ok · disco por hitos reales, mismo % que la barra, giro por rodadura');

// semana actual exacta: sin fallback a la anterior ni a la futura
assert.ok(!app.includes('s.find(w => w.week_start <= t)'),'sin fallback a última semana pasada');
assert.ok(app.includes('Semana nueva, aún sin programar'),'estado semana nueva');
assert.ok(app.includes('Sin semana programada esta semana'),'tarjeta entrenador coherente');
{
  const seg=app.slice(app.indexOf('const weekStartOf'),app.indexOf('const dOf'));
  const today=()=>'2026-12-28';
  const dAdd=(d,n)=>{const x=new Date(d+'T12:00:00');x.setDate(x.getDate()+n);return x.toLocaleDateString('sv-SE')};
  const {weekContaining,curWeek}=eval(seg+';({weekContaining,curWeek})');
  const prev={id:'w13',week_number:13,week_start:'2026-12-21'};
  const cur={id:'w14',week_number:14,week_start:'2026-12-28'};
  const fut={id:'w15',week_number:15,week_start:'2027-01-04'};
  assert.equal(curWeek([prev]),null,'lunes nuevo sin semana: no enseña la 13');
  assert.equal(curWeek([prev,cur]).id,'w14','con semana del lunes: esa');
  assert.equal(curWeek([fut]),null,'solo futura: no la presenta como actual');
  assert.equal(curWeek([prev,fut]),null,'pasada+futura sin actual: null');
  assert.equal(weekContaining([{id:'wx',week_start:'2026-12-23T00:00:00'}]).id,'wx','semana desfasada que contiene hoy');
  assert.equal(curWeek([]),null,'sin semanas: null');
}
console.log('v120 semana ok · lunes nuevo sin programar no hereda la semana anterior');

// orden Inicio: semana % -> carrusel días -> próximas -> volumen
{
  const seg=app.slice(app.indexOf('${st.w ? `${wk3}${bar}'),app.indexOf('${st.w ? `${wk3}${bar}')+2200);
  const iW=seg.indexOf('${wk3}${bar}'),iC=seg.indexOf('id="car"'),iP=seg.indexOf('Tus próximas sesiones'),iV=seg.indexOf('Tu volumen');
  assert.ok(iW>-1&&iW<iC,'tarjeta % antes del carrusel');
  assert.ok(iC<iP&&iP<iV,'carrusel -> próximas -> volumen');
}
// ejercicio activo centrado completo (no la fila de la última serie)
assert.ok(app.includes('function centerCard'),'centrado de tarjeta completa');
assert.ok(app.includes('centerCard(curEx, false)'),'centra al abrir sesión');
assert.ok(!app.includes("scrollIntoView({ behavior: 'smooth', block: 'center' })"),'sin centrar solo la fila');
assert.ok(app.includes('/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)'),'no recentra mientras escribe kg/reps');
// dosis sin solape: píldoras en dos filas en móvil, valor en una línea
assert.ok(css.includes('.dose{display:grid;grid-template-columns:1fr 1fr'),'dosis dos columnas móvil');
assert.ok(css.includes('.stepper{display:grid;grid-template-columns:42px minmax(0,1fr) 42px'),'stepper píldora 42px');
assert.ok(css.includes('white-space:nowrap'),'valor rango en una línea');
// rango editable por extremo
assert.ok(app.includes('data-doseedit'),'valor del rango tocable');
assert.ok(app.includes('openRangeEditor'),'editor Mínimo/Máximo en programar');
assert.ok(app.includes('enhanceRangeInputs(m)'),'extremos con −/+ en modales (bases/programar/lote)');
assert.ok(app.includes('if(key===lo) v=Math.min(v,x[hi]); else v=Math.max(v,x[lo]);'),'mínimo ≤ máximo en editor');
console.log('v120 orden/sesión/dosis/rango ok');
