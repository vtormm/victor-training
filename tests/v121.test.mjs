// v121: cliente sin mover día + semanas ordenadas/numeradas por calendario
import fs from 'node:fs'; import assert from 'node:assert';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const idx=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sw=fs.readFileSync(new URL('../service-worker.js',import.meta.url),'utf8');
assert.match(app,/APP_VERSION = 12[2-9]/);
assert.ok(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8')).version>=121);
assert.ok(/app\.js\?v=12[1-9]/.test(idx)&&/var MY=12[1-9]/.test(idx)&&/vm-v12[1-9]/.test(sw),'versión coherente');
// cliente: sin botón ni handler de mover; entrenador conserva menú y RPC
assert.ok(!app.includes('data-moveday'),'cliente sin botón Mover de día ni en pendientes');
assert.ok(app.includes('data-a="moveday"'),'entrenador conserva Mover de día al programar');
assert.ok(app.includes("sb.rpc('move_day_in_week'"),'RPC intacta');
assert.ok(!/TUTORIAL[\s\S]{0,20000}Mover de día/.test(app.slice(app.indexOf('const TUTORIAL'),app.indexOf('const TUTORIAL')+30000)),'tutorial no promete mover día');
// numeración cronológica: creadas 4, 18, 11, 25 -> 1,3,2,4
{
  const seg=app.slice(app.indexOf('const weekStartOf'),app.indexOf('const dOf'));
  const today=()=>'2027-01-04';
  const dAdd=(d,n)=>{const x=new Date(d+'T12:00:00');x.setDate(x.getDate()+n);return x.toLocaleDateString('sv-SE')};
  const {chronoWeeks}=eval(seg+';({chronoWeeks})');
  const ws=[{id:'a',client_id:'c1',week_number:1,week_start:'2027-01-04'},
            {id:'b',client_id:'c1',week_number:2,week_start:'2027-01-18'},
            {id:'c',client_id:'c1',week_number:3,week_start:'2027-01-11'},
            {id:'d',client_id:'c1',week_number:4,week_start:'2027-01-25'}];
  chronoWeeks(ws);
  const byStart=[...ws].sort((x,y)=>x.week_start<y.week_start?-1:1).map(w=>w.week_start.slice(8)+':'+w.week_number);
  assert.deepEqual(byStart,['04:1','11:2','18:3','25:4'],'4,11,18,25 -> Semana 1,2,3,4');
  // hueco: falta la intermedia, numera por posición entre existentes
  const gap=[{id:'a',client_id:'c1',week_number:7,week_start:'2027-01-04'},{id:'b',client_id:'c1',week_number:9,week_start:'2027-01-18'}];
  chronoWeeks(gap); assert.deepEqual(gap.map(w=>w.week_number),[1,2],'hueco numera 1,2');
  // clientes mezclados no se pisan
  const mix=[{id:'a',client_id:'c1',week_number:5,week_start:'2027-01-18'},{id:'b',client_id:'c2',week_number:5,week_start:'2027-01-04'},{id:'c',client_id:'c1',week_number:6,week_start:'2027-01-04'}];
  chronoWeeks(mix); assert.deepEqual(mix.map(w=>w.week_number),[2,1,1],'por cliente');
}
assert.ok((app.match(/chronoWeeks\(/g)||[]).length>=8,'chronoWeeks aplicado en las vistas');
console.log('v121 ok · cliente sin mover día, semanas por calendario 4/11/18/25 = 1/2/3/4');
