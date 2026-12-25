import fs from 'node:fs';
const R=new URL('../',import.meta.url), rd=f=>fs.readFileSync(new URL(f,R),'utf8');
const m=JSON.parse(rd('manifest.json')), i=rd('index.html'), sw=rd('service-worker.js'), a=rd('app.js'), v=JSON.parse(rd('version.json'));
const want={'icon.svg':['icon-512.png','any'],'icon-maskable.svg':['icon-maskable-512.png','maskable']};
for(const ic of m.icons){const w=want[ic.src]; if(!w||ic.sizes!=='any'||ic.type!=='image/svg+xml'||ic.purpose!==w[1])throw Error('manifest '+ic.src);
 const svg=rd(ic.src), b64=svg.match(/base64,([A-Za-z0-9+/=]+)/)[1];
 if(!Buffer.from(b64,'base64').equals(fs.readFileSync(new URL(w[0],R))))throw Error('icono incrustado distinto '+ic.src);}
if(m.icons.length!==2)throw Error('manifest icons != 2');
if(!i.includes('rel="apple-touch-icon" href="icon.svg"')||!i.includes('rel="icon" type="image/svg+xml" href="icon.svg"'))throw Error('index iconos');
for(const f of ['icon.svg','icon-maskable.svg']) if(!sw.includes(`'${f}'`))throw Error('sw sin '+f);
if(!sw.includes('vm-v110'))throw Error('sw version');
if(v.version!==110||!a.includes('APP_VERSION = 110')||!i.includes('app.js?v=110')||!i.includes('var MY=110'))throw Error('version 110 no alineada');
console.log('v110-icono ok');
