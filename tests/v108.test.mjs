import fs from 'node:fs';
const a=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8'),
c=fs.readFileSync(new URL('../style.css',import.meta.url),'utf8'),
i=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8'),
v=JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8'));
// Icono Recientes: SVG en línea, sin glifo ◷ que no renderiza en iOS
if(a.includes('◷'))throw Error('glifo recientes');
if((a.match(/segic/g)||[]).length!==2)throw Error('segic x2');
// Causa raíz: [data-pay] excluido de la regla genérica --onpage
if(!c.includes(':not([data-pay]){color:var(--onpage)!important}'))throw Error('exclusion data-pay');
// Primario Registrar pago con relleno del tema y texto blanco
for(const s of ['.card.paycard .progact>button[data-pay]{background:var(--accent-fill)!important;color:#fff!important','.exseg .segic{','button.favbtn.on{color:#92400e!important}','#nb{background:var(--accent-fill)!important'])if(!c.includes(s))throw Error(s);
if(!a.includes('APP_VERSION = 108')||!i.includes('app.js?v=108')||v.version!==108)throw Error('version');
console.log('v108 ok');
