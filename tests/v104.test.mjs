import fs from 'node:fs';const css=fs.readFileSync(new URL('../style.css',import.meta.url),'utf8');const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
for(const s of ['.clienttools button{background:var(--b)','.paymonth b{text-transform:none}','.circuit .cbtns button{flex:1 1 auto','.circuit .chelp{display:grid;grid-template-columns:1fr 1fr','.circuit .chelp .cend{grid-column:1/-1'])if(!css.includes(s))throw new Error('missing '+s);
if(!app.includes('monthName = _mn.charAt(0)'))throw new Error('month');
console.log('v104 ok');
const idx=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');const sw=fs.readFileSync(new URL('../service-worker.js',import.meta.url),'utf8');const ver=fs.readFileSync(new URL('../version.json',import.meta.url),'utf8');
for(const [s,n] of [[ver,'104'],[idx,'app.js?v=104'],[idx,'var MY=104'],[sw,'vm-v104'],[app,'APP_VERSION = 104']])if(!s.includes(n))throw new Error('version '+n);
