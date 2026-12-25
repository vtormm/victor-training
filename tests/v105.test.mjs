import fs from 'node:fs';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../style.css',import.meta.url),'utf8');
const idx=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sw=fs.readFileSync(new URL('../service-worker.js',import.meta.url),'utf8');
const ver=fs.readFileSync(new URL('../version.json',import.meta.url),'utf8');
for(const s of ['v105Progress','100 sesiones','26 semanas completas','100.000 kg de volumen total','600 min de cardio','360 min de circuito','25 récords personales','12 meses completos','Cardio y circuito','Ritmo semanal','Datos personales','Personalizar','Color de la aplicación','>Chico<','>Chica<','Términos y condiciones','Cerrar sesión','APP_VERSION = 105'])if(!app.includes(s))throw new Error('missing '+s);
const order=['${datos}','${personalizar}','Tutorial','Términos y condiciones','id="lo"'].map(s=>app.indexOf(s,app.indexOf('pfsection')));
if(order.some((v,i)=>v<0||(i&&v<order[i-1])))throw new Error('order '+order);
for(const s of ['.achgrid','.achcat','.xpbar','.pfsection'])if(!css.includes(s))throw new Error('css '+s);
for(const [s,n] of [[ver,'105'],[idx,'app.js?v=105'],[idx,'var MY=105'],[sw,'vm-v105']])if(!s.includes(n))throw new Error('version '+n);
// XP logic extracted
const src=app.slice(app.indexOf('const V105_LEVELS'),app.indexOf('const v105XpHtml'));
const v105Progress=eval(src+';v105Progress');
const ses=Array.from({length:25},(_,i)=>({workout_day_id:'d'+i}));
const weeks=Array.from({length:4},(_,w)=>({week_start:'2026-01-'+String(5+w*7).padStart(2,'0'),workout_days:[{id:'d'+(w*2)},{id:'d'+(w*2+1)}]}));
const p=v105Progress(ses,weeks);
if(p.xp!==3500||p.level!==5||p.f!==4||!p.ach.find(a=>a.name==='25 sesiones').got)throw new Error('xp '+JSON.stringify(p));

// logros ampliados: volumen, cardio, circuito, movilidad, PR, meses y ritmo
const L=(eid,name,cat,date,extra)=>({variant:'barra',workout_exercises:{exercise_id:eid,exercises:{name,category:cat}},workout_sessions:{started_at:date+'T18:00:00',completed_at:date+'T19:00:00',workout_day_id:'hiit'},...extra});
const logs=[];
for(let i=0;i<10;i++)logs.push(L('e1','Press','sup_anterior','2026-01-'+String(5+i).padStart(2,'0'),{weight:50+i*5,reps:10,duration_seconds:null}));
logs.push(L('e1','Press','sup_anterior','2026-01-20',{weight:200,reps:10,duration_seconds:null,variant:'barra|calentamiento'}));
for(let i=0;i<12;i++)logs.push(L('e15','Bicicleta estática','cardio','2026-02-'+String(2+i).padStart(2,'0'),{weight:null,reps:null,duration_seconds:1800}));
for(let i=0;i<12;i++)logs.push(L('h2','Escalador','funcional','2026-03-'+String(2+i).padStart(2,'0'),{weight:null,reps:null,duration_seconds:900}));
logs.push(L('m1','Gato-camello','movilidad','2026-03-20',{weight:null,reps:null,duration_seconds:3600}));
const ses2=[];['2026-01-05','2026-01-06','2026-01-07','2026-01-08','2026-01-12','2026-01-19','2026-01-26'].forEach((d,i)=>ses2.push({workout_day_id:'x'+i,completed_at:d+'T19:00:00'}));
const p2=v105Progress(ses2,[{week_start:'2026-01-05',workout_days:[{id:'hiit',title:'HIIT 1'}]}],logs);
if(p2.cardioMin!==360||p2.circuitMin!==180||p2.mobMin!==60)throw new Error('minutos '+JSON.stringify(p2));
if(p2.sets!==35||p2.reps!==100||p2.volume!==7250||p2.prs!==9)throw new Error('fuerza '+JSON.stringify(p2));
if(p2.fullMonths!==1||p2.weekStreak!==4)throw new Error('meses/racha '+JSON.stringify(p2));
if(p2.groups.length!==5||p2.ach.length<60)throw new Error('grupos '+p2.groups.length+'/'+p2.ach.length);
for(const name of ['300 min de cardio','180 min de circuito','5 récords personales','1 mes completo','4 días en una semana'])
 if(!p2.ach.find(a=>a.name===name)?.got)throw new Error('logro no conseguido '+name);

console.log('v105 ok');
