import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const app=read('app.js'),css=read('style.css');
const start=app.indexOf('// v81-pdf-helpers-start'),end=app.indexOf('// v81-pdf-helpers-end');
assert.ok(start>=0&&end>start);
const {buildWeekPdfModel,buildPdfBytes,pdfFileName}=new Function(app.slice(start,end)+';return {buildWeekPdfModel,buildPdfBytes,pdfFileName}')();

const week={week_number:3,week_start:'2027-01-04',workout_days:[
 {day_name:'Lunes',title:'Pierna y empuje',day_order:1,workout_exercises:[
  {exercise_order:1,sets:3,reps_min:8,reps_max:10,rir_min:1,rir_max:2,track_mode:'reps',variant:'maquina',trainer_notes:'Controla la bajada [[VM-REST:90]] [[VM-LOAD:40]]',exercises:{name:'Prensa de piernas',muscle_group:'Cuádriceps',description:'Pies a la anchura de caderas. [[VM-ALT:Sentadilla goblet]]',video_url:'https://example.com/video'}}]},
 {day_name:'Miércoles',title:'Movilidad [[VM-CIRCUIT:{"type":"circuit","kind":"movilidad","rounds":2,"roundRest":45}]]',day_order:2,workout_exercises:[
  {exercise_order:1,sets:1,reps_min:1,reps_max:1,rir_min:0,rir_max:0,track_mode:'time',duration_target:40,trainer_notes:'Respira [[VM-REST:20]]',exercises:{name:'Gato-camello',muscle_group:'Core',description:'',video_url:''}}]}
]};

test('modelo PDF semana completa sin datos sensibles',()=>{
 const model=buildWeekPdfModel({clientLabel:'Cliente A',goal:'Ganar fuerza y constancia',week,checkinDone:true,
  payment:'PAGADO-SECRETO',phone:'600123123',privateNotes:'NOTA-PRIVADA',email:'secreto@example.com'});
 const text=model.blocks.map(b=>b.t||'').join('\n');
 for(const t of ['Víctor Entrenador Personal','Tu semana de entrenamiento','Cliente A','Objetivo','Ganar fuerza','Resumen','Check-in de la semana: hecho','Lunes','Pierna y empuje','Prensa de piernas','3 × 8–10 repeticiones · RIR 1–2','objetivo 40 kg','descanso 1:30','Nota: Controla la bajada','Alternativas: Sentadilla goblet','Ver vídeo del ejercicio','Martes','Descanso','Miércoles','Circuito de movilidad','2 rondas','Gato-camello','Domingo'])
  assert.ok(text.includes(t),t);
 for(const secret of ['PAGADO-SECRETO','600123123','NOTA-PRIVADA','secreto@example.com','VM-REST','VM-LOAD','VM-CIRCUIT'])
  assert.ok(!text.includes(secret),secret);
 assert.equal(model.fileName,'semana-cliente-a-2027-01-04.pdf');
 assert.equal(pdfFileName('María José Pérez','2027-01-04'),'semana-maria-jose-2027-01-04.pdf');
});

test('genera PDF real válido con enlace y pie',()=>{
 const model=buildWeekPdfModel({clientLabel:'Cliente A',goal:'Ganar fuerza',week});
 const bytes=buildPdfBytes(model),latin=Buffer.from(bytes).toString('latin1');
 assert.equal(latin.slice(0,8),'%PDF-1.4');
 assert.ok(latin.trimEnd().endsWith('%%EOF'));
 assert.match(latin,/\/Type \/Catalog/);assert.match(latin,/\/Type \/Pages/);
 assert.match(latin,/\/Subtype \/Link/);assert.match(latin,/https:\/\/example\.com\/video/);
 assert.ok(latin.includes('Tu salud no se negocia'));
 assert.ok(bytes.length>3000);
});

test('botones en ficha y semana, compartir o descargar',()=>{
 for(const t of ['Semana en PDF para WhatsApp','Compartir PDF','Descargar PDF','Compartir semana PDF','Descargar semana PDF','navigator.canShare','navigator.share','new File([buildPdfBytes(model)],model.fileName'])
  assert.ok(app.includes(t),t);
 assert.match(app,/data-weekpdf/);assert.match(app,/weekpdfsel/);
 assert.match(css,/\.weekpdfbtns button\{flex:1;min-height:52px\}/);
 const seg=app.slice(app.indexOf('async function exportWeekPdf'),app.indexOf('/* Copiar semana'));
 assert.ok(!/trainer_payments|contact_phone|private_notes|phone_manual/.test(seg));
});

test('versiones v87 alineadas',()=>{
 assert.match(app,/APP_VERSION = 87/);assert.equal(JSON.parse(read('version.json')).version,87);
 assert.match(read('index.html'),/app\.js\?v=87/);assert.match(read('index.html'),/MY=87/);
 assert.match(read('service-worker.js'),/vm-v87/);
});
