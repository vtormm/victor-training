import fs from 'node:fs';
const R=new URL('../',import.meta.url), rd=f=>fs.readFileSync(new URL(f,R),'utf8');
const m=JSON.parse(rd('manifest.json')), i=rd('index.html'), sw=rd('service-worker.js'), v=JSON.parse(rd('version.json'));
function png(f,w,h){const b=fs.readFileSync(new URL(f,R));
 if(!b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error(f+' no es PNG real');
 if(b.readUInt32BE(16)!==w||b.readUInt32BE(20)!==h)throw Error(f+' dimensiones '+b.readUInt32BE(16)+'x'+b.readUInt32BE(20));}
png('apple-touch-icon.png',180,180); png('icon-180.png',180,180);
png('icon-16.png',16,16); png('icon-32.png',32,32); png('icon-192.png',192,192);
png('icon-512.png',512,512); png('icon-1024.png',1024,1024); png('icon-maskable-512.png',512,512);
if(!fs.readFileSync(new URL('apple-touch-icon.png',R)).equals(fs.readFileSync(new URL('icon-180.png',R))))throw Error('apple != icon-180');
if(!i.includes('rel="apple-touch-icon" sizes="180x180" href="apple-touch-icon.png"'))throw Error('index apple-touch-icon');
for(const s of [i,JSON.stringify(m),sw]) if(s.includes('icon.svg')||s.includes('icon-maskable.svg'))throw Error('queda referencia SVG');
for(const f of ['icon.svg','icon-maskable.svg']) if(fs.existsSync(new URL(f,R)))throw Error('queda '+f+' incrustado');
const want={'icon-192.png':['192x192','any'],'icon-512.png':['512x512','any'],'icon-1024.png':['1024x1024','any'],'icon-maskable-512.png':['512x512','maskable']};
if(m.icons.length!==4)throw Error('manifest icons != 4');
for(const ic of m.icons){const w=want[ic.src]; if(!w||ic.sizes!==w[0]||ic.type!=='image/png'||ic.purpose!==w[1])throw Error('manifest '+ic.src);}
for(const f of ['apple-touch-icon.png','icon-192.png','icon-512.png','icon-maskable-512.png']) if(!sw.includes(`'${f}'`))throw Error('sw sin '+f);
if(v.version!==111||!sw.includes('vm-v111')||!i.includes('app.js?v=111'))throw Error('version 111 no alineada');
console.log('v111-icono ok');
