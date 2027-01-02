const APP_VERSION = 130, CFG = window.APP_CONFIG, sb = supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
const $app = document.getElementById('app'), tz = 'Europe/Madrid';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const normTxt = v => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const fd = d => new Date(d).toLocaleDateString('es-ES', { timeZone: tz });
const dn = d => new Date(d).toLocaleDateString('es-ES', { timeZone: tz, weekday: 'long' });
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: tz });
let me = null, rec = false;
const hideSplash = () => { if (window.__vmLoad) window.__vmLoad.finish(); else { const s = document.getElementById('splash'); if (s) { s.classList.add('out'); setTimeout(() => s.remove(), 450); } } };
const loadMilestone = n => { try { window.__vmLoad?.milestone(n); } catch (e) {} };
const html = h => { $app.innerHTML = h; if (!String(h).includes('skel')) { hideSplash(); if (typeof pageDir !== 'undefined' && pageDir) { const c = pageDir > 0 ? 'page-in-r' : 'page-in-l'; pageDir = 0; $app.classList.remove('page-in-r', 'page-in-l'); void $app.offsetWidth; $app.classList.add(c); setTimeout(() => $app.classList.remove(c), 340); } } };
setTimeout(hideSplash, 8000);
const ok = async p => { const r = await p; if (r.error) throw r.error; return r.data; };
const allRows = async make => { const out = []; for (let i = 0; ; i += 1000) { const d = await ok(make().order('id', { ascending: true }).range(i, i + 999)); out.push(...d); if (d.length < 1000) return out; } };
const fail = e => { console.error(e); html('<div class="card"><p>No se han podido cargar los datos. Comprueba tu conexión e inténtalo de nuevo.</p><button onclick="route()">Reintentar</button></div>'); };
const toast = (m, actLabel, onAct) => { document.querySelectorAll('.toast').forEach(x => x.remove()); const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); const sp = document.createElement('span'); sp.textContent = m; t.append(sp); if (actLabel && onAct) { const b = document.createElement('button'); b.type = 'button'; b.className = 'toastact'; b.textContent = actLabel; b.onclick = () => { t.remove(); onAct(); }; t.append(b); } document.body.append(t); setTimeout(() => t.remove(), actLabel ? 10000 : 4000); };
let wakeLock = null;
const keepAwake = async () => { try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) { } };
const releaseAwake = () => { try { wakeLock?.release(); } catch (e) { } wakeLock = null; };
document.addEventListener('visibilitychange', () => { if (!document.hidden && location.hash.startsWith('#/sesion/')) keepAwake(); });
const aerr = e => ({ 'Invalid login credentials': 'Email o contraseña incorrectos.', 'User already registered': 'Ya existe una cuenta con ese email.' }[e.message] || (/password/i.test(e.message) ? 'La contraseña debe tener al menos 8 caracteres.' : 'No se ha podido completar la acción. Inténtalo de nuevo.'));

// ---------- GUARDADO DE SESIÓN: RPC atómica, fallback y cola sin cobertura ----------
const isNetErr = e => !navigator.onLine || /failed to fetch|network|load failed/i.test(e?.message || '');
const queueKey = () => 'vm_queue_' + (me?.id || 'anon');
const readQueue = () => { try { return JSON.parse(localStorage.getItem(queueKey()) || '[]'); } catch (er) { return []; } };
const writeQueue = q => { try { q.length ? localStorage.setItem(queueKey(), JSON.stringify(q)) : localStorage.removeItem(queueKey()); } catch (er) { console.error(er); } };
async function saveSessionLegacy(p) { /* camino antiguo, solo si la RPC aún no existe en Supabase */
  const se = await ok(sb.from('workout_sessions').upsert({ client_id: p.client_id, workout_day_id: p.workout_day_id, started_at: p.started_at, completed: false }, { onConflict: 'client_id,workout_day_id' }).select().single());
  await ok(sb.from('set_logs').upsert(p.rows.map(r => { const { set_type, exercise_id, ...rest } = r; return { ...rest, session_id: se.id }; }), { onConflict: 'session_id,workout_exercise_id,set_number' }));
  if (p.gone_ids?.length) await ok(sb.from('set_logs').delete().in('id', p.gone_ids));
  await ok(sb.from('workout_sessions').update({ completed: true, completed_at: p.completed_at, rpe: p.rpe, observations: p.observations }).eq('id', se.id));
  return se.id;
}
async function saveSession(p) { /* devuelve el id de sesión; lanza si no se pudo guardar */
  if (!navigator.onLine) throw new Error('Failed to fetch (sin conexión)');
  const r = await sb.rpc('save_session', { p_day: p.workout_day_id, p_rpe: p.rpe, p_obs: p.observations, p_rows: p.rows, p_started_at: p.started_at, p_completed_at: p.completed_at });
  if (!r.error) return r.data;
  if (r.error.code === 'PGRST202' || /could not find.*save_session|schema cache|set_type|exercise_id/i.test(r.error.message || '')) return saveSessionLegacy(p);
  throw r.error;
}
let flushing = false;
async function flushQueue() {
  if (flushing || !me || !navigator.onLine) return;
  const q = readQueue(); if (!q.length) return;
  flushing = true; const left = [];
  for (const p of q) { try { await saveSession(p); } catch (er) { console.error(er); left.push(p); } }
  const now = readQueue().filter(p => !q.some(o => o.workout_day_id === p.workout_day_id && o.queued_at === p.queued_at));
  writeQueue([...left, ...now]); flushing = false;
  if (!left.length) toast('Sesión sincronizada ✓');
  else if (left.length < q.length) toast('Parte de lo pendiente se ha sincronizado');
}
window.addEventListener('online', () => flushQueue());
document.addEventListener('visibilitychange', () => { if (!document.hidden) flushQueue(); });
const unlockForm = f => { if (!f) return; delete f.dataset.sending; const b = f.querySelector('button:not([type=button]),button[type=submit]'); if (b && b.dataset.label) { b.disabled = false; b.textContent = b.dataset.label; delete b.dataset.label; } };
function modal(h, cls = '') {
  const o = document.createElement('div'); o.className = ('ov ' + cls).trim();
  o.innerHTML = `<div class="card mod" role="dialog" aria-modal="true"><button class="ghost modx" data-x aria-label="Cerrar">✕</button>${h}<button class="ghost" data-x>Cerrar</button></div>`;
  o.addEventListener('submit',e=>{const f=e.target;if(f.dataset.sending){e.preventDefault();e.stopImmediatePropagation();return}f.dataset.sending='1';const b=f.querySelector('button:not([type=button]),button[type=submit]');if(b){b.disabled=true;b.dataset.label=b.textContent;b.textContent='Guardando…'}},true);
  const prevFocus = document.activeElement; const close = () => { o.remove(); document.removeEventListener('keydown', onKey); prevFocus?.focus?.({ preventScroll: true }); };
  const onKey = e => { if (e.key === 'Escape' && o === document.querySelector('.ov:last-of-type')) close(); };
  o.onclick = e => { if (e.target === o || e.target.closest('[data-x]')) close(); };
  document.addEventListener('keydown', onKey);
  document.body.append(o);
  (o.querySelector('input,select,textarea') || o.querySelector('[data-x]'))?.focus({ preventScroll: true });
  return o;
}
/* v120 · semana actual = la que contiene hoy. Sin fallback: si el lunes
   nuevo no tiene semana programada, no se presenta la anterior (ni una
   futura) como si fuera la actual. */
const weekStartOf = w => String(w?.week_start || '').slice(0, 10);
const weekContaining = (ws, t = today()) => (ws || []).find(w => { const s0 = weekStartOf(w); return s0 && s0 <= t && t <= dAdd(s0, 6); }) || null;
const curWeek = ws => weekContaining(ws);
/* v121 · orden y número de semana por calendario, no por orden de creación.
   El week_number guardado en BD se asignaba al crear (max+1): crear la del
   4 y la del 18 y luego la del 11 dejaba Semana 1=4, 2=18, 3=11. Ahora el
   número mostrado se deriva en memoria de la posición cronológica entre las
   semanas existentes de ese cliente (huecos: numera 1,2,3 por posición).
   No se reescribe ningún dato en BD; el guardado queda como histórico. */
const chronoWeeks = ws => { const byClient = {}; (ws || []).forEach(w => { (byClient[w.client_id || ''] ??= []).push(w); });
  Object.values(byClient).forEach(list => [...list].sort((a, b) => weekStartOf(a) < weekStartOf(b) ? -1 : weekStartOf(a) > weekStartOf(b) ? 1 : String(a.id) < String(b.id) ? -1 : 1)
    .forEach((w, i) => { w.week_number = i + 1; }));
  return ws; };
const dOf = ts => new Date(ts).toLocaleDateString('sv-SE', { timeZone: tz });
const fdShort = ts => new Date(ts).toLocaleDateString('es-ES', { timeZone: tz, day: 'numeric', month: 'numeric' });
const adherence = (ws, ses) => {
  const t0 = today(), days = [], doneIds = new Set(ses.map(s => s.workout_day_id));
  [...ws].sort((a, b) => a.week_start < b.week_start ? -1 : 1).forEach(w => {
    if (w.week_start > t0) return;
    const wsIdx = (new Date(w.week_start + 'T12:00:00').getDay() + 6) % 7;
    [...w.workout_days].sort((a, b) => a.day_order - b.day_order).forEach(d => {
      const k = wdIdx(d.day_name), fecha = k < 0 ? w.week_start : dAdd(w.week_start, (k - wsIdx + 7) % 7);
      if (fecha < t0 || (fecha === t0 && doneIds.has(d.id))) days.push(d.id); /* futuro no cuenta; hoy solo si ya está hecha */
    });
  });
  const done = new Set(ses.map(s => s.workout_day_id)), total = days.length, hecho = days.filter(id => done.has(id)).length;
  let streak = 0; for (let i = days.length - 1; i >= 0; i--) { if (done.has(days[i])) streak++; else break; }
  let best = 0, cur = 0; days.forEach(id => { if (done.has(id)) { cur++; best = Math.max(best, cur); } else cur = 0; });
  return { pct: total ? Math.min(100,Math.round(hecho / total * 100)) : null, total, hecho, streak, best };
};
const fmtClock = s => { s = Math.max(0, Math.round(s)); const m = Math.floor(s / 60), sec = s % 60; return m ? `${m}:${String(sec).padStart(2, '0')}` : `${sec}s`; };
const fmtTime = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60; return h ? `${h}h ${String(m).padStart(2, '0')}m` : m ? `${m}m ${String(sec).padStart(2, '0')}s` : `${sec}s`; };

// ---------- CIRCUITO GUIADO HIIT / MOVILIDAD ----------
// Config compatible sin migración: tipo/rondas en un marcador al final del
// título del día y descanso por ejercicio en un marcador en trainer_notes.
// Cuando se ejecute el SQL documentado (session_type, circuit_rounds,
// circuit_round_rest, rest_seconds), estas columnas tendrán prioridad.
const CIRCUIT_RE=/\s*\[\[VM-CIRCUIT:(\{.*?\})\]\]\s*$/;
const dayCfg=d=>{const m=String(d?.title||'').match(CIRCUIT_RE);let c=null;try{c=m?JSON.parse(m[1]):null}catch(e){}
 if(d?.session_type==='circuit')c={...(c||{}),type:'circuit',rounds:d.circuit_rounds||c?.rounds||1,roundRest:d.circuit_round_rest??c?.roundRest??60,kind:d.circuit_kind||c?.kind||'hiit'};
 return c?.type==='circuit'?{type:'circuit',kind:c.kind==='movilidad'?'movilidad':'hiit',rounds:Math.min(12,Math.max(1,+c.rounds||1)),roundRest:Math.min(600,Math.max(0,+c.roundRest||0))}:null};
const tplCfg=t=>dayCfg({title:t?.name||''});
const isHiitTitle=t=>/^hiit\b/i.test(cleanTitle({title:t||''}));
const effectiveCfg=(d,ex)=>dayCfg(d)||(isHiitTitle(d?.title)&&ex?.length&&ex.every(x=>x.track_mode==='time')?{type:'circuit',kind:'hiit',rounds:Math.min(12,Math.max(1,...ex.map(x=>+x.sets||1))),roundRest:60}:null);
const cleanTitle=d=>String(d?.title??d?.name??'').replace(CIRCUIT_RE,'').replace(/\s*\[\[VM-REPLY\|.*$/,'').trim();
const withCfg=(title,cfg)=>cleanTitle({title})+(cfg?` [[VM-CIRCUIT:${JSON.stringify(cfg)}]]`:'');
const tplTitle=t=>cleanTitle(t)||(tplCfg(t)?.kind==='hiit'&&(t.template_exercises?.length===9)?'HIIT 1':'Sesión base sin nombre');
const exRest=x=>{if(x?.rest_seconds!=null)return Math.max(0,+x.rest_seconds||0);const m=String(x?.trainer_notes||'').match(/\[\[VM-REST:(\d+)\]\]/);return m?+m[1]:20};
const cleanNote=x=>String(x?.trainer_notes||'').replace(/\s*\[\[VM-(REST:\d+|LOAD:[\d.]+)\]\]\s*/g,' ').replace(/^\[\[VM-REPLY\|[^\]]*\]\].*$/gm,'').trim();
const stripMarkers=t=>String(t||'').replace(/\[\[VM-[^\]]*\]\]/g,'').replace(/^\[\[VM-REPLY\|[^\]]*\]\].*$/gm,'').trim();
const secHead=(t,sub='')=>`<div class="sechead"><h3>${t}</h3>${sub?`<p>${sub}</p>`:''}</div>`;
const aliasOf=c=>{try{return localStorage.getItem('vm_alias_'+me.id+'_'+c.id)||''}catch(e){return ''}};
const displayName=c=>aliasOf(c)||((c.nombre||'')+' '+(c.apellidos||'')).trim();
const inviteCode=v=>{const s=String(v||'').trim();try{return new URL(s).searchParams.get('invite')||s}catch(e){const m=s.match(/invite=([^&\s]+)/);return m?decodeURIComponent(m[1]):s}};
const payStatus=(expected,paid,due,todayStr)=>paid>=expected&&expected>0?'Pagado':paid>0?(due&&due<todayStr?'Vencido':'Parcial'):(due&&due<todayStr?'Vencido':'Pendiente');
const phoneDigits=v=>String(v||'').replace(/\D/g,'');
const phoneIntl=v=>{const d=phoneDigits(v);return d.length===9?'34'+d:d};
const eurFmt=v=>(+v||0).toLocaleString('es-ES',{style:'currency',currency:'EUR'});
const clientFileKey=cid=>'vm_clientfile_'+me.id+'_'+cid;
const readClientFileLocal=cid=>{try{return JSON.parse(localStorage.getItem(clientFileKey(cid))||'{}')}catch(e){return {}}};
const mergeClientFile=(p,manual={},derived={})=>({
 phone:p?.contact_phone||manual.phone_manual||'', phoneSource:p?.contact_phone?'Lo puso el cliente':manual.phone_manual?'Apuntado por ti':'',
 goal:p?.training_goal||manual.goal||'', days:p?.training_days_per_week||manual.days_per_week||derived.days||null,
 place:p?.training_place||manual.training_place||'', equipment:p?.equipment||manual.equipment||'',
 limitations:p?.limitations||manual.limitations||derived.limitations||'',
 start:manual.start_date||derived.start||'', privateNotes:manual.private_notes||''});

/* ---------- v116 · Organización de clientes ----------
   Carpetas creadas por el entrenador, prioridad Alta/Normal/Baja y
   archivados. Con la migración v116 vive en Supabase; sin ella funciona
   en este móvil (pendingSync) y se sube sola cuando el servidor exista.
   El borrado total nunca se finge en local: exige la RPC del servidor. */
const ORG_PRIORITY = {
  alta: { label: 'Alta', rank: 0, icon: '★' },
  normal: { label: 'Normal', rank: 1, icon: '●' },
  baja: { label: 'Baja', rank: 2, icon: '○' }
};
const orgPriority = v => ORG_PRIORITY[v] ? v : 'normal';
const orgLocalKey = () => 'vm_client_org_' + (me?.id || 'anon');
const readOrgLocal = () => {
  try {
    const s = JSON.parse(localStorage.getItem(orgLocalKey()) || '{}');
    return { folders: Array.isArray(s.folders) ? s.folders : [], clients: s.clients && typeof s.clients === 'object' ? s.clients : {}, pendingSync: !!s.pendingSync };
  } catch (e) { return { folders: [], clients: {}, pendingSync: false }; }
};
const writeOrgLocal = s => { try { localStorage.setItem(orgLocalKey(), JSON.stringify(s)); } catch (e) { console.error(e); } };
const orgOf = (org, cid) => {
  const r = (org?.clients || {})[cid] || {};
  return { folder_id: r.folder_id || null, priority: orgPriority(r.priority), archived_at: r.archived_at || null };
};
const orgFolder = (org, cid) => (org?.folders || []).find(f => f.id === orgOf(org, cid).folder_id) || null;
const orgIsArchived = (org, cid) => !!orgOf(org, cid).archived_at;
const orgSortClients = (clients, org) => [...clients].sort((a, b) =>
  ORG_PRIORITY[orgOf(org, a.id).priority].rank - ORG_PRIORITY[orgOf(org, b.id).priority].rank ||
  displayName(a).localeCompare(displayName(b), 'es'));
const orgActiveClients = (clients, org, keepId = null) => clients.filter(c => !orgIsArchived(org, c.id) || c.id === keepId);
const orgFolderSort = folders => [...folders].sort((a, b) => (+a.sort_order || 0) - (+b.sort_order || 0) || String(a.name).localeCompare(String(b.name), 'es'));
async function loadClientOrg() {
  const local = readOrgLocal();
  let folders, rows;
  try {
    folders = await ok(sb.from('trainer_client_folders').select('id,name,sort_order').eq('trainer_id', me.id).order('sort_order', { ascending: true }).order('name', { ascending: true }));
    rows = await ok(sb.from('trainer_client_profiles').select('client_id,folder_id,priority,archived_at').eq('trainer_id', me.id));
  } catch (e) {
    return { server: false, folders: orgFolderSort(local.folders), clients: local.clients, pendingSync: local.pendingSync };
  }
  let migrated = false;
  if (local.pendingSync && (local.folders.length || Object.keys(local.clients).length)) {
    try {
      const map = {};
      for (const f of local.folders) {
        const found = folders.find(x => normTxt(x.name) === normTxt(f.name));
        if (found) map[f.id] = found.id;
        else {
          const made = await ok(sb.from('trainer_client_folders').insert({ trainer_id: me.id, name: String(f.name).trim().slice(0, 40), sort_order: Math.max(0, ...folders.map(x => +x.sort_order || 0)) + 1 }).select().single());
          folders.push(made); map[f.id] = made.id;
        }
      }
      for (const [cid, r] of Object.entries(local.clients)) {
        await ok(sb.from('trainer_client_profiles').upsert({
          trainer_id: me.id, client_id: cid,
          folder_id: r.folder_id ? (map[r.folder_id] || null) : null,
          priority: orgPriority(r.priority), archived_at: r.archived_at || null,
          updated_at: new Date().toISOString()
        }, { onConflict: 'trainer_id,client_id' }));
      }
      try { localStorage.removeItem(orgLocalKey()); } catch (e) {}
      migrated = true;
      folders = await ok(sb.from('trainer_client_folders').select('id,name,sort_order').eq('trainer_id', me.id).order('sort_order', { ascending: true }).order('name', { ascending: true }));
      rows = await ok(sb.from('trainer_client_profiles').select('client_id,folder_id,priority,archived_at').eq('trainer_id', me.id));
    } catch (e) {
      console.error(e);
      return { server: false, folders: orgFolderSort(local.folders), clients: local.clients, pendingSync: true, migrationError: true };
    }
  }
  return {
    server: true, migrated, folders: orgFolderSort(folders || []),
    clients: Object.fromEntries((rows || []).map(r => [r.client_id, { folder_id: r.folder_id || null, priority: orgPriority(r.priority), archived_at: r.archived_at || null }]))
  };
}
async function saveClientOrg(org, cid, patch) {
  const next = { ...orgOf(org, cid), ...patch };
  next.priority = orgPriority(next.priority);
  next.folder_id = next.folder_id || null;
  next.archived_at = next.archived_at || null;
  if (org.server) {
    await ok(sb.from('trainer_client_profiles').upsert({
      trainer_id: me.id, client_id: cid, folder_id: next.folder_id,
      priority: next.priority, archived_at: next.archived_at, updated_at: new Date().toISOString()
    }, { onConflict: 'trainer_id,client_id' }));
  } else {
    const local = readOrgLocal();
    local.clients[cid] = next; local.pendingSync = true; writeOrgLocal(local);
  }
  org.clients[cid] = next;
  return next;
}
const orgCleanFolderName = (org, raw, exceptId = null) => {
  const name = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!name) throw new Error('Escribe un nombre para la carpeta.');
  if (name.length > 40) throw new Error('El nombre es demasiado largo (máximo 40).');
  if (org.folders.some(f => f.id !== exceptId && normTxt(f.name) === normTxt(name))) throw new Error('Ya tienes una carpeta con ese nombre.');
  return name;
};
async function createClientFolder(org, raw) {
  const name = orgCleanFolderName(org, raw);
  let folder;
  if (org.server) {
    folder = await ok(sb.from('trainer_client_folders').insert({
      trainer_id: me.id, name, sort_order: Math.max(0, ...org.folders.map(f => +f.sort_order || 0)) + 1
    }).select().single());
  } else {
    const local = readOrgLocal();
    folder = { id: 'local-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), name, sort_order: Math.max(0, ...local.folders.map(f => +f.sort_order || 0)) + 1 };
    local.folders.push(folder); local.pendingSync = true; writeOrgLocal(local);
  }
  org.folders = orgFolderSort([...org.folders, folder]);
  return folder;
}
async function renameClientFolder(org, folder, raw) {
  const name = orgCleanFolderName(org, raw, folder.id);
  if (org.server) await ok(sb.from('trainer_client_folders').update({ name, updated_at: new Date().toISOString() }).eq('id', folder.id).eq('trainer_id', me.id));
  else {
    const local = readOrgLocal();
    const f = local.folders.find(x => x.id === folder.id); if (f) f.name = name;
    local.pendingSync = true; writeOrgLocal(local);
  }
  folder.name = name; org.folders = orgFolderSort(org.folders);
  return folder;
}
async function deleteClientFolder(org, folder) {
  if (org.server) await ok(sb.from('trainer_client_folders').delete().eq('id', folder.id).eq('trainer_id', me.id));
  else {
    const local = readOrgLocal();
    local.folders = local.folders.filter(f => f.id !== folder.id);
    Object.values(local.clients).forEach(r => { if (r.folder_id === folder.id) r.folder_id = null; });
    local.pendingSync = true; writeOrgLocal(local);
  }
  org.folders = org.folders.filter(f => f.id !== folder.id);
  Object.values(org.clients).forEach(r => { if (r.folder_id === folder.id) r.folder_id = null; });
}
function clearClientLocalData(cid) {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k) keys.push(k); }
    keys.filter(k => k === 'vm_alias_' + me.id + '_' + cid || k === 'vm_pattern_' + me.id + '_' + cid ||
      k === 'vm_clientfile_' + me.id + '_' + cid || k.endsWith('_' + cid) || k.includes('_' + cid + '_'))
      .forEach(k => localStorage.removeItem(k));
    try {
      const pays = JSON.parse(localStorage.getItem('vm_payments_' + me.id) || '[]').filter(r => r.client_id !== cid);
      pays.length ? localStorage.setItem('vm_payments_' + me.id, JSON.stringify(pays)) : localStorage.removeItem('vm_payments_' + me.id);
    } catch (e) {}
    try {
      const q = readQueue().filter(p => p.client_id !== cid); writeQueue(q);
    } catch (e) {}
    const local = readOrgLocal();
    if (local.clients[cid]) { delete local.clients[cid]; writeOrgLocal(local); }
    try {
      const feeLocal = readFeeLocal();
      if (feeLocal.configs[cid]) { delete feeLocal.configs[cid]; writeFeeLocal(feeLocal); }
    } catch (e) {}
  } catch (e) { console.error(e); }
}
const closeAllModals = () => document.querySelectorAll('.ov').forEach(x => x.remove());
async function setClientArchived(org, client, archived, onDone) {
  await saveClientOrg(org, client.id, { archived_at: archived ? new Date().toISOString() : null });
  try {
    const feeLocal = readFeeLocal(), cfg = feeLocal.configs[client.id];
    if (cfg) {
      if (archived && cfg.active) { cfg.active = false; cfg.archived_pause = true; }
      else if (!archived && cfg.archived_pause) {
        cfg.active = true; cfg.archived_pause = false;
        const cur = feeMonthFirst(today());
        if (cfg.next_month < cur) cfg.next_month = cur;
      }
      feeLocal.pendingSync = true; writeFeeLocal(feeLocal);
    }
  } catch (e) { console.error(e); }
  if (archived) {
    toast(displayName(client) + ' está en Archivados', 'Deshacer', async () => {
      try { await saveClientOrg(org, client.id, { archived_at: null }); toast('Cliente restaurado'); onDone ? onDone() : route(); }
      catch (e) { console.error(e); toast('No se ha podido restaurar.'); }
    });
  } else toast(displayName(client) + ' vuelve a tu lista');
  if (onDone) onDone(); else route();
}
function deleteClientModal(org, client, onDone) {
  const archived = orgIsArchived(org, client.id);
  const m = modal(`<h3>Quitar o eliminar a ${esc(displayName(client))}</h3>
   <p class="muted">Elige qué quieres hacer. No es lo mismo quitarlo de tu lista que borrar todos sus datos.</p>
   <section class="orgchoice">
     <h4>Quitar de mi lista</h4>
     <p>Conserva su cuenta, programación e historial. Desaparece de Clientes, Hoy y Pagos, queda en <b>Archivados</b> y puedes restaurarlo cuando quieras.</p>
     ${archived
       ? '<p class="orgstate">✓ Ya está fuera de tu lista, en Archivados.</p><button type="button" class="ghost" data-org-restore>Restaurar en mi lista</button>'
       : '<button type="button" data-org-archive>Quitar de mi lista</button>'}
   </section>
   <section class="orgchoice dangerzone">
     <h4>Eliminar todos sus datos</h4>
     <p><b>Esto no tiene vuelta atrás.</b> Se borran para siempre su cuenta, programación, sesiones, registros, comentarios, ficha, notas y pagos guardados en la app.</p>
     ${org.server
       ? `<label class="flab">Escribe ELIMINAR para confirmar<input data-org-confirm autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ELIMINAR"></label>
          <button type="button" class="danger" data-org-delete disabled>Eliminar todos sus datos</button>`
       : '<p class="orgstate warn">El borrado total necesita activar primero la actualización del servidor. Todavía no se ha borrado nada.</p><button type="button" class="danger" data-org-delete disabled>Eliminar todos sus datos</button>'}
     <p class="err" data-org-error></p>
   </section>`);
  const err = m.querySelector('[data-org-error]');
  const archiveBtn = m.querySelector('[data-org-archive]');
  if (archiveBtn) archiveBtn.onclick = async () => {
    archiveBtn.disabled = true;
    try { closeAllModals(); await setClientArchived(org, client, true, onDone); }
    catch (e) { console.error(e); archiveBtn.disabled = false; err.textContent = 'No se ha podido quitar de tu lista. Inténtalo de nuevo.'; }
  };
  const restoreBtn = m.querySelector('[data-org-restore]');
  if (restoreBtn) restoreBtn.onclick = async () => {
    restoreBtn.disabled = true;
    try { closeAllModals(); await setClientArchived(org, client, false, onDone); }
    catch (e) { console.error(e); restoreBtn.disabled = false; err.textContent = 'No se ha podido restaurar. Inténtalo de nuevo.'; }
  };
  const input = m.querySelector('[data-org-confirm]'), delBtn = m.querySelector('[data-org-delete]');
  if (input && delBtn) {
    input.oninput = () => { delBtn.disabled = input.value !== 'ELIMINAR'; };
    delBtn.onclick = async () => {
      if (input.value !== 'ELIMINAR' || delBtn.disabled) return;
      delBtn.disabled = true; delBtn.textContent = 'Eliminando…'; err.textContent = '';
      try {
        const r = await sb.rpc('delete_client_account', { p_client: client.id, p_confirmation: input.value });
        if (r.error) throw r.error;
        clearClientLocalData(client.id);
        delete org.clients[client.id];
        closeAllModals();
        toast('Cliente y todos sus datos eliminados');
        if (onDone) onDone(); else if (location.hash.startsWith('#/c/')) location.hash = '#/'; else route();
      } catch (e) {
        console.error(e);
        delBtn.disabled = false; delBtn.textContent = 'Eliminar todos sus datos';
        err.textContent = (e?.code === 'PGRST202' || /delete_client_account|schema cache|could not find/i.test(e?.message || ''))
          ? 'El borrado total necesita activar primero la actualización del servidor. No se ha borrado nada.'
          : 'No se ha podido eliminar. No se ha borrado nada; inténtalo de nuevo.';
      }
    };
  }
  return m;
}
function organizeClientModal(org, client, onDone) {
  const cur = orgOf(org, client.id), archived = !!cur.archived_at;
  let priority = cur.priority;
  const m = modal(`<h3>Organizar a ${esc(displayName(client))}</h3>
   <p class="muted">Solo lo ves tú. La prioridad ordena tu lista: primero Alta, después Normal y al final Baja.</p>
   ${archived ? '<p class="orgstate">Este cliente está en Archivados. Puedes cambiar su carpeta o prioridad, restaurarlo o eliminarlo definitivamente.</p>' : ''}
   <label class="flab">Carpeta<select data-org-folder>
     <option value="">Sin carpeta</option>
     ${org.folders.map(f => `<option value="${esc(f.id)}" ${cur.folder_id === f.id ? 'selected' : ''}>📁 ${esc(f.name)}</option>`).join('')}
     <option value="__new">+ Nueva carpeta…</option>
   </select></label>
   <label class="flab" data-org-new-wrap hidden>Nombre de la nueva carpeta<input data-org-new maxlength="40" placeholder="Ej. Online, Presencial, Verano"></label>
   <span class="flab">Prioridad</span>
   <div class="orgpri" role="group" aria-label="Prioridad del cliente">
     ${Object.entries(ORG_PRIORITY).map(([k, v]) => `<button type="button" data-org-priority="${k}" aria-pressed="${priority === k}" class="${priority === k ? 'on' : ''}">${v.icon} ${v.label}</button>`).join('')}
   </div>
   <button type="button" data-org-save>Guardar organización</button>
   <p class="err" data-org-error></p>
   <div class="orgdanger">
     ${archived ? '<button type="button" data-org-restore>Restaurar en mi lista</button>' : ''}
     <button type="button" class="ghost dangerbtn" data-org-remove>${archived ? 'Eliminar definitivamente…' : 'Quitar o eliminar…'}</button>
   </div>`);
  const folderSel = m.querySelector('[data-org-folder]'), newWrap = m.querySelector('[data-org-new-wrap]'), err = m.querySelector('[data-org-error]');
  folderSel.onchange = () => { newWrap.hidden = folderSel.value !== '__new'; if (!newWrap.hidden) m.querySelector('[data-org-new]').focus(); };
  m.querySelectorAll('[data-org-priority]').forEach(b => b.onclick = () => {
    priority = b.dataset.orgPriority;
    m.querySelectorAll('[data-org-priority]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
  });
  m.querySelector('[data-org-save]').onclick = async ev => {
    const btn = ev.currentTarget; btn.disabled = true; err.textContent = '';
    try {
      let folderId = folderSel.value || null;
      if (folderId === '__new') folderId = (await createClientFolder(org, m.querySelector('[data-org-new]').value)).id;
      await saveClientOrg(org, client.id, { folder_id: folderId, priority });
      closeAllModals(); toast('Organización guardada' + (org.server ? '' : ' en este móvil'));
      if (onDone) onDone(); else route();
    } catch (e) { console.error(e); btn.disabled = false; err.textContent = e?.message || 'No se ha podido guardar.'; }
  };
  const restoreBtn = m.querySelector('[data-org-restore]');
  if (restoreBtn) restoreBtn.onclick = async () => {
    restoreBtn.disabled = true;
    try { closeAllModals(); await setClientArchived(org, client, false, onDone); }
    catch (e) { console.error(e); restoreBtn.disabled = false; err.textContent = 'No se ha podido restaurar.'; }
  };
  m.querySelector('[data-org-remove]').onclick = () => deleteClientModal(org, client, onDone);
  return m;
}
function folderCreateModal(org, onDone) {
  const m = modal(`<form id="foldernewf"><h3>Nueva carpeta</h3>
   <p class="muted">Créala con el nombre que quieras. Después asigna clientes desde «Organizar» en cada tarjeta.</p>
   <label class="flab">Nombre<input name="name" maxlength="40" required placeholder="Ej. Online, Presencial, Verano"></label>
   <p class="err" data-folder-error></p><button>Crear carpeta</button></form>`);
  m.querySelector('#foldernewf').onsubmit = async ev => {
    ev.preventDefault(); const err = m.querySelector('[data-folder-error]');
    try {
      const f = await createClientFolder(org, new FormData(ev.target).get('name'));
      m.remove(); toast('Carpeta «' + f.name + '» creada' + (org.server ? '' : ' en este móvil'));
      if (onDone) onDone(f); else route();
    } catch (e) { console.error(e); unlockForm(ev.target); err.textContent = e?.message || 'No se ha podido crear la carpeta.'; }
  };
  return m;
}
function folderManageModal(org, clients, onDone) {
  const count = fid => clients.filter(c => !orgIsArchived(org, c.id) && orgOf(org, c.id).folder_id === fid).length;
  const m = modal(`<h3>Tus carpetas</h3>
   <p class="muted">Renombra o elimina carpetas. Al eliminar una carpeta, sus clientes pasan a «Sin carpeta»: no se borra ningún cliente.</p>
   ${org.folders.length ? `<div class="folderlist">${org.folders.map(f => `<div class="folderrow" data-folder-row="${esc(f.id)}">
      <label class="flab">📁 Carpeta · ${count(f.id)} cliente${count(f.id) === 1 ? '' : 's'}<input data-folder-name maxlength="40" value="${esc(f.name)}"></label>
      <div class="folderacts"><button type="button" data-folder-rename="${esc(f.id)}">Renombrar</button><button type="button" class="ghost dangerbtn" data-folder-delete="${esc(f.id)}">Eliminar carpeta</button></div>
    </div>`).join('')}</div>` : '<p class="muted">Aún no tienes carpetas.</p>'}
   <button type="button" class="ghost" data-folder-create>+ Nueva carpeta</button>
   <p class="err" data-folder-error></p>`);
  const err = m.querySelector('[data-folder-error]');
  m.querySelector('[data-folder-create]').onclick = () => folderCreateModal(org, onDone);
  m.addEventListener('click', async e => {
    const ren = e.target.closest('[data-folder-rename]'), del = e.target.closest('[data-folder-delete]');
    if (!ren && !del) return;
    const id = (ren || del).dataset.folderRename || (ren || del).dataset.folderDelete;
    const folder = org.folders.find(f => f.id === id); if (!folder) return;
    const btn = ren || del; btn.disabled = true; err.textContent = '';
    try {
      if (ren) {
        const input = m.querySelector(`[data-folder-row="${CSS.escape(id)}"] [data-folder-name]`);
        await renameClientFolder(org, folder, input.value);
        closeAllModals(); toast('Carpeta renombrada a «' + folder.name + '»');
      } else {
        if (!confirm(`¿Eliminar la carpeta «${folder.name}»? Sus clientes pasarán a «Sin carpeta». No se borra ningún cliente.`)) { btn.disabled = false; return; }
        await deleteClientFolder(org, folder);
        closeAllModals(); toast('Carpeta eliminada; clientes en «Sin carpeta»');
      }
      if (onDone) onDone(); else route();
    } catch (er) { console.error(er); btn.disabled = false; err.textContent = er?.message || 'No se ha podido completar la acción.'; }
  });
  return m;
}

/* ---------- v116 · Cuota mensual y aviso al cliente ----------
   Configuración solo del entrenador. Con la migración v116, el servidor
   genera el pago de cada mes y el cliente solo recibe su aviso mínimo por
   RPC; sin ella, la cuota puede guardarse en este móvil, pero no se finge
   que el aviso llegue al cliente. Sin push: aviso dentro de Inicio. */
/* v116-cuota-helpers-start */
const feeMonthFirst = v => /^\d{4}-(0[1-9]|1[0-2])/.test(String(v || '')) ? String(v).slice(0, 7) + '-01' : '';
const feeAddMonths = (month, n) => {
  const first = feeMonthFirst(month); if (!first) return '';
  const d = new Date(first + 'T12:00:00'); d.setMonth(d.getMonth() + n);
  return d.toLocaleDateString('sv-SE').slice(0, 7) + '-01';
};
const feeDueDate = (month, dueDay) => {
  const first = feeMonthFirst(month); if (!first) return '';
  const d = new Date(first + 'T12:00:00');
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const day = Math.min(last, Math.max(1, Math.round(+dueDay || 1)));
  return first.slice(0, 8) + String(day).padStart(2, '0');
};
const feeMonthName = month => {
  const first = feeMonthFirst(month); if (!first) return '';
  const s = new Date(first + 'T12:00:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const feeMonthShort = month => {
  const first = feeMonthFirst(month); if (!first) return '';
  return new Date(first + 'T12:00:00').toLocaleDateString('es-ES', { month: 'long' });
};
const feeNormalizeConfig = (raw, cid) => raw ? {
  id: raw.id || null,
  trainer_id: raw.trainer_id || me?.id || null,
  client_id: raw.client_id || cid,
  amount_cents: Math.max(0, Math.round(+raw.amount_cents || 0)),
  due_day: Math.min(31, Math.max(1, Math.round(+raw.due_day || 1))),
  start_month: feeMonthFirst(raw.start_month) || feeMonthFirst(today()),
  next_month: feeMonthFirst(raw.next_month) || feeMonthFirst(raw.start_month) || feeMonthFirst(today()),
  active: raw.active !== false,
  notify_client: raw.notify_client !== false,
  archived_pause: !!raw.archived_pause,
  updated_at: raw.updated_at || null
} : null;
const feeConfigOf = (fee, cid) => fee?.configs?.[cid] || null;
const feeNextDue = (cfg, todayStr = today(), rows = []) => {
  if (!cfg || !cfg.active) return null;
  const cur = feeMonthFirst(todayStr);
  let month = cfg.start_month > cur ? cfg.start_month : cur;
  let due = feeDueDate(month, cfg.due_day);
  const row = (rows || []).find(r => feeMonthFirst(r.month) === month);
  const paidFull = row && (+row.expected_cents || 0) > 0 && (+row.paid_cents || 0) >= (+row.expected_cents || 0);
  if (due < todayStr || (due === todayStr && paidFull)) { month = feeAddMonths(month, 1); due = feeDueDate(month, cfg.due_day); }
  return due;
};
const feeDerivedRow = (cfg, month) => cfg && cfg.active && feeMonthFirst(month) >= cfg.start_month ? {
  id: null, trainer_id: cfg.trainer_id, client_id: cfg.client_id, month: feeMonthFirst(month),
  expected_cents: cfg.amount_cents, paid_cents: 0, due_date: feeDueDate(month, cfg.due_day),
  paid_at: null, method: null, note: null, client_reported_at: null,
  fee_config_id: cfg.id || null, derived: true
} : null;
const feeEffectiveRow = (cfg, row, month) => row || feeDerivedRow(cfg, month);
const feePendingCents = row => Math.max(0, (+row?.expected_cents || 0) - (+row?.paid_cents || 0));
const feePendingSummary = (cfg, rows, todayStr = today(), archived = false) => {
  if (archived) return null;
  const byMonth = new Map();
  (rows || []).forEach(r => { if (r?.month) byMonth.set(feeMonthFirst(r.month), r); });
  if (cfg?.active) {
    let month = cfg.start_month;
    const cur = feeMonthFirst(todayStr);
    while (month && month <= cur) {
      if (!byMonth.has(month)) byMonth.set(month, feeDerivedRow(cfg, month));
      month = feeAddMonths(month, 1);
    }
  }
  const pending = [...byMonth.values()]
    .filter(r => r && feePendingCents(r) > 0 && r.due_date && r.due_date <= todayStr)
    .sort((a, b) => String(a.month).localeCompare(String(b.month)));
  if (!pending.length) return null;
  return {
    oldest: pending[0], count: pending.length,
    total_cents: pending.reduce((sum, r) => sum + feePendingCents(r), 0),
    reported: !!pending[0].client_reported_at
  };
};
const feeConfigSummary = (cfg, todayStr = today(), archived = false, rows = []) => {
  if (!cfg) return 'Sin cuota mensual configurada';
  const next = feeNextDue(cfg, todayStr, rows);
  const pending = cfg.active && !archived ? feePendingSummary(cfg, rows, todayStr, archived) : null;
  const bits = [`Cuota ${eurFmt(cfg.amount_cents / 100)}/mes`, `día ${cfg.due_day}`];
  if (!cfg.active) bits.push(archived && cfg.archived_pause ? 'pausada al archivar' : 'pausada');
  else if (cfg.start_month > feeMonthFirst(todayStr)) bits.push('empieza en ' + feeMonthName(cfg.start_month).toLowerCase());
  else if (pending && pending.oldest.due_date < todayStr) bits.push('vencía ' + fd(pending.oldest.due_date + 'T12:00:00'));
  else if (next) bits.push('próximo vencimiento ' + fd(next + 'T12:00:00'));
  bits.push(!cfg.active ? 'sin aviso mientras esté pausada' : cfg.notify_client ? 'aviso al cliente sí' : 'sin aviso al cliente');
  if (archived) bits.push('sin aviso mientras esté archivado');
  return bits.join(' · ');
};
const feeNoticeCopy = (n, todayStr = today()) => {
  const pending = (+n.pending_cents || 0) / 100, total = (+n.expected_cents || 0) / 100;
  const paid = (+n.paid_cents || 0) / 100, month = feeMonthShort(n.month);
  if (n.client_reported_at) return {
    title: '✓ Aviso enviado',
    body: `Víctor lo confirmará cuando reciba ${paid > 0 ? 'los ' + eurFmt(pending) + ' que quedan' : 'tu cuota de ' + eurFmt(pending)}. Tú a entrenar, sin preocuparte.`
  };
  let body;
  if (paid > 0) body = `Te quedan ${eurFmt(pending)} de tu cuota de ${month}. Cuando puedas, déjala al día y a seguir entrenando.`;
  else if (n.due_date < todayStr) body = `Recordatorio amable: tu cuota de ${eurFmt(pending)} de ${month} venció el ${fd(n.due_date + 'T12:00:00')}. Cuando puedas, déjala al día y a seguir entrenando.`;
  else if (feeMonthFirst(n.month) < feeMonthFirst(todayStr)) body = `Tienes pendiente la cuota de ${month}: ${eurFmt(pending)}. Cuando puedas, déjala al día y a seguir entrenando.`;
  else body = `Nuevo mes, nueva etapa. Toca renovar tu cuota de ${eurFmt(pending)}.`;
  if ((+n.pending_months || 1) > 1) body += ` Son ${n.pending_months} cuotas pendientes (${eurFmt((+n.total_pending_cents || 0) / 100)} en total); empezamos por la más antigua.`;
  return { title: 'Tu cuota mensual', body };
};
/* v116-cuota-helpers-end */
const feeLocalKey = () => 'vm_fee_configs_' + (me?.id || 'anon');
const readFeeLocal = () => {
  try {
    const s = JSON.parse(localStorage.getItem(feeLocalKey()) || '{}');
    return { configs: s.configs && typeof s.configs === 'object' ? s.configs : {}, pendingSync: !!s.pendingSync };
  } catch (e) { return { configs: {}, pendingSync: false }; }
};
const writeFeeLocal = s => { try { localStorage.setItem(feeLocalKey(), JSON.stringify(s)); } catch (e) { console.error(e); } };
const feeLocalPayments = () => { try { return JSON.parse(localStorage.getItem('vm_payments_' + me.id) || '[]'); } catch (e) { return []; } };
const writeFeeLocalPayments = rows => {
  try { rows.length ? localStorage.setItem('vm_payments_' + me.id, JSON.stringify(rows)) : localStorage.removeItem('vm_payments_' + me.id); }
  catch (e) { console.error(e); }
};
async function loadFeeConfigs(clientIds = null) {
  const local = readFeeLocal();
  let rows;
  try {
    rows = await ok(sb.from('trainer_client_fee_configs').select('*').eq('trainer_id', me.id));
  } catch (e) {
    return {
      server: false, pendingSync: local.pendingSync,
      configs: Object.fromEntries(Object.entries(local.configs).map(([cid, cfg]) => [cid, feeNormalizeConfig(cfg, cid)]))
    };
  }
  let migrated = false;
  if (local.pendingSync && Object.keys(local.configs).length) {
    try {
      const known = clientIds ? new Set(clientIds) : null;
      for (const [cid, raw] of Object.entries(local.configs)) {
        if (known && !known.has(cid)) continue;
        const cfg = feeNormalizeConfig(raw, cid);
        await ok(sb.from('trainer_client_fee_configs').upsert({
          trainer_id: me.id, client_id: cid, amount_cents: cfg.amount_cents, due_day: cfg.due_day,
          start_month: cfg.start_month, next_month: cfg.next_month, active: cfg.active,
          notify_client: cfg.notify_client, archived_pause: cfg.archived_pause, updated_at: new Date().toISOString()
        }, { onConflict: 'trainer_id,client_id' }));
      }
      const localPays = feeLocalPayments().filter(r => !known || known.has(r.client_id));
      if (localPays.length) {
        await ok(sb.from('trainer_payments').upsert(localPays.map(r => ({
          trainer_id: me.id, client_id: r.client_id, month: feeMonthFirst(r.month),
          expected_cents: Math.max(0, Math.round(+r.expected_cents || 0)),
          paid_cents: Math.max(0, Math.round(+r.paid_cents || 0)),
          due_date: r.due_date || null, paid_at: r.paid_at || null,
          method: r.method || null, note: r.note || null,
          client_reported_at: r.client_reported_at || null, updated_at: new Date().toISOString()
        })), { onConflict: 'trainer_id,client_id,month', ignoreDuplicates: true }));
        try {
          localStorage.setItem('vm_payments_migrated_' + me.id, JSON.stringify(localPays));
          localStorage.removeItem('vm_payments_' + me.id);
        } catch (e) {}
      }
      try { localStorage.removeItem(feeLocalKey()); } catch (e) {}
      migrated = true;
      rows = await ok(sb.from('trainer_client_fee_configs').select('*').eq('trainer_id', me.id));
    } catch (e) {
      console.error(e);
      return {
        server: false, pendingSync: true, migrationError: true,
        configs: Object.fromEntries(Object.entries(local.configs).map(([cid, cfg]) => [cid, feeNormalizeConfig(cfg, cid)]))
      };
    }
  }
  return {
    server: true, migrated,
    configs: Object.fromEntries((rows || []).map(r => [r.client_id, feeNormalizeConfig(r, r.client_id)]))
  };
}
async function saveFeeConfig(fee, client, values) {
  const old = feeConfigOf(fee, client.id);
  const amount = Math.round((+String(values.amount).replace(',', '.') || 0) * 100);
  const dueDay = Math.round(+values.due_day || 0);
  const startMonth = feeMonthFirst(values.start_month);
  if (!(amount > 0 && amount <= 10000000)) throw new Error('Escribe un importe de cuota válido.');
  if (!(dueDay >= 1 && dueDay <= 31)) throw new Error('El día de vencimiento debe estar entre 1 y 31.');
  if (!startMonth) throw new Error('Elige el mes de inicio.');
  const curMonth = feeMonthFirst(today());
  let nextMonth = old?.next_month || startMonth;
  if (!old) nextMonth = startMonth;
  else if (startMonth < old.start_month) nextMonth = startMonth < nextMonth ? startMonth : nextMonth;
  else if (startMonth > nextMonth) nextMonth = startMonth;
  if (old && !old.active && values.active && nextMonth < curMonth) nextMonth = curMonth;
  if (nextMonth < startMonth) nextMonth = startMonth;
  const cfg = feeNormalizeConfig({
    id: old?.id || null, trainer_id: me.id, client_id: client.id, amount_cents: amount,
    due_day: dueDay, start_month: startMonth, next_month: nextMonth,
    active: !!values.active, notify_client: !!values.notify_client,
    archived_pause: values.active ? false : !!old?.archived_pause
  }, client.id);
  if (fee.server) {
    const saved = await ok(sb.from('trainer_client_fee_configs').upsert({
      trainer_id: me.id, client_id: client.id, amount_cents: cfg.amount_cents, due_day: cfg.due_day,
      start_month: cfg.start_month, next_month: cfg.next_month, active: cfg.active,
      notify_client: cfg.notify_client, archived_pause: cfg.archived_pause, updated_at: new Date().toISOString()
    }, { onConflict: 'trainer_id,client_id' }).select().single());
    fee.configs[client.id] = feeNormalizeConfig(saved, client.id);
  } else {
    const local = readFeeLocal();
    local.configs[client.id] = cfg; local.pendingSync = true; writeFeeLocal(local);
    fee.configs[client.id] = cfg; fee.pendingSync = true;
  }
  return fee.configs[client.id];
}
async function deleteFeeConfig(fee, client) {
  if (fee.server) await ok(sb.from('trainer_client_fee_configs').delete().eq('trainer_id', me.id).eq('client_id', client.id));
  else {
    const local = readFeeLocal();
    delete local.configs[client.id]; local.pendingSync = true; writeFeeLocal(local);
    fee.pendingSync = true;
  }
  delete fee.configs[client.id];
}
async function loadTrainerPayments() {
  try {
    return { server: true, rows: await allRows(() => sb.from('trainer_payments').select('*').eq('trainer_id', me.id)) };
  } catch (e) {
    return { server: false, rows: feeLocalPayments() };
  }
}
async function materializeLocalFees(fee, org, clients, pay) {
  const curMonth = feeMonthFirst(today());
  const existing = new Set(pay.rows.map(r => r.client_id + '|' + feeMonthFirst(r.month)));
  const missing = [];
  clients.forEach(c => {
    const cfg = feeConfigOf(fee, c.id);
    if (!cfg?.active || orgIsArchived(org, c.id)) return;
    let month = cfg.start_month;
    while (month && month <= curMonth) {
      if (!existing.has(c.id + '|' + month)) missing.push(feeDerivedRow(cfg, month));
      month = feeAddMonths(month, 1);
    }
  });
  if (!missing.length) return pay;
  if (pay.server) {
    for (const r of missing) {
      const row = {
        trainer_id: me.id, client_id: r.client_id, month: r.month,
        expected_cents: r.expected_cents, paid_cents: 0, due_date: r.due_date
      };
      if (fee.server && r.fee_config_id) row.fee_config_id = r.fee_config_id;
      try { pay.rows.push(await ok(sb.from('trainer_payments').insert(row).select().single())); }
      catch (e) { console.error(e); }
    }
  } else {
    const rows = feeLocalPayments();
    missing.forEach(r => rows.push({ ...r, derived: false }));
    writeFeeLocalPayments(rows);
    pay.rows = rows;
  }
  return pay;
}
async function loadFeeState(clients, org) {
  const fee = await loadFeeConfigs(clients.map(c => c.id));
  let pay = await loadTrainerPayments();
  if (fee.server) {
    try {
      const r = await sb.rpc('ensure_recurring_fee_payments');
      if (r.error) throw r.error;
      pay = await loadTrainerPayments();
    } catch (e) {
      console.error(e); fee.rpcError = true;
      pay = await materializeLocalFees(fee, org, clients, pay);
    }
  } else {
    pay = await materializeLocalFees(fee, org, clients, pay);
  }
  return { fee, payRows: pay.rows, payServer: pay.server };
}
function feeConfigModal(fee, client, org, onDone) {
  const cfg = feeConfigOf(fee, client.id), archived = orgIsArchived(org, client.id);
  const m = modal(`<form id="feeconfigf"><h3>Cuota mensual de ${esc(displayName(client))}</h3>
   <p class="muted">Se genera sola cada mes y no pisa un pago que ya hayas apuntado a mano. El aviso sale dentro de su Inicio desde el vencimiento; no es una notificación push.</p>
   ${fee.server ? '' : '<p class="orgstate warn">Por ahora se guarda solo en este móvil. El aviso todavía no llega al cliente hasta activar la actualización del servidor.</p>'}
   ${archived ? '<p class="orgstate">Está archivado: no recibirá aviso ni se generarán cuotas nuevas hasta que lo restaures.</p>' : ''}
   <label class="flab">Importe mensual (€)<input name="amount" type="number" step="0.01" min="0.01" required value="${cfg ? cfg.amount_cents / 100 : ''}" placeholder="Ej. 80"></label>
   <div class="feegrid">
     <label class="flab">Día de vencimiento<input name="due_day" type="number" min="1" max="31" required value="${cfg?.due_day || 1}"></label>
     <label class="flab">Mes de inicio<input name="start_month" type="month" required value="${(cfg?.start_month || feeMonthFirst(today())).slice(0, 7)}"></label>
   </div>
   <p class="muted">Si eliges el día 31, en febrero vencerá el último día del mes.</p>
   <label class="feecheck"><input type="checkbox" name="active" ${!cfg || cfg.active ? 'checked' : ''}><span><b>Cuota activa</b><small>Desmárcala para pausarla sin borrar su historial.</small></span></label>
   <label class="feecheck"><input type="checkbox" name="notify_client" ${!cfg || cfg.notify_client ? 'checked' : ''}><span><b>Avisar al cliente</b><small>Verá el importe pendiente en Inicio y podrá tocar «Ya he pagado».</small></span></label>
   <p class="err" data-fee-error></p>
   <button>Guardar cuota</button>
   ${cfg ? '<button type="button" class="ghost dangerbtn" data-fee-delete>Eliminar configuración</button>' : ''}
  </form>`);
  const err = m.querySelector('[data-fee-error]');
  m.querySelector('#feeconfigf').onsubmit = async ev => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    try {
      await saveFeeConfig(fee, client, {
        amount: f.get('amount'), due_day: f.get('due_day'), start_month: f.get('start_month'),
        active: !!f.get('active'), notify_client: !!f.get('notify_client')
      });
      m.remove();
      toast(fee.server ? 'Cuota mensual guardada' : 'Cuota guardada solo en este móvil; el aviso aún no llega al cliente');
      if (onDone) onDone(); else route();
    } catch (e) { console.error(e); unlockForm(ev.target); err.textContent = e?.message || 'No se ha podido guardar la cuota.'; }
  };
  const del = m.querySelector('[data-fee-delete]');
  if (del) del.onclick = async () => {
    if (!confirm('¿Eliminar la configuración de cuota? Los pagos ya generados y el historial se conservan.')) return;
    del.disabled = true;
    try {
      await deleteFeeConfig(fee, client);
      m.remove(); toast('Configuración de cuota eliminada');
      if (onDone) onDone(); else route();
    } catch (e) { console.error(e); del.disabled = false; err.textContent = 'No se ha podido eliminar la configuración.'; }
  };
  return m;
}
async function loadMyFeeNotice() {
  try {
    const r = await sb.rpc('get_my_fee_notice');
    if (r.error) throw r.error;
    return Array.isArray(r.data) ? (r.data[0] || null) : (r.data || null);
  } catch (e) { return null; }
}
function feeNoticeHtml(n) {
  if (!n) return '';
  const copy = feeNoticeCopy(n), reported = !!n.client_reported_at;
  return `<section class="card feenotice ${reported ? 'reported' : ''}" aria-label="Aviso de cuota mensual">
   <div class="feenotice-head"><span class="feenotice-ic" aria-hidden="true">€</span><div><h3>${esc(copy.title)}</h3><p>${esc(copy.body)}</p></div></div>
   <div class="feenotice-acts">
     <button type="button" data-fee-report ${reported ? 'disabled' : ''}>${reported ? '✓ Aviso enviado' : 'Ya he pagado'}</button>
     <a class="btn wabtn feewa" data-fee-wa target="_blank" rel="noopener" hidden>${WA_IC}WhatsApp</a>
   </div>
  </section>`;
}
function bindFeeNotice(n) {
  if (!n) return;
  const wa = document.querySelector('[data-fee-wa]');
  if (wa) (async () => {
    let phone = CONTACT_PHONE;
    try {
      const r = await sb.rpc('get_trainer_contact');
      if (!r.error && r.data?.phone) phone = String(r.data.phone).replace(/\D/g, '');
    } catch (e) {}
    if (!phone || !document.body.contains(wa)) return;
    const txt = encodeURIComponent(`Hola Víctor, te escribo por la cuota de ${feeMonthShort(n.month)} (${eurFmt((+n.pending_cents || 0) / 100)}).`);
    wa.href = `https://wa.me/${phone.length === 9 ? '34' + phone : phone}?text=${txt}`;
    wa.hidden = false;
  })();
  const btn = document.querySelector('[data-fee-report]');
  if (btn && !btn.disabled) btn.onclick = async () => {
    btn.disabled = true; btn.textContent = 'Enviando aviso…';
    try {
      const r = await sb.rpc('report_my_fee_payment', { p_month: feeMonthFirst(n.month) });
      if (r.error) throw r.error;
      toast('Aviso enviado. Víctor lo confirmará cuando reciba el pago.');
      route();
    } catch (e) {
      console.error(e);
      btn.disabled = false; btn.textContent = 'Ya he pagado';
      toast('No se ha podido registrar el aviso. Escríbele por WhatsApp.');
    }
  };
}

const POSE_MAP=[
 [/sentadilla b[uú]lgara|b[uú]lgara/i,['sentadilla-bulgara-inicio','sentadilla-bulgara-final']],
 [/hack squat/i,['hack-squat-inicio','hack-squat-final']],
 [/hip thrust/i,['hip-thrust-inicio','hip-thrust-final']],
 [/dominadas/i,['dominadas-inicio','dominadas-final']],
 [/fondos?\b.*\bbanco\b/i,['fondo-en-banco-inicio','fondo-en-banco-final']],
 [/fondos/i,['fondos-paralelas-inicio','fondos-paralelas-final']],
 [/remo unilateral.*(polea alta|desde arriba)/i,['remo-unilateral-polea-alta']],
 [/crunch.*polea/i,['crunch-polea']],
 [/dead ?bug|bicho muerto/i,['dead-bug']],
 [/farmer|paseo del granjero/i,['farmers-carry']],
 [/step[- ]?up|subida.*(caj[oó]n|banco|escal[oó]n)/i,['step-up']],
 [/levantarse.*silla|sentarse y levantarse/i,['levantarse-silla']],
 [/marcha.*rodilla/i,['marcha-rodilla']],
 [/prensa( de piernas)?/i,['prensa-piernas-inicio','prensa-piernas-final']],
 [/remo.*en m[aá]quina/i,['remo-maquina-inicio','remo-maquina-final']],
 [/press de pecho en m[aá]quina|press pecho.*m[aá]quina/i,['press-pecho-maquina-inicio','press-pecho-maquina-final']],
 [/aperturas.*(m[aá]quina|pecho)/i,['aperturas-maquina-inicio','aperturas-maquina-final']],
 [/abductores/i,['abductores-maquina-inicio','abductores-maquina-final']],
 [/aductores/i,['aductores-maquina-inicio','aductores-maquina-final']],
 [/extensi[oó]n de cu[aá]driceps|patada de cu[aá]driceps/i,['extension-cuadriceps-inicio','extension-cuadriceps-final']],
 [/apertura tor[aá]cica|rotaci[oó]n tor[aá]cica|tor[aá]cica/i,['movilidad-rotacion-toracica-inicio','movilidad-rotacion-toracica-final']],
 [/gato[-\s]?(camello|vaca)/i,['movilidad-gato-vaca-inicio','movilidad-gato-vaca-final']],
 [/movilidad de tobillo|tobillo/i,['movilidad-tobillo-pared-inicio','movilidad-tobillo-pared-final']],
 [/cadera 90\/90|90\/90/i,['movilidad-cadera-9090-inicio','movilidad-cadera-9090-final']],
 [/sentadilla profunda( con banda)?/i,['movilidad-sentadilla-profunda-banda-inicio','movilidad-sentadilla-profunda-banda-final']],
 [/rotaciones? de hombro( con banda)?|hombro con banda/i,['movilidad-rotaciones-hombro-banda-inicio','movilidad-rotaciones-hombro-banda-final']],
 [/zancada con rotaci[oó]n|zancada.*rotaci/i,['movilidad-zancada-rotacion-inicio','movilidad-zancada-rotacion-final']],
 [/hombro.*puerta|pecho.*puerta|apertura de pecho/i,['movilidad-hombro-puerta-inicio','movilidad-hombro-puerta-final']],
 [/escalador/i,['escalador-a','escalador-b']],
 [/soldaditos|skipping/i,['soldaditos-a','soldaditos-b']],
 [/zancada con salto/i,['zancada-salto-inicio','zancada-salto-a']],
 [/plancha lateral izquierda/i,['plancha-lateral-b']],
 [/plancha lateral/i,['plancha-lateral']],
 [/plancha tocando hombro|tocando hombro/i,['plancha-hombro']],
 [/lumbares/i,['lumbares']],
 [/elevaci[oó]n de isquios|puente de gl[uú]teo/i,['puente-inicio','puente-final']],
 [/n[oó]rdic/i,['nordica-inicio','nordica-final']],
 [/abdominales inferiores/i,['abdominales-inferiores']],
 [/abdominales con disco/i,['abdominales-disco-cabeza']],
 [/abdominales contra (la )?pared|abdominales con bal[oó]n/i,['abdominal-balon']],
 [/crunch/i,['crunch-maquina']],
 [/flexiones diamante/i,['flexiones-diamante']],
 [/flexiones tocando (el )?pecho/i,['flexiones-pecho']],
 [/copenhagen/i,['plancha-copenhagen']],
 [/plancha tocando hombros?/i,['plancha-hombro']],
 [/plancha lateral/i,['plancha-lateral']],
 [/desplazamientos? lateral(es)?/i,['desplazamientos-laterales']],
 [/abdominales/i,['plancha']],
 [/sentadilla con salto|jump squat/i,['sentadilla-salto']],
 [/sentadilla goblet/i,['sentadilla-arriba','sentadilla-abajo']],
 [/correr|carrera|\brun\b|sprint|skipping|talones/i,['correr-izquierda','correr-derecha']],
 [/flexi|push.?up|fondos/i,['flexiones-arriba','flexiones-abajo']],
 [/peso muerto|deadlift|bisagra/i,['peso-muerto-arriba','peso-muerto-abajo']],
 [/plancha|plank/i,['plancha']],
 [/beber|hidrat/i,['beber-agua']]];
const poseFor=name=>{const p=POSE_MAP.find(([re])=>re.test(name||''));return p?p[1]:null};
/* Biblioteca: solo poses revisadas >=8 y movimiento exacto. La silueta de músculos se mantiene;
   el avatar en la tarjeta es una opción adicional, no la sustituye. */
const LIB_POSE_MAP=[
 [/remo unilateral.*(polea alta|desde arriba)/i,['remo-unilateral-polea-alta']],
 [/crunch.*polea/i,['crunch-polea']],
 [/aperturas.*mancuerna/i,['aperturas-mancuernas']],
 [/curl inclinado/i,['curl-inclinado']],
 [/dead ?bug|bicho muerto/i,['dead-bug']],
 [/farmer|paseo del granjero/i,['farmers-carry']],
 [/step[- ]?up|subida.*(cajon|banco|escalon)/i,['step-up']],
 [/levantarse.*silla|sentarse y levantarse/i,['levantarse-silla']],
 [/marcha.*rodilla/i,['marcha-rodilla']],
 [/angeles.*pared/i,['angeles-pared']],
 [/estiramiento.*isquio|isquios.*estiramiento/i,['estiramiento-isquios']],
 [/movilidad de cadera/i,['movilidad-cadera']],
 [/sentadilla goblet/i,['sentadilla-goblet']],
 [/press inclinado.*smith/i,['press-inclinado-smith']],
 [/press inclinado.*m[aá]quina/i,['press-inclinado-maquina-inicio','press-inclinado-maquina-final']],
 [/press (de )?hombro.*m[aá]quina|press militar.*m[aá]quina/i,['press-hombro-maquina']],
 [/remo unilateral.*polea|remo.*unilateral.*desde arriba/i,['remo-unilateral-polea']],
 [/fondos?\b.*\bbanco\b|fondo de tr[ií]ceps(?!.*paralelas)/i,['fondo-en-banco-inicio','fondo-en-banco-final']],
 [/copenhagen/i,['plancha-copenhagen']],
 [/hack squat/i,['hack-squat-inicio','hack-squat-final']],
 [/gluteo en maquina/i,['gluteo-maquina-inicio','gluteo-maquina-final']],
 [/abduccion.*polea/i,['abduccion-polea-inicio','abduccion-polea-final']],
 [/patada de gl[uú]teo/i,['patada-gluteo-polea-inicio','patada-gluteo-polea-final']],
 [/patada de cu[aá]driceps/i,['extension-cuadriceps-inicio','extension-cuadriceps-final']],
 [/hiperextensi[oó]n|banco romano/i,['hiperextension-banco-romano']],
 [/caminar en cinta|cinta de correr/i,['caminar-en-cinta']],
 [/subi\w* (de )?escaleras|m[aá]quina de escaleras|stair/i,['subir-escaleras']],
 [/sentadilla b[uú]lgara/i,['sentadilla-bulgara-inicio','sentadilla-bulgara-final']],
 [/sentadilla con pausa/i,['sentadilla-pausa']],
 [/^sentadilla(\s+(con|en)\s+barra)?(\s*\(.*\))?$/i,['sentadilla-barra']],
 [/zancada con salto/i,['zancada-salto-inicio','zancada-salto-a']],
 [/zancada con rotaci[oó]n/i,['movilidad-zancada-rotacion-final']],
 [/abdominales contra (la )?pared/i,['abdominal-balon']],
 [/^extensi[oó]n de tr[ií]ceps(\s*\(.*\))?$/i,['triceps-polea-inicio','triceps-polea-final']],
 [/zancadas?/i,['zancadas']],
 [/press (de )?banca/i,['press-banca']],
 [/press inclinado.*mancuerna/i,['press-inclinado-mancuernas']],
 [/^press inclinado/i,['press-inclinado-barra']],
 [/remo inclinado|remo bilateral|remo con barra/i,['remo-inclinado-barra-inicio','remo-inclinado-barra-final']],
 [/remo unilateral/i,['remo-unilateral-mancuerna-inicio','remo-unilateral-mancuerna-final']],
 [/^curl de b[ií]ceps(\s+(con|en)\s+mancuernas?)?(\s*\(.*\))?$/i,['curl-biceps-mancuernas']],
 [/fondos/i,['fondos-paralelas-inicio','fondos-paralelas-final']],
 [/^elevaciones laterales(\s+(con|en)\s+mancuernas?)?(\s*\(.*\))?$/i,['elevaciones-laterales-mancuernas']],
 [/press (militar|de hombro)/i,['press-hombro-mancuernas']],
 [/flexiones diamante/i,['flexiones-diamante']],
 [/flexiones tocando (el )?pecho/i,['flexiones-pecho']],
 [/abdominales inferiores/i,['abdominales-inferiores']],
 [/desplazamientos? lateral(es)?/i,['desplazamientos-laterales']],
 [/hip thrust/i,['hip-thrust-inicio','hip-thrust-final']],
 [/face pull/i,['face-pull']],
 [/tras (la )?nuca/i,['triceps-tras-nuca']],
 [/abductores/i,['abductores-maquina-inicio','abductores-maquina-final']],
 [/aductores/i,['aductores-maquina-inicio','aductores-maquina-final']],
 [/gemelo/i,['gemelo-pie']],
 [/peso muerto rumano/i,['peso-muerto-rumano-mancuernas']],
 [/dominadas/i,['dominadas-inicio','dominadas-final']],
 [/remo unilateral.*polea|remo.*unilateral.*desde arriba/i,['remo-unilateral-polea']],
 [/katana/i,['katana-triceps']],
 [/press inclinado.*smith/i,['press-inclinado-smith']],
 [/remo.*erg[oó]metro|erg[oó]metro/i,['remo-ergometro-inicio','remo-ergometro-final']],
 [/abdominales con disco/i,['abdominales-disco-cabeza']],
 [/remo.*polea baja|remo en polea/i,['remo-polea-baja-inicio','remo-polea-baja-final']],
 [/press inclinado.*m[aá]quina/i,['press-inclinado-maquina-inicio','press-inclinado-maquina-final']],
 [/press (de )?hombro.*m[aá]quina|press militar.*m[aá]quina/i,['press-hombro-maquina']],
 [/pallof/i,['pallof-inicio','pallof-final']],
 [/crunch.*m[aá]quina/i,['crunch-maquina']],
 [/aperturas.*(m[aá]quina|pecho)/i,['aperturas-maquina-inicio','aperturas-maquina-final']],
 [/extensi[oó]n de tr[ií]ceps.*polea|tr[ií]ceps en polea/i,['triceps-polea-inicio','triceps-polea-final']],
 [/curl.*cabeza corta/i,['curl-cabeza-corta-polea']],
 [/curl.*cabeza larga/i,['curl-cabeza-larga-polea']],
 [/curl de b[ií]ceps.*polea|curl.*polea baja/i,['curl-biceps-polea-inicio','curl-biceps-polea-final']],
 [/elevaciones laterales.*polea/i,['elevaciones-laterales-polea-inicio','elevaciones-laterales-polea-final']],
 [/extensi[oó]n de cu[aá]driceps/i,['extension-cuadriceps-inicio','extension-cuadriceps-final']],
 [/curl femoral.*tumbado/i,['curl-femoral-tumbado']],
 [/curl femoral/i,['curl-femoral-sentado']],
 [/jal[oó]n neutro/i,['jalon-neutro']],
 [/jal[oó]n al pecho|^jal[oó]n(\s*\(.*\))?$/i,['jalon-pecho-inicio','jalon-pecho-final']],
 [/remo.*en m[aá]quina/i,['remo-maquina-inicio','remo-maquina-final']],
 [/press de pecho en m[aá]quina|press pecho.*m[aá]quina/i,['press-pecho-maquina-inicio','press-pecho-maquina-final']],
 [/^prensa( de piernas)?(\s+en m[aá]quina)?(\s*\(.*\))?$/i,['prensa-piernas-inicio','prensa-piernas-final']],
 [/el[ií]ptica/i,['eliptica']],
 [/bicicleta est[aá]tica|bici est[aá]tica|^(bici|bicicleta)$/i,['bici-estatica']],
 [/apertura tor[aá]cica|rotaci[oó]n tor[aá]cica/i,['movilidad-rotacion-toracica-final']],
 [/gato[-\s]?(camello|vaca)/i,['movilidad-gato-vaca-final']],
 [/movilidad de tobillo/i,['movilidad-tobillo-pared-final']],
 [/cadera 90\/90|90\/90/i,['movilidad-cadera-9090-final']],
 [/sentadilla (profunda )?(con )?banda|sentadilla profunda/i,['movilidad-sentadilla-profunda-banda-final']],
 [/rotaciones? de hombro( con banda)?/i,['movilidad-rotaciones-hombro-banda-final']],
 [/zancada con rotaci[oó]n/i,['movilidad-zancada-rotacion-final']],
 [/escalador/i,['escalador-a','escalador-b']],[/soldaditos|skipping/i,['soldaditos-a','soldaditos-b']],
 [/zancada con salto/i,['zancada-salto-inicio','zancada-salto-a']],
 [/plancha lateral izquierda/i,['plancha-lateral-b']],[/plancha lateral/i,['plancha-lateral']],
 [/plancha tocando hombros?/i,['plancha-hombro']],[/^lumbares( en suelo)?(\s*\(.*\))?$/i,['lumbares']],
 [/elevaci[oó]n de isquios|puente de gl[uú]teo/i,['puente-inicio','puente-final']],
 [/n[oó]rdic/i,['nordica-inicio','nordica-final']],[/abdominales.*bal[oó]n/i,['abdominal-balon']],
 [/sentadilla con salto|jump squat/i,['sentadilla-salto']],
 [/sentadilla goblet/i,['sentadilla-abajo']],
 [/^flexiones( de pecho)?(\s*\(.*\))?$/i,['flexiones-arriba','flexiones-abajo']],
 [/peso muerto/i,['peso-muerto-abajo']],
 [/^plancha( frontal)?(\s*\(.*\))?$/i,['plancha']],
 [/^(correr|carrera)(\s*\(.*\))?$/i,['correr-derecha']]];
const libPoseFor=name=>{const n=(name||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');const p=LIB_POSE_MAP.find(([re])=>re.test(n));return p?p[1]:null};
function circuitSteps(ex,cfg){const steps=[];
 for(let r=1;r<=cfg.rounds;r++)ex.forEach((x,i)=>{
  steps.push({kind:'work',x,round:r,idx:i});
  const last=r===cfg.rounds&&i===ex.length-1;if(last)return;
  const rest=i===ex.length-1?cfg.roundRest:exRest(x);
  if(rest>0)steps.push({kind:'rest',round:r,idx:i,rest,next:ex[(i+1)%ex.length],nextRound:i===ex.length-1?r+1:r});
 });return steps}
const VGROUP = { 'Tren superior': '#3b82f6', 'Tren inferior': '#34d399', 'Core': '#8b5cf6', 'Otros': '#94a3b8' };
const volGroup = (cat, mg) => mg === 'Core' ? 'Core' : /^sup_/.test(cat) ? 'Tren superior' : /^inf_/.test(cat) ? 'Tren inferior' : 'Otros';
const volumeCard = (L, w, ws) => {
  if (!L.length || !w) return '';
  const dw = {}, st0 = {}, dd = (p, q) => Math.round((new Date(p + 'T12:00:00') - new Date(q + 'T12:00:00')) / 864e5); (ws || []).forEach(x => { st0[x.id] = x.week_start; (x.workout_days || []).forEach(d => { dw[d.id] = x.id; }); });
  const ord = [...ws].sort((p, q) => p.week_start < q.week_start ? 1 : -1), ix = ord.findIndex(x => x.id === w.id), prevWk = ix >= 0 ? ord[ix + 1] : null;
  const B = {}, mk = () => ({ kg: 0, time: 0, cats: {}, grp: {}, byOff: {}, days: new Set() });
  L.forEach(l => {
    if (parseVariant(l.variant).type === 'calentamiento') return; /* el calentamiento no suma volumen */
    const wid = dw[l.workout_sessions.workout_day_id]; if (!wid) return;
    const ex = l.workout_exercises.exercises, cat = ex.category || '', b = B[wid] ??= mk(), off = dd(dOf(l.workout_sessions.started_at), st0[wid]); b.cats[cat] ??= { kg: 0, time: 0 }; b.days.add(off);
    if (l.duration_seconds != null) { b.time += l.duration_seconds; b.cats[cat].time += l.duration_seconds; }
    else if (l.weight != null && l.reps != null) { const v = +l.weight * l.reps, g = volGroup(cat, ex.muscle_group); b.kg += v; b.cats[cat].kg += v; b.grp[g] = (b.grp[g] || 0) + v; b.byOff[off] = (b.byOff[off] || 0) + v; }
  });
  const cur = B[w.id] || mk(), prev = (prevWk && B[prevWk.id]) || mk(), t = today(), isCurWk = w.week_start <= t && t <= dAdd(w.week_start, 6);
  window.__volLabel = isCurWk ? 'Esta semana' : 'Semana ' + w.week_number;
  // En la semana en curso se compara con los mismos días de la semana anterior (hasta el último día completado), para no mostrar un bajón falso a mitad de semana
  let prevKg = prev.kg, dLbl = 'vs. semana anterior';
  if (isCurWk && prevWk) {
    const to = dd(t, w.week_start), cut = Math.min(6, cur.days.has(to) ? to : to - 1);
    prevKg = cut < 0 ? 0 : Object.entries(prev.byOff).reduce((s, [o, x]) => +o <= cut ? s + x : s, 0);
    if (cut < 6) dLbl = 'vs. mismos días de la semana anterior';
  }
  const deltaKg = prevKg ? Math.round((cur.kg - prevKg) / prevKg * 100) : null;
  const headline = cur.kg ? `${Math.round(cur.kg).toLocaleString('es-ES')}<small> kg</small>` : cur.time ? fmtTime(cur.time) : '0<small> kg</small>';
  window.__volRows = Object.entries(cur.cats).sort((x, y) => (y[1].kg || y[1].time) - (x[1].kg || x[1].time)).map(([k, v]) => {
    const ref = cur.kg || cur.time || 1, pct = Math.round(((v.kg || v.time) / ref) * 100);
    return `<div class="volbar ${cc(k)}"><i style="width:${pct}%"></i><span>${CATS[k] ? CATS[k][0] : 'Otros'}</span><b>${v.kg ? Math.round(v.kg).toLocaleString('es-ES') + ' kg' : fmtTime(v.time)}</b></div>`;
  }).join('');
  const ent = Object.entries(cur.grp).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]), tot = ent.reduce((s, [, v]) => s + v, 0) || 1;
  const seg = ent.length ? `<div class="vseg">${ent.map(([g, v]) => `<i style="flex:${v};background:${VGROUP[g]}"></i>`).join('')}</div><div class="vleg">${ent.map(([g, v]) => `<i style="background:${VGROUP[g]}"></i><span class="n">${g}</span><span>${Math.round(v).toLocaleString('es-ES')} kg</span><span class="p">${Math.round(v / tot * 100)}%</span>`).join('')}</div>` : '<small class="muted">Sin series registradas en esta semana.</small>';
  return `<div class="card vol"><div class="vh"><b>Volumen ${isCurWk ? 'esta semana' : 'semana ' + w.week_number}</b><button type="button" class="vchev" data-voldet aria-label="Ver detalle del volumen">›</button></div><div class="vb"><div class="vl"><span class="big">${headline}</span>${cur.kg && deltaKg !== null ? `<span class="dl ${deltaKg < 0 ? 'neg' : 'pos'}">${deltaKg < 0 ? '↓' : '↑'} ${Math.abs(deltaKg)}% ${dLbl}</span>` : ''}</div><div class="vr">${seg}</div></div></div>`;
};
document.addEventListener('click', e => { if (!e.target.closest('[data-voldet]')) return; modal(`<h3>Detalle del volumen</h3><p class="muted">${window.__volLabel || 'Esta semana'}, por categoría (anterior / posterior)</p>${window.__volRows || '<p class="muted">Sin datos.</p>'}`, 'center'); });
const stat = (ws, ses, wk) => {
  const w = wk === undefined ? curWeek(ws) : wk; if (!w) return {};
  const days = [...w.workout_days].sort((a, b) => a.day_order - b.day_order), done = new Set(ses.map(s => s.workout_day_id));
  return { w, days, done: days.filter(d => done.has(d.id)).length, next: days.find(d => !done.has(d.id)), last: ses[0], doneSet: done };
};

const CATS = { sup_anterior: ['Tren superior · anterior', 'k-sup'], sup_posterior: ['Tren superior · posterior', 'k-sp'], inf_anterior: ['Tren inferior · anterior', 'k-ant'], inf_posterior: ['Tren inferior · posterior', 'k-pos'], funcional: ['Funcional (sin máquina)', 'k-fun'], movilidad: ['Movilidad', 'k-mov'], cardio: ['Cardio', 'k-car'] };
/* v73 · contacto configurable, sin teléfono en el repo: lo sirve la RPC
   get_trainer_contact (pendiente) o, si Víctor lo decide, config.js.
   Por defecto vacío: la app no muestra ningún número. */
const CONTACT_PHONE = String(CFG.CONTACT_PHONE || '').replace(/\D/g, '');
const CONTACT_EMAIL = String(CFG.CONTACT_EMAIL || '').trim();
const CLIENT_TAGS = { gris: '#64748b', ambar: '#d97706', esmeralda: '#059669', cian: '#0891b2', indigo: '#4f46e5', granate: '#9f1239', lima: '#65a30d', magenta: '#a21caf' };
const EMOJIS = ['💪', '🔥', '⭐', '🎯', '🚀', '🐯', '🦁', '🥊', '⚡', '🏆', '🎽', '🐺'];
const VARIANTS = { maquina: 'Máquina', barra: 'Barra', mancuerna: 'Peso libre', polea: 'Polea', libre: 'Sin material' };

// v73-helpers-start · funciones puras (probadas en tests/v73.test.mjs con mocks)
const SET_TYPES = { calentamiento: 'Calentamiento', normal: 'Normal', fallo: 'Al fallo' };
/* Persistencia compatible sin migración: el tipo de serie y el ejercicio
   sustituido viajan codificados en variant ("barra|fallo|sub:<id>") y además
   como campos set_type/exercise_id para cuando se ejecute el la actualización de servidor.
   parseVariant siempre devuelve el material base para el resto de la app. */
const parseVariant = v => {
  const parts = String(v || '').split('|'), base = VARIANTS[parts[0]] ? parts[0] : '';
  let type = 'normal', sub = '', subName = '';
  parts.forEach(x => { if (SET_TYPES[x]) type = x; else if (x.startsWith('sub:')) sub = x.slice(4); else if (x.startsWith('subname:')) { try { subName = decodeURIComponent(x.slice(8)); } catch (e) { subName = x.slice(8); } } });
  return { base, type, sub, subName };
};
const encodeVariant = (base, type, sub, subName) => [base || '', type && type !== 'normal' ? type : '', sub ? 'sub:' + sub : '', !sub && subName ? 'subname:' + encodeURIComponent(subName) : ''].filter(Boolean).join('|') || null;
const plateCalc = (total, bar) => {
  total = +total; bar = +bar;
  if (!Number.isFinite(total) || !Number.isFinite(bar) || total < bar) return null;
  let side = (total - bar) / 2; const plates = [];
  [25, 20, 15, 10, 5, 2.5, 1.25].forEach(pl => { while (side >= pl - 1e-9) { plates.push(pl); side = Math.round((side - pl) * 100) / 100; } });
  return { plates, rest: Math.round(side * 2 * 100) / 100, exact: side < 0.01 };
};
/* Alternativas definidas por patrón (si el entrenador define las suyas en la
   descripción del ejercicio con [[VM-ALT:Nombre|Nombre]], mandan esas). */
const ALT_DEFINED = [
  [/sentadilla|prensa|zancada/i, [['Sentadilla goblet', 'mancuerna'], ['Prensa de piernas', 'maquina'], ['Sentadilla sin peso', 'libre']]],
  [/peso muerto|hip thrust|puente/i, [['Peso muerto rumano con mancuernas', 'mancuerna'], ['Hip thrust en máquina', 'maquina'], ['Puente de glúteo', 'libre']]],
  [/press banca|press.*pecho|flexion/i, [['Press con mancuernas', 'mancuerna'], ['Press de pecho en máquina', 'maquina'], ['Flexiones', 'libre']]],
  [/jal[oó]n|dominada/i, [['Jalón en polea', 'polea'], ['Remo con mancuerna', 'mancuerna'], ['Remo invertido', 'libre']]],
  [/remo/i, [['Remo en polea', 'polea'], ['Remo con mancuerna', 'mancuerna'], ['Remo invertido', 'libre']]],
  [/curl|b[ií]ceps/i, [['Curl con mancuernas', 'mancuerna'], ['Curl en polea', 'polea']]],
  [/tr[ií]ceps|fondos/i, [['Extensión en polea', 'polea'], ['Fondos en banco', 'libre']]],
  [/hombro|press militar|elevacion/i, [['Press con mancuernas', 'mancuerna'], ['Elevaciones laterales', 'mancuerna'], ['Press en máquina', 'maquina']]],
  [/gemelo|talones/i, [['Elevación de talones de pie', 'libre'], ['Gemelo en máquina', 'maquina']]]
];
const altDefined = name => { const m = ALT_DEFINED.find(([re]) => re.test(name || '')); return m ? m[1].map(([n, v]) => ({ name: n, variant: v })) : [{ name: 'Mismo movimiento con mancuernas', variant: 'mancuerna' }, { name: 'Mismo movimiento sin material', variant: 'libre' }]; };
const ALT_RE = /\s*\[\[VM-ALT:([^\]]+)\]\]\s*/;
const cleanDesc = d => String(d || '').replace(ALT_RE, ' ').trim();
const altFromDesc = d => { const m = String(d || '').match(ALT_RE); return m ? m[1].split('|').map(x => x.trim()).filter(Boolean).map(name => ({ name, variant: '' })) : []; };
const materialOf = x => {
  /* Solo material seguro: explícito en el nombre o inherente inequívoco.
     Nunca deducirlo de la variante registrada en una sesión. */
  const n = String(x?.exercises?.name || x?.name || '');
  const found = [[/banda/i, 'Banda elástica'], [/smith/i, 'Smith'], [/polea/i, 'Polea'], [/m[aá]quina|prensa de piernas|contractora|extensi[oó]n de cu[aá]driceps|curl femoral|abductores en m[aá]quina|bicicleta est[aá]tica|el[ií]ptica|cinta de correr|remo erg[oó]metro/i, 'Máquina'], [/mancuerna|goblet|kettlebell|pesa rusa/i, 'Peso libre'], [/\bbarra\b/i, 'Barra'], [/esterilla|colchoneta/i, 'Esterilla']];
  return found.filter(([re]) => re.test(n)).map(([, l]) => l);
};
const easyHard = x => {
  const n = String(x?.exercises?.name || '');
  if (/flexion/i.test(n)) return ['Flexiones con rodillas o manos en alto', 'Flexiones completas, bajando despacio'];
  if (/plancha/i.test(n)) return ['Plancha con rodillas apoyadas', 'Plancha completa, sin perder la línea'];
  if (/sentadilla|zancada/i.test(n)) return ['Menos recorrido, agarrándote si lo necesitas', 'Recorrido completo y pausa abajo'];
  if (/correr|skipping|talones|salt/i.test(n)) return ['Marcha rápida sin saltar', 'Ritmo vivo, sin parar'];
  const less = x?.track_mode === 'time' ? Math.max(10, Math.round((x.duration_target || 30) * 0.6)) + ' s' : Math.max(1, Math.round((x?.reps_max || 10) * 0.6)) + ' reps';
  const more = x?.track_mode === 'time' ? Math.round((x.duration_target || 30) * 1.3) + ' s' : Math.round((x?.reps_max || 10) * 1.3) + ' reps';
  return ['Versión suave: ' + less + ', con apoyo si hace falta', 'Versión exigente: ' + more + ', controlando cada repetición'];
};
const circuitEstimate = (ex, cfg) => {
  let work = 0, rest = 0;
  ex.forEach(x => { work += x.track_mode === 'time' ? (+x.duration_target || 0) : Math.round(((+x.reps_min || 0) + (+x.reps_max || 0)) / 2) * 3; });
  ex.forEach((x, i) => { if (i < ex.length - 1) rest += exRest(x); });
  return Math.round((work + rest) * cfg.rounds + cfg.roundRest * Math.max(0, cfg.rounds - 1));
};
/* v113 facilitadora: coste visible de la sesión antes de empezar.
   Estimación honesta (≈, redondeada a 5 min): trabajo + descanso prescrito
   entre series + colocarse/cambiar de ejercicio. Sin descanso prescrito se
   asumen 75 s; en circuito manda circuitEstimate con sus rondas. */
const sessionEstimateMin = (ex, cfg) => {
  if (!ex?.length) return 0;
  if (cfg) return Math.max(5, Math.round(circuitEstimate(ex, cfg) / 300) * 5);
  let sec = 0;
  ex.forEach(x => {
    const sets = Math.max(1, +x.sets || 1);
    const work = x.track_mode === 'time' ? (+x.duration_target || 30) : Math.max(30, Math.round(((+x.reps_min || 0) + (+x.reps_max || 0)) / 2) * 4);
    const rest = /\[\[VM-REST:\d+\]\]/.test(x.trainer_notes || '') || x.rest_seconds != null ? exRest(x) : 75;
    sec += sets * work + Math.max(0, sets - 1) * rest + 120;
  });
  return Math.max(10, Math.round(sec / 300) * 5);
};
const sessionMeta = (d) => {
  const ex = [...(d.workout_exercises || [])].sort((a, b) => a.exercise_order - b.exercise_order);
  const cfg = effectiveCfg(d, ex);
  const sets = cfg ? ex.length * cfg.rounds : ex.reduce((a, x) => a + Math.max(1, +x.sets || 1), 0);
  const mats = [...new Set(ex.flatMap(x => [...materialOf(x), ...(VARIANTS[parseVariant(x.variant).base] ? [VARIANTS[parseVariant(x.variant).base]] : [])]))].slice(0, 3);
  const bits = [`≈${sessionEstimateMin(ex, cfg)} min`, `${sets} serie${sets === 1 ? '' : 's'}`, `${ex.length} ejercicio${ex.length === 1 ? '' : 's'}`];
  return { ex, sets, mats, txt: bits.join(' · ') + (mats.length ? ' · ' + mats.join(' · ') : '') };
};
/* Chips de observación al cerrar: un toque en vez de escribir. */
const OBS_CHIPS = ['Todo bien', 'Me ha dolido', 'Material ocupado', 'Poco tiempo'];
const obsChipsHtml = () => `<div class="obschips" role="group" aria-label="Observaciones rápidas">${OBS_CHIPS.map(c => `<button type="button" class="obschip" data-obschip="${c}" aria-pressed="false">${c}</button>`).join('')}</div>`;
const bindObsChips = form => {
  if (!form) return;
  const ta = form.querySelector('textarea[name="obs"]'); if (!ta) return;
  const paint = () => form.querySelectorAll('[data-obschip]').forEach(b => { const on = ta.value.split('\n').map(x => x.trim()).includes(b.dataset.obschip); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  form.querySelectorAll('[data-obschip]').forEach(b => b.onclick = () => {
    const lines = ta.value.split('\n').map(x => x.trim()).filter(Boolean), c = b.dataset.obschip;
    ta.value = (lines.includes(c) ? lines.filter(x => x !== c) : [...lines, c]).join('\n');
    paint(); ta.dispatchEvent(new Event('input', { bubbles: true }));
  });
  paint();
};
// v73-helpers-end
const MUSCLE_GROUPS = ['Pecho', 'Espalda', 'Hombro', 'Bíceps', 'Tríceps', 'Core', 'Cuádriceps', 'Isquios', 'Glúteo', 'Gemelo', 'Cuerpo completo'];
const mgOpts = sel => '<option value="">Sin especificar</option>' + MUSCLE_GROUPS.map(x2 => `<option ${x2 === sel ? 'selected' : ''}>${x2}</option>`).join('');
const SIL = {
  chico: { img: (window.SILIMG || {}).chico || 'sil-chico.jpg', w: 2048, h: 1152, vb: { front: '335 30 565 1100', back: '1165 20 615 1120' }, z: {front:[["Hombro","532,232 505,240 482,262 474,295 480,318 505,305 528,300 538,270"],["Hombro","704,232 731,240 754,262 762,295 756,318 731,305 708,300 698,270"],["Pecho","545,270 585,245 614,248 616,300 612,345 585,352 555,345 540,320"],["Pecho","691,270 651,245 622,248 620,300 624,345 651,352 681,345 696,320"],["Bíceps","500,308 528,305 522,360 505,410 475,440 460,410 470,350"],["Bíceps","736,308 708,305 714,360 731,410 761,440 776,410 766,350"],["Cuádriceps","540,540 585,560 602,610 600,700 590,780 562,800 538,775 515,720 505,640 512,570"],["Cuádriceps","696,540 651,560 634,610 636,700 646,780 674,800 698,775 721,720 731,640 724,570"],["Gemelo","522,830 585,830 582,900 570,1000 535,1005 515,930"],["Gemelo","714,830 651,830 654,900 666,1000 701,1005 721,930"],["Core","538,350 570,342 618,340 666,342 698,350 705,420 700,490 670,520 618,585 568,520 535,490 532,420"]],back:[["Hombro","1382,235 1355,240 1332,262 1324,295 1330,318 1355,305 1380,300 1390,268"],["Hombro","1558,235 1585,240 1608,262 1616,295 1610,318 1585,305 1560,300 1550,268"],["Tríceps","1350,308 1378,305 1374,360 1358,410 1328,440 1310,410 1318,350"],["Tríceps","1590,308 1562,305 1566,360 1582,410 1612,440 1630,410 1622,350"],["Glúteo","1382,490 1440,480 1468,540 1472,605 1430,615 1390,605 1372,565"],["Glúteo","1558,490 1500,480 1472,540 1468,605 1510,615 1550,605 1568,565"],["Isquios","1380,625 1448,625 1452,700 1448,790 1412,800 1388,770 1372,700 1374,640"],["Isquios","1560,625 1492,625 1488,700 1492,790 1528,800 1552,770 1568,700 1566,640"],["Gemelo","1375,812 1440,812 1440,880 1426,950 1415,1000 1390,1000 1372,940 1370,870"],["Gemelo","1565,812 1500,812 1500,880 1514,950 1525,1000 1550,1000 1568,940 1570,870"],["Espalda","1390,240 1440,205 1500,205 1550,240 1562,290 1555,350 1548,420 1555,470 1530,485 1470,495 1410,485 1385,470 1390,420 1382,350 1376,290"]]} },
  chica: { img: (window.SILIMG || {}).chica || 'sil-chica.jpg', w: 1536, h: 1024, vb: { front: '180 15 360 995', back: '955 10 435 1005' }, z: {front:[["Hombro","302,206 279,206 254,217 246,242 251,267 276,258 288,236 301,217"],["Hombro","422,206 446,206 471,217 479,242 474,267 449,258 437,236 424,217"],["Pecho","305,217 359,220 361,258 355,295 341,319 316,323 294,304 285,282 282,261 288,239"],["Pecho","420,217 366,220 364,258 370,295 384,319 409,323 431,304 440,282 443,261 437,239"],["Bíceps","248,261 279,264 276,301 263,345 244,376 232,358 238,314 242,282"],["Bíceps","478,261 446,264 449,301 462,345 481,376 493,358 487,314 482,282"],["Cuádriceps","288,432 348,520 352,570 349,632 346,689 326,698 307,689 294,614 279,532 272,482"],["Cuádriceps","437,432 378,520 372,570 376,632 379,689 399,698 418,689 431,614 446,532 452,482"],["Gemelo","293,728 334,728 343,794 337,856 337,909 306,909 293,856 285,794"],["Gemelo","432,728 391,728 382,794 388,856 388,909 419,909 432,856 440,794"],["Core","316,326 363,319 410,326 426,361 435,420 438,429 369,517 359,523 348,517 288,429 291,420 301,361"]],back:[["Hombro","1101,202 1069,209 1055,229 1052,258 1063,267 1084,261 1101,236 1116,231"],["Hombro","1239,202 1271,209 1285,229 1288,258 1277,267 1256,261 1239,236 1224,231"],["Tríceps","1055,267 1086,267 1080,314 1074,361 1066,389 1051,382 1048,332 1049,289"],["Tríceps","1285,267 1254,267 1260,314 1266,361 1274,389 1289,382 1292,332 1291,289"],["Glúteo","1082,426 1069,495 1079,532 1104,545 1135,539 1169,520 1171,482 1154,442 1126,420 1101,419"],["Glúteo","1258,426 1271,495 1261,532 1236,545 1205,539 1171,520 1169,482 1186,442 1214,420 1239,419"],["Isquios","1075,546 1154,543 1156,629 1151,686 1114,706 1093,689 1079,629 1070,571"],["Isquios","1265,546 1186,543 1184,629 1189,686 1226,706 1247,689 1261,629 1270,571"],["Gemelo","1096,711 1139,709 1156,750 1156,800 1139,839 1121,850 1104,846 1087,821 1084,771 1089,736"],["Gemelo","1244,711 1201,709 1184,750 1184,800 1201,839 1219,850 1236,846 1253,821 1256,771 1251,736"],["Espalda","1152,148 1129,170 1104,202 1096,236 1092,295 1098,345 1101,398 1126,420 1154,442 1171,476 1169,476 1186,442 1214,420 1239,398 1242,345 1248,295 1244,236 1236,202 1211,170 1188,148"]]} },
};
function bodySvg(view, hasData, active, sil) {
  const s = SIL[sil] || SIL.chico;
  const shapes = s.z[view].map(([k, p]) => {
    const on = hasData.has(k), sel = active === k;
    const fill = sel ? 'var(--b)' : on ? 'var(--b)' : '#000', fo = sel ? '.72' : on ? '.5' : '0';
    return `<polygon data-mg="${esc(k)}" class="mgshape${on||sel?' on':''}" points="${p}" fill="${fill}" fill-opacity="${fo}"/>`;
  }).join('');
  const [vx, vy, vw, vh] = s.vb[view].split(' '), clipId = `silclip-${sil}-${view}`;
  return `<svg viewBox="${s.vb[view]}" class="bodysvg" preserveAspectRatio="xMidYMid meet"><defs><clipPath id="${clipId}"><rect x="${vx}" y="${vy}" width="${vw}" height="${vh}"/></clipPath></defs><g clip-path="url(#${clipId})"><image href="${s.img}" width="${s.w}" height="${s.h}"/>${shapes}</g></svg>`;
}
const tagBadge = p => (p.client_color || p.client_emoji) ? `<span class="ctag" style="background:${CLIENT_TAGS[p.client_color] || '#cbd5e1'}">${p.client_emoji ? esc(p.client_emoji) : ''}</span>` : '';
const THEMES = { azul: ['Azul', '#1e3a8a', '#2563eb', '#38bdf8', '#1d4ed8', '#e3edff'], verde: ['Verde', '#14532d', '#16a34a', '#4ade80', '#15803d', '#e4f5ea'], morado: ['Morado', '#4c1d95', '#7c3aed', '#a78bfa', '#6d28d9', '#eee8fd'], naranja: ['Naranja', '#9a3412', '#ea580c', '#fb923c', '#c2410c', '#fdeee0'], grafito: ['Grafito', '#111827', '#374151', '#6b7280', '#374151', '#eceff3'], rosa: ['Rosa', '#9d174d', '#db2777', '#f472b6', '#be185d', '#fde6f0'] };
const DK = { bg: '#0a0a0a', card: '#141414', m: '#a3a3a3', sf: '#1c1c1c', sf2: '#262626', bd: '#262626' };
const PRO = {
  azul: ['Azul', '#0b1a3a', '#1e40af', '#38bdf8', '#2563eb', '#0a0a0a'],
  verde: ['Verde', '#0b2a1a', '#15803d', '#4ade80', '#16a34a', '#0a0a0a'],
  lila: ['Lila', '#1e1245', '#6d28d9', '#c4b5fd', '#7c3aed', '#0a0a0a'],
  rojo: ['Rojo', '#3a0b0b', '#b91c1c', '#f87171', '#dc2626', '#0a0a0a'],
  rosa: ['Rosa', '#3b0a22', '#be185d', '#f472b6', '#db2777', '#0a0a0a'],
  negro: ['Plata', '#1c1c1c', '#3f3f46', '#d4d4d8', '#71717a', '#0a0a0a'],
  amarillo: ['Amarillo', '#2e2305', '#a16207', '#fde047', '#ca8a04', '#0a0a0a']
};
const rgba = (h, al) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${al})`; };
const L2D = { azul: 'azul', verde: 'verde', morado: 'lila', naranja: 'amarillo', grafito: 'negro', rosa: 'rosa' }, D2L = { azul: 'azul', verde: 'verde', lila: 'morado', rojo: 'naranja', rosa: 'rosa', negro: 'grafito', amarillo: 'naranja' };
const normTheme = k => k === 'neon' || k === 'pro' ? 'pro_azul' : (THEMES[k] || (k && k.startsWith('pro_') && PRO[k.slice(4)]) ? k : 'azul');
const applyTheme = k0 => {
  const k = normTheme(k0), dark = k.startsWith('pro_'), t = dark ? PRO[k.slice(4)] : THEMES[k], root = document.documentElement, r = root.style;
  ['--p1', '--p2', '--p3', '--b', '--bg1'].forEach((v, i) => r.setProperty(v, t[i + 1]));
  document.querySelector('meta[name=theme-color]').content = t[2];
  if (dark) { const v = DK; r.setProperty('--d', '#fff'); r.setProperty('--bg', v.bg); r.setProperty('--card', v.card); r.setProperty('--inputbg', v.card); r.setProperty('--border', '#2a2a2a'); r.setProperty('--m', v.m); r.setProperty('--sf', v.sf); r.setProperty('--sf2', v.sf2); r.setProperty('--bd', v.bd); root.dataset.mode = 'dark'; }
  else { ['--d', '--bg', '--card', '--inputbg', '--border', '--m', '--sf', '--sf2', '--bd'].forEach(v => r.removeProperty(v)); delete root.dataset.mode; }
  try { const o = {}; ['--p1', '--p2', '--p3', '--b', '--bg1', '--d', '--bg', '--card', '--inputbg', '--border', '--m', '--sf', '--sf2', '--bd'].forEach(n => { const x = r.getPropertyValue(n); if (x) o[n] = x; }); localStorage.setItem('vm_theme', JSON.stringify({ d: dark, v: o })); } catch (e) { /* sin caché */ }
};
const swatchesHtml = cur => { const dark = cur.startsWith('pro_'), reg = dark ? PRO : THEMES; return Object.entries(reg).map(([k, v]) => { const key = dark ? 'pro_' + k : k; return `<button type="button" class="swb ${cur === key ? 'on' : ''}" data-t="${key}" title="Color ${v[0]}" aria-label="Color ${v[0]}" aria-pressed="${cur === key}" style="background:${v[4]}"><span class="swlab" aria-hidden="true">${v[0]}</span></button>`; }).join(''); };
function ytId(u) { const m = u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/); return m ? m[1] : null; }
function driveId(u) { const m = u.match(/drive\.google\.com\/file\/d\/([\w-]+)/) || u.match(/[?&]id=([\w-]+)/); return m ? m[1] : null; }
const infoText = (name, desc, video, muscle) => {
  const d = cleanDesc(desc), head = muscle ? `**Trabaja:** ${muscle}\n\n` : '';
  if (d) return head + d + (safeUrl(video) ? '' : '\n\n**Sin vídeo todavía**\n- Empieza con poco peso o la versión más fácil.\n- Haz el movimiento despacio y controlado.\n- Para si notas dolor, no solo esfuerzo.\n- Si no lo tienes claro, pregunta a Víctor por WhatsApp antes de cargar más.');
  return head + '**Cómo hacerlo sin vídeo**\n1. Colócate cómodo y con el material a mano.\n2. Empieza con poco peso o la versión más fácil.\n3. Haz el movimiento despacio, sin tirones, y respira al esfuerzo.\n4. Para si notas dolor, no solo esfuerzo.\n5. Si no lo tienes claro, pregunta a Víctor por WhatsApp antes de cargar más.';
};
const infoAttrs = (name, desc, video, muscle) => `data-name="${esc(name || 'Información')}" data-muscle="${esc(muscle || '')}" data-info="${esc(infoText(name, desc, video, muscle))}"`;
function infoBtn(desc, name, video, muscle) {
  return `<button type="button" class="ibtn" ${infoAttrs(name, desc, video, muscle)} title="Información del ejercicio" aria-label="Información del ejercicio"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg></button>`;
}
function lastBtn(exId, sid) { return exId ? `<button type="button" class="ibtn" data-last="${esc(exId)}" data-sid="${esc(sid || '')}" title="Última vez" aria-label="Última vez"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></button>` : ''; }
function iconRow(desc, url, exId, sid, name, muscle) { const a = infoBtn(desc, name, url, muscle), b = videoIconBtn(url), c = lastBtn(exId, sid); return (a || b || c) ? `<span class="iconrow">${a}${b}${c}</span>` : ''; }
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-last]'); if (!b) return;
  const m = modal('<h3>Última vez</h3><p class="muted">Buscando…</p>', 'center'), card = m.querySelector('.mod');
  try {
    const L = await allRows(() => { let q = sb.from('set_logs').select('session_id,set_number,weight,reps,duration_seconds,variant,workout_exercises!inner(exercise_id),workout_sessions!inner(started_at,client_id,completed)').eq('workout_exercises.exercise_id', b.dataset.last).eq('workout_sessions.client_id', me.id).eq('workout_sessions.completed', true); if (b.dataset.sid) q = q.neq('session_id', b.dataset.sid); return q; });
    if (!L.length) { card.querySelector('p').textContent = 'Aún no tienes registros de este ejercicio.'; return; }
    const last = L.reduce((p, l) => l.workout_sessions.started_at > p ? l.workout_sessions.started_at : p, ''), S = L.filter(l => l.workout_sessions.started_at === last).sort((x, y) => x.set_number - y.set_number);
    const row = l => (l.duration_seconds ? fmtClock(l.duration_seconds) : `${fmtKg(l.weight)} kg × ${l.reps}`) + (parseVariant(l.variant).type !== 'normal' ? ' · ' + SET_TYPES[parseVariant(l.variant).type] : ''), v = parseVariant(S.find(l => l.variant)?.variant).base;
    const e1 = l => l.duration_seconds ? l.duration_seconds : (+l.weight) * (1 + Math.min(+l.reps, 12) / 30), top = arr => arr.reduce((p, l) => e1(l) > e1(p) ? l : p);
    const best = top(L.filter(l => parseVariant(l.variant).type !== 'calentamiento' && (!v || parseVariant(l.variant).base === v))), lastSet = S[S.length - 1];
    const show = k => {
      const set = k === 'best' ? best : lastSet, ts = set.workout_sessions.started_at, SS = L.filter(l => l.workout_sessions.started_at === ts).sort((x, y) => x.set_number - y.set_number), vv = parseVariant(SS.find(l => l.variant)?.variant).base;
      card.querySelector('#lvbody').innerHTML = `<p class="muted">${fd(ts)}${vv && VARIANTS[vv] ? ' · ' + esc(VARIANTS[vv]) : ''}</p><div class="lvlist">${SS.map(l => `<div class="${l === set ? 'hl' : ''}"><span>Serie ${l.set_number}</span><b>${row(l)}</b></div>`).join('')}</div>`;
      card.querySelectorAll('[data-lvs]').forEach(x => x.classList.toggle('on', x.dataset.lvs === k));
    };
    card.querySelector('p').outerHTML = `<div class="lv2"><button type="button" class="lvb" data-lvs="best"><small>Mejor serie</small><b>${row(best)}</b><em>${fdShort(best.workout_sessions.started_at)}</em></button><button type="button" class="lvb" data-lvs="last"><small>Última serie</small><b>${row(lastSet)}</b><em>${fdShort(last)}</em></button></div><div id="lvbody"></div>`;
    card.addEventListener('click', ev => { const t = ev.target.closest('[data-lvs]'); if (t) show(t.dataset.lvs); });
    show('last');
  } catch (er) { console.error(er); card.querySelector('p').textContent = 'No se ha podido cargar.'; }
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-info]'); if (!b) return;
  const name=b.dataset.name||'Información', muscle=b.dataset.muscle||'';
  const lp=libPoseFor(name), src=lp&&(window.POSES||{})[lp[0]];
  const back=/Espalda|Tríceps|Glúteo|Isquios|Gemelo/.test(muscle);
  const sil=typeof me!=='undefined'&&me?me.silueta:'chico';
  const hero=`<div class="exdetail-hero">${src?`<figure class="exdetail-avatar"><img src="${src}" alt="Avatar de Víctor haciendo ${esc(name)}"><figcaption>Así se hace</figcaption></figure>`:''}<figure class="exdetail-sil">${bodySvg(back?'back':'front',new Set(muscle?[muscle]:[]),muscle||null,sil)}<figcaption>${muscle?'Trabaja: '+esc(muscle):'Músculos'}</figcaption></figure></div>`;
  const mat=/polea/i.test(name)?'Polea':/m[aá]quina/i.test(name)?'Máquina':/smith/i.test(name)?'Smith':/goblet/i.test(name)?'Peso libre':/el[ií]ptica|bicicleta|bici|remo erg/i.test(name)?'Cardio':'';
  modal(`<div class="exdetail"><p class="ckick">Ejercicio</p><h3>${esc(name)}</h3><div class="exchips">${muscle?`<span>🎯 ${esc(muscle)}</span>`:''}${mat?`<span>🧰 ${mat}</span>`:''}${src?'<span>🎬 Con avatar</span>':''}</div>${hero}<div class="desc rich">${fmtRich(b.dataset.info)}</div></div>`);
});
const isGif = u => /\.gif(\?.*)?$/i.test(u);
const PLAYI = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';
const safeUrl = u => /^https:\/\//i.test(String(u || '')) ? u : '';
function videoBtn(url, cls = '') {
  url = safeUrl(url); if (!url) return '';
  if (isGif(url)) return `<button type="button" class="vlnk ${cls}" data-gif="${esc(url)}">${PLAYI} Ver GIF</button>`;
  const yt = ytId(url), dr = !yt && driveId(url);
  if (!yt && !dr) return `<a class="vlnk ${cls}" href="${esc(url)}" target="_blank" rel="noopener">${PLAYI} Ver vídeo</a>`;
  const src = yt ? `https://www.youtube.com/embed/${yt}?autoplay=1&playsinline=1` : `https://drive.google.com/file/d/${dr}/preview`;
  return `<button type="button" class="vlnk ${cls}" data-video="${esc(src)}">${PLAYI} Ver vídeo</button>`;
}
function videoIconBtn(url) {
  url = safeUrl(url); if (!url) return '';
  if (isGif(url)) return `<button type="button" class="ibtn" data-gif="${esc(url)}" title="Ver GIF" aria-label="Ver GIF"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></button>`;
  const yt = ytId(url), dr = !yt && driveId(url);
  if (!yt && !dr) return `<a class="ibtn" href="${esc(url)}" target="_blank" rel="noopener" title="Ver vídeo" aria-label="Ver vídeo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></a>`;
  const src = yt ? `https://www.youtube.com/embed/${yt}?autoplay=1&playsinline=1` : `https://drive.google.com/file/d/${dr}/preview`;
  return `<button type="button" class="ibtn" data-video="${esc(src)}" title="Ver vídeo" aria-label="Ver vídeo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></button>`;
}
document.addEventListener('click', e => {
  const g = e.target.closest('[data-gif]');
  if (g) { modal(`<div class="vwrap gifwrap"><img src="${g.dataset.gif}" alt="GIF del ejercicio"></div>`).classList.add('vmodal'); return; }
  const b = e.target.closest('[data-video]'); if (!b) return;
  const vsrc = b.dataset.video, isYt = vsrc.includes('youtube.com');
  const m = modal(`<div class="vwrap"><iframe src="${vsrc}" allow="${isYt ? 'autoplay; encrypted-media; fullscreen; picture-in-picture' : 'encrypted-media; fullscreen; picture-in-picture'}" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen frameborder="0"></iframe></div>`);
  m.classList.add('vmodal');
});
const monday = d => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x.toLocaleDateString('sv-SE'); };
const cc = c => (CATS[c] || ['', 'k-otro'])[1];

/* v120 · Rangos editables por extremo (Reps/RIR): en los modales con
   inputs r1/r2/i1/i2 (editar ejercicio en programar, base de sesión y
   base de semana, añadir varios y dosis en lote) cada extremo lleva su
   −/+ para dejar p. ej. 10–14 sin desplazar todo el rango. Mínimo ≤
   máximo siempre: al subir el mínimo empuja el máximo y viceversa. */
function enhanceRangeInputs(root){
  if(!root) return;
  const pairs=[['r1','r2'],['i1','i2']];
  const clamp=(inp,v)=>{const mn=+inp.min||0,mx=+inp.max||999;return Math.min(mx,Math.max(mn,v));};
  pairs.forEach(([a,b])=>{
    const ia=root.querySelector(`input[name="${a}"]`),ib=root.querySelector(`input[name="${b}"]`);
    if(!ia||!ib||ia.dataset.ranged) return;
    [ia,ib].forEach(inp=>{
      inp.dataset.ranged='1';
      const wrap=document.createElement('span');wrap.className='rangein';
      inp.parentNode.insertBefore(wrap,inp);wrap.appendChild(inp);
      const mk=(t,delta,lab)=>{const btn=document.createElement('button');btn.type='button';btn.className='rangebtn';btn.textContent=t;btn.setAttribute('aria-label',lab);
        btn.onclick=()=>{let v=clamp(inp,(+inp.value||0)+delta);inp.value=v;
          if(inp===ia&&+ib.value<v)ib.value=v; if(inp===ib&&+ia.value>v)ia.value=v;
          inp.dispatchEvent(new Event('input',{bubbles:true}));};
        return btn;};
      wrap.insertBefore(mk('−',-1,'Bajar'),inp);wrap.appendChild(mk('+',1,'Subir'));
    });
    ia.addEventListener('input',()=>{if(+ib.value<+ia.value)ib.value=ia.value;});
    ib.addEventListener('input',()=>{if(+ia.value>+ib.value)ia.value=ib.value;});
  });
}
function exModal(lib, x, save) {
  if (!lib.length) return toast('Primero crea ejercicios en la pestaña Ejercicios.');
  const isTime = x?.track_mode === 'time';
  const useMin = isTime && x.duration_target >= 60 && x.duration_target % 60 === 0;
  const n = (k, l, v, mn, mx) => `<label>${l}<input name="${k}" type="number" inputmode="numeric" min="${mn}" max="${mx}" required value="${v}"></label>`;
  const repsHtml = `<div class="g">${n('r1', 'Reps mín', x?.reps_min ?? 8, 1, 100)}${n('r2', 'Reps máx', x?.reps_max ?? 10, 1, 100)}${n('i1', 'RIR mín', x?.rir_min ?? 1, 0, 10)}${n('i2', 'RIR máx', x?.rir_max ?? 2, 0, 10)}</div>`;
  const timeHtml = `<div class="row"><label style="flex:1">Tiempo objetivo<input name="dt" type="number" inputmode="numeric" min="1" max="${useMin ? 60 : 3600}" required value="${useMin ? x.duration_target / 60 : (x?.duration_target ?? 30)}"></label><select name="dtu" style="width:auto;margin-left:8px"><option value="s" ${!useMin ? 'selected' : ''}>segundos</option><option value="m" ${useMin ? 'selected' : ''}>minutos</option></select></div><p class="muted"><small>El cliente verá un cronómetro con cuenta atrás para cada serie.</small></p>`;
  const m = modal(`<form id="xf"><h3>${x ? 'Editar' : 'Añadir'} ejercicio</h3><select name="ex">${exOpts(lib, x?.exercise_id)}</select>
   <div class="seg2"><label><input type="radio" name="mode" value="reps" ${!isTime ? 'checked' : ''}> Por repeticiones</label><label><input type="radio" name="mode" value="time" ${isTime ? 'checked' : ''}> Por tiempo (cronómetro)</label></div>
   ${n('s', 'Series', x?.sets ?? 3, 1, 12)}
   <label>Variante de material (opcional)<select name="variant"><option value="">Sin especificar</option>${Object.entries(VARIANTS).map(([k, l]) => `<option value="${k}" ${parseVariant(x?.variant).base === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
   <div id="repsBlock" style="${isTime ? 'display:none' : ''}">${repsHtml}</div>
   <div id="timeBlock" style="${isTime ? '' : 'display:none'}">${timeHtml}</div>
   <label>Peso objetivo (kg, opcional)<input name="load" type="number" inputmode="decimal" step="0.5" min="0" max="1000" value="${loadOf(x||{})??''}" placeholder="Ej. 40"></label><label>Descanso después de cada serie, en segundos<input name="rest" type="number" inputmode="numeric" min="0" max="600" value="${x ? exRest(x) : 20}"></label><textarea name="nt" placeholder="Notas del entrenador" maxlength="500">${esc(x ? cleanNote(x) : '')}</textarea><button>Guardar</button><p class="err" id="xe"></p></form>`);
  enhanceRangeInputs(m);
  m.querySelectorAll('input[name=mode]').forEach(r => r.onchange = () => {
    const t = r.value === 'time'; m.querySelector('#repsBlock').style.display = t ? 'none' : ''; m.querySelector('#timeBlock').style.display = t ? '' : 'none';
  });
  const r1i = m.querySelector('[name=r1]'), r2i = m.querySelector('[name=r2]'), i1i = m.querySelector('[name=i1]'), i2i = m.querySelector('[name=i2]');
  r1i.addEventListener('input', () => { if (+r2i.value < +r1i.value) r2i.value = r1i.value; });
  i1i.addEventListener('input', () => { if (+i2i.value < +i1i.value) i2i.value = i1i.value; });
  const dtSel = m.querySelector('[name=dtu]'), dtIn = m.querySelector('[name=dt]');
  dtSel.onchange = () => { const v0 = +dtIn.value || 0; dtIn.value = dtSel.value === 'm' ? Math.max(1, Math.round(v0 / 60)) : v0 * 60; dtIn.max = dtSel.value === 'm' ? 60 : 3600; };
  m.querySelector('#xf').onsubmit = async ev => {
    ev.preventDefault(); const f = new FormData(ev.target), v = k => +f.get(k), mode = f.get('mode'), nt0 = f.get('nt').trim(), keep = (String(x?.trainer_notes || '').match(/^\[\[VM-REPLY\|[^\]]*\]\].*$/gm) || []).join('\n'), load=v('load'), pv=parseVariant(x?.variant), variant=encodeVariant(f.get('variant')||'',pv.type,pv.sub,pv.subName), nt = (nt0 + ` [[VM-REST:${Math.min(600, Math.max(0, v('rest') || 0))}]]` + (load>0?` [[VM-LOAD:${load}]]`:'') + (keep ? '\n' + keep : '')).trim(), s2 = v('s'), exId = f.get('ex');
    let row;
    if (mode === 'time') {
      const raw = v('dt'), dt = f.get('dtu') === 'm' ? raw * 60 : raw;
      if (!raw || dt < 1 || dt > 3600) { unlockForm(ev.target); return (m.querySelector('#xe').textContent = 'El tiempo debe estar entre 1 segundo y 60 minutos.'); }
      row = { exercise_id: exId, sets: s2, track_mode: 'time', duration_target: dt, reps_min: 1, reps_max: 1, rir_min: 0, rir_max: 0, trainer_notes: nt, variant: variant || null };
    } else {
      if (v('r2') < v('r1') || v('i2') < v('i1')) { unlockForm(ev.target); return (m.querySelector('#xe').textContent = 'El máximo no puede ser menor que el mínimo.'); }
      row = { exercise_id: exId, sets: s2, track_mode: 'reps', duration_target: null, reps_min: v('r1'), reps_max: v('r2'), rir_min: v('i1'), rir_max: v('i2'), trainer_notes: nt, variant: variant || null };
    }
    try { await save(row); m.remove(); route(); }
    catch (er) { console.error(er); unlockForm(ev.target); m.querySelector('#xe').textContent = 'No se ha podido guardar. Revisa los datos.'; }
  };
}
const exOpts = (lib, sel) => Object.entries({ ...CATS, '': ['Otros'] }).map(([k, [n]]) => { const l = lib.filter(e => (e.category || '') === k); return l.length ? `<optgroup label="${n}">${l.map(e => `<option value="${e.id}" ${sel === e.id ? 'selected' : ''}>${esc(e.name)}${e.muscle_group ? ' · ' + esc(e.muscle_group) : ''}</option>`).join('')}</optgroup>` : ''; }).join('');
const RPE = [['😴', 'Muy fácil'], ['😄', 'Fácil'], ['🙂', 'Cómodo'], ['😌', 'Llevadero'], ['😐', 'Moderado'], ['😅', 'Exigente'], ['😓', 'Duro'], ['😩', 'Muy duro'], ['🥵', 'Casi al límite'], ['🤯', 'Máximo']];

/* ---------- v73 · PRIVACIDAD Y RGPD (texto en lenguaje llano) ---------- */
const PRIVACY_HTML = `<h3>Privacidad, en claro</h3><div class="desc rich">
<p><b>Quién guarda tus datos:</b> Víctor Martínez, tu entrenador. La app usa Supabase (base de datos y cuentas) solo para guardarlos; no se venden ni se usan para publicidad.</p>
<p><b>Qué se guarda:</b> tu nombre, apellidos y email; si los rellenas, tu teléfono, objetivo, días por semana, dónde entrenas, material y lesiones o limitaciones que quieras compartir con Víctor; tu entrenamiento programado; las series, pesos, repeticiones, esfuerzo (RPE), observaciones y comentarios que apuntas; tu check-in semanal (sueño, energía, molestias y peso si lo apuntas); y tus preferencias de la app (tema y figura).</p>
<p><b>Para qué:</b> programar y seguir tu entrenamiento. Nada más. Los datos de entrenamiento pueden decir cosas de tu salud, por eso solo los veis tú y tu entrenador.</p>
<p><b>Cuánto tiempo:</b> mientras seas cliente. Si pides borrar tu cuenta, se borran tu cuenta y tus registros.</p>
<p><b>Tus derechos:</b> puedes ver, corregir, descargar (Perfil → Descargar mis datos) y borrar tus datos (Perfil → Borrar mi cuenta). También puedes pedirlo a Víctor directamente. Si algo no te cuadra, puedes reclamar ante la Agencia Española de Protección de Datos.</p>
<p><b>En tu móvil:</b> la app guarda en el propio móvil tu sesión, borradores sin cobertura y preferencias para funcionar sin conexión.</p></div>`;
const privacyModal = () => modal(PRIVACY_HTML);
const consentKey = () => 'vm_consent_' + (me?.id || 'anon');
async function setConsent(on) {
  try { localStorage.setItem(consentKey(), on ? new Date().toISOString() : ''); } catch (e) {}
  /* Columna consent_at: la actualización de servidor pendiente. Si aún no existe, queda en el móvil
     y se reintentará; no se finge que está guardado en el servidor. */
  try { await ok(sb.from('profiles').update({ consent_at: on ? new Date().toISOString() : null }).eq('id', me.id)); return true; }
  catch (e) { console.error(e); return false; }
}
async function exportMyData() {
  const grab = async (table, col) => { try { return await allRows(() => sb.from(table).select('*').eq(col, me.id)); } catch (e) { console.error(e); return []; } };
  const data = { exportado_el: new Date().toISOString(), version_app: APP_VERSION, perfil: { nombre: me.nombre, apellidos: me.apellidos, email: me.email, rol: me.role, tema: me.theme, figura: me.silueta, telefono: me.contact_phone||null, objetivo: me.training_goal||null, dias_por_semana: me.training_days_per_week||null, donde_entrenas: me.training_place||null, material: me.equipment||null, limitaciones_compartidas: me.limitations||null },
    sesiones: await grab('workout_sessions', 'client_id'), descansos: await grab('rest_checks', 'client_id'), checkins: await fetchCheckins(me.id) };
  try { data.series = await allRows(() => sb.from('set_logs').select('*,workout_sessions!inner(client_id)').eq('workout_sessions.client_id', me.id)); } catch (e) { console.error(e); data.series = []; }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'mis-datos-entrenamiento.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function deleteAccountFlow() {
  const m = modal(`<h3>Borrar mi cuenta</h3><p>Se borrarán tu cuenta y tus registros de entrenamiento. <b>No se puede deshacer.</b></p>
   <p class="muted">Si quieres guardar una copia, descárgala antes desde Perfil.</p>
   <label class="flab">Escribe BORRAR para confirmar<input id="delword" autocomplete="off" autocapitalize="characters" placeholder="BORRAR"></label>
   <p class="err" id="delerr" role="alert"></p><button type="button" class="danger" id="delgo">Borrar mi cuenta y mis datos</button>`);
  m.querySelector('#delgo').onclick = async ev => {
    const E = m.querySelector('#delerr');
    if (m.querySelector('#delword').value.trim().toUpperCase() !== 'BORRAR') { E.textContent = 'Escribe BORRAR para confirmar.'; return; }
    ev.target.disabled = true; ev.target.textContent = 'Borrando…';
    try {
      const r = await sb.rpc('delete_my_account');
      if (r.error) throw r.error;
      try { Object.keys(localStorage).filter(k => k.includes(me.id) || k.startsWith('draft:') || k.startsWith('circuit:')).forEach(k => localStorage.removeItem(k)); } catch (e) {}
      m.remove(); await sb.auth.signOut(); toast('Cuenta borrada. Gracias por entrenar con Víctor.');
    } catch (e) {
      console.error(e); ev.target.disabled = false; ev.target.textContent = 'Borrar mi cuenta y mis datos';
      E.textContent = /delete_my_account|schema cache|PGRST202/i.test(e.message || '') || e.code === 'PGRST202'
        ? 'El borrado automático aún no está disponible. Pídeselo a Víctor y lo borrará él; no se ha borrado nada todavía.'
        : 'No se ha podido borrar. Inténtalo de nuevo o pídeselo a Víctor.';
    }
  };
}

// ---------- AUTH ----------
function authView(mode) {
  const invited = !!localStorage.getItem('inv');
  const reg = mode === 'reg' && invited;          /* sin invitación no hay registro */
  const request = mode === 'reg' && !invited;     /* sin invitación: solicitud clara */
  if (request) {
    html(`<div class="auth"><div class="authlogo" aria-hidden="true">VM</div><h1>Víctor Martínez</h1><p class="authsub">Entrenamiento personal · Tu salud no se negocia</p>
     <form id="f" class="card"><h3>Quiero entrenar con Víctor</h3>
     <p class="muted">Las cuentas son solo por invitación, para cuidar los datos de cada cliente. Deja tu solicitud y Víctor te enviará un enlace si hay plaza.</p>
     <label class="flab">Nombre<input name="n" required maxlength="80" autocomplete="name" placeholder="Tu nombre"></label>
     <label class="flab">Email<input name="e" type="email" required autocomplete="email" inputmode="email" autocapitalize="none" placeholder="tu@email.com"></label>
     <label class="flab">Mensaje (opcional)<textarea name="msg" maxlength="500" placeholder="Qué buscas, disponibilidad…"></textarea></label>
     <label class="checkrow"><input type="checkbox" name="ok" required><span>Acepto que Víctor use estos datos solo para responder a mi solicitud. <button type="button" class="linkbtn" id="priv">Ver privacidad</button></span></label>
     <button>Enviar solicitud</button><p id="m" class="err" role="alert"></p></form>
     <p class="c"><a href="#/">Ya tengo cuenta · Entrar</a></p></div>`);
    document.getElementById('priv').onclick = ev => { ev.preventDefault(); privacyModal(); };
    document.getElementById('f').onsubmit = async ev => {
      ev.preventDefault(); const f = new FormData(ev.target), m = document.getElementById('m'), btn = ev.target.querySelector('button');
      btn.disabled = true; m.textContent = '';
      try {
        const r = await sb.rpc('request_access', { p_nombre: f.get('n').trim(), p_email: f.get('e').trim().toLowerCase(), p_mensaje: f.get('msg').trim() || null });
        if (r.error) throw r.error;
        html('<div class="card"><h3>Solicitud enviada</h3><p>Gracias. Víctor te escribirá si hay plaza y te enviará tu enlace de invitación.</p><a href="#/">Volver a entrar</a></div>');
      } catch (e) {
        console.error(e); btn.disabled = false;
        m.textContent = /request_access|schema cache/i.test(e.message || '') || e.code === 'PGRST202'
          ? 'La solicitud automática aún no está activada. Pide a Víctor directamente tu enlace de invitación.'
          : 'No se ha podido enviar. Comprueba tu conexión e inténtalo de nuevo.';
      }
    };
    return;
  }
  html(`<div class="auth"><div class="authlogo" aria-hidden="true">VM</div><h1>Víctor Martínez</h1><p class="authsub">Entrenamiento personal · Tu salud no se negocia</p><form id="f" class="card">
    ${reg ? '<p class="muted">Has abierto un enlace de invitación. Crea tu cuenta y quedarás asignado a Víctor.</p><label class="flab">Nombre<input name="n" placeholder="Nombre" required maxlength="80" autocomplete="given-name"></label><label class="flab">Apellidos<input name="a" placeholder="Apellidos" required maxlength="120" autocomplete="family-name"></label>' : ''}
    <label class="flab">Email<input name="e" type="email" placeholder="tu@email.com" required autocomplete="email" inputmode="email" autocapitalize="none"></label>
    ${mode === 'forgot' ? '' : `<label class="flab">Contraseña<input name="p" type="password" placeholder="Mín. 8 caracteres" minlength="8" required autocomplete="${reg ? 'new-password' : 'current-password'}"></label>`}
    ${reg ? '<label class="checkrow"><input type="checkbox" name="ok" required><span>Acepto que Víctor guarde mi entrenamiento para programarlo y seguirlo. <button type="button" class="linkbtn" id="priv">Ver privacidad</button></span></label>' : ''}
    ${mode==='forgot'?'':`<details class="invmanual"><summary>Tengo un enlace o código de invitación</summary><label class="flab">Pégalo aquí<input name="invcode" placeholder="Enlace o código de Víctor" autocomplete="off"></label></details>`}
    <button>${{ login: 'Entrar', reg: 'Crear cuenta', forgot: 'Enviar enlace' }[mode]}</button><p id="m" class="err" role="alert"></p></form>
    <p class="c">${mode === 'login' ? `<a href="#/registro">${invited ? 'Crear cuenta con mi invitación' : 'Quiero entrenar · Solicitar acceso'}</a> · <a href="#/olvido">¿Has olvidado tu contraseña?</a>` : '<a href="#/">Volver a entrar</a>'}</p></div>`);
  const pv = document.getElementById('priv'); if (pv) pv.onclick = ev => { ev.preventDefault(); privacyModal(); };
  document.getElementById('f').onsubmit = async ev => {
    ev.preventDefault(); const f = new FormData(ev.target), m = document.getElementById('m'), btn = ev.target.querySelector('button'); m.textContent = ''; m.className = 'err'; btn.disabled = true;
    const email = String(f.get('e') || '').trim().toLowerCase(); const ic=inviteCode(f.get('invcode')); if(ic) try{localStorage.setItem('inv',ic)}catch(e){}
    try {
      if (mode === 'login') await ok(sb.auth.signInWithPassword({ email, password: f.get('p') }));
      else if (reg) {
        const r = await ok(sb.auth.signUp({ email, password: f.get('p'), options: { data: { nombre: f.get('n').trim(), apellidos: f.get('a').trim(), consent_at: new Date().toISOString() } } }));
        try { localStorage.setItem('vm_consent_pending', new Date().toISOString()); } catch (e) {}
        if (!r.session) html('<div class="card"><p>Revisa tu email para confirmar la cuenta y después inicia sesión.</p><a href="#/">Ir a entrar</a></div>');
      } else { await ok(sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); m.className = 'ok'; m.textContent = 'Si el email existe, recibirás un enlace para recuperar la contraseña.'; }
    } catch (e) { console.error(e); m.textContent = aerr(e); } finally { btn.disabled = false; }
  };
}
function recView() {
  html('<div class="auth"><div class="authlogo" aria-hidden="true">VM</div><h1>Nueva contraseña</h1><form id="f" class="card"><label class="flab">Nueva contraseña<input name="p" type="password" minlength="8" placeholder="Mín. 8 caracteres" required autocomplete="new-password"></label><button>Guardar</button><p id="m" class="err" role="alert"></p></form></div>');
  document.getElementById('f').onsubmit = async ev => {
    ev.preventDefault();
    try { await ok(sb.auth.updateUser({ password: new FormData(ev.target).get('p') })); rec = false; toast('Contraseña actualizada'); location.hash = '#/'; me = null; boot(); }
    catch (e) { console.error(e); document.getElementById('m').textContent = aerr(e); }
  };
}
sb.auth.onAuthStateChange((ev) => {
  if (ev === 'PASSWORD_RECOVERY') { rec = true; recView(); return; }
  if (ev === 'SIGNED_OUT') { me = null; setTimeout(route, 0); }
  else if (ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION') setTimeout(boot, 0);
});
const q = new URLSearchParams(location.search).get('invite'); if (q) { localStorage.setItem('inv', q); history.replaceState(null, '', location.pathname + location.hash); }
let booting = false;
async function boot() {
  if (booting) return; booting = true;
  try {
    if (rec) return;
    const { data: { session }, error: se0 } = await sb.auth.getSession(); if (se0) throw se0; loadMilestone('session');
    if (!session) { me = null; loadMilestone('data'); return route(); }
    if (me && me.id === session.user.id) return;
    const pid = session.user.id, load = () => ok(sb.from('profiles').select('*').eq('id', pid).single());
    me = await load(); loadMilestone('data');
    const inv = localStorage.getItem('inv'); localStorage.removeItem('inv');
    if (inv && me.role === 'CLIENT' && !me.trainer_id) {
      const r = await sb.rpc('accept_invitation', { p_code: inv });
      if (!r.error) me = await load();
      else if (isNetErr(r.error)) { localStorage.setItem('inv', inv); toast('No se ha podido usar la invitación. Comprueba tu conexión e inténtalo de nuevo.'); }
      else { console.error(r.error); toast('Esta invitación ya se ha usado, ha caducado o no es válida. Pide un enlace nuevo a Víctor.'); }
    }
    applyTheme(me.theme);
    try { if (localStorage.getItem('vm_consent_pending')) { localStorage.removeItem('vm_consent_pending'); setConsent(true); } } catch (e) {}
    flushQueue();
    route();
  } catch (e) { fail(e); } finally { booting = false; }
}

// ---------- ROUTER ----------
let navKey = '', navIdx = -1, pageDir = 0;
function nav() {
  document.body.dataset.role = me ? me.role : '';
  document.getElementById('top').style.display = me ? 'flex' : 'none';
  const el = document.getElementById('nav'); if (!me) { el.style.display = 'none'; navKey = ''; navIdx = -1; return; }
  const t = me.role === 'TRAINER', l = t ? [['', 'Clientes'], ['seg', 'Hoy'], ['ej', 'Ejercicios'], ['bases', 'Bases'], ['pagos', 'Pagos']] : [['', 'Inicio'], ['hist', 'Historial'], ['ej', 'Ejercicios'], ['perfil', 'Perfil']];
  const IC = { Inicio: '<path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', Historial: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', Ejercicios: '<path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/>', Perfil: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>', Clientes: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2.5.7 4 2.7 4 6"/>', Hoy: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', Bases: '<path d="M12 3 3 8l9 5 9-5-9-5zM3 13l9 5 9-5"/>', Pagos: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>' };
  const cur = location.hash.split('/')[1] || '', ai = l.findIndex(([k]) => k === cur), key = me.role + ':' + l.map(x => x[1]).join('|');
  el.style.display = 'flex';
  if (key !== navKey) { /* barra persistente: el indicador se desliza entre pestañas */
    navKey = key; navIdx = -1;
    el.innerHTML = '<i class="navind" aria-hidden="true"></i>' + l.map(([k, n]) => `<a href="#/${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg><span>${n}</span></a>`).join('');
  }
  pageDir = (ai >= 0 && navIdx >= 0 && ai !== navIdx) ? Math.sign(ai - navIdx) : 0;
  if (ai >= 0) navIdx = ai;
  el.style.setProperty('--navn', l.length);
  const ind = el.querySelector('.navind'); if (ind) ind.style.transform = 'translateX(' + Math.max(ai, 0) * 100 + '%)';
  el.classList.toggle('noind', ai < 0);
  [...el.querySelectorAll('a')].forEach((a, i) => { a.classList.toggle('on', i === ai); if (i === ai) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}
let navTok = 0;
let lastHash='';
async function route() {
  if (rec) return; $app.onclick = null; const keepY=location.hash===lastHash?window.scrollY:0;
  const tok = ++navTok;
  (window.__vmTimers || []).forEach(t => clearInterval(t.int || t)); window.__vmTimers = [];
  const h = location.hash.slice(2).split('/'); if (h[0] !== 'sesion') releaseAwake();
  if (!me) { nav(); return authView(h[0] === 'registro' ? 'reg' : h[0] === 'olvido' ? 'forgot' : 'login'); }
  nav(); html('<div class="skel" role="status" aria-label="Cargando"><i></i><i></i><i></i></div>');
  const V = me.role === 'TRAINER' ? T : C, fn = V[h[0] || 'home'] || (h[0] === 'ver' ? ver : h[0] === 'perfil' ? perfil : V.home);
  try { await fn(h); } catch (e) { if (tok === navTok) fail(e); return; }
  if (tok !== navTok) return; /* una vista lenta no pisa a la siguiente */
  lastHash=location.hash; window.scrollTo(0, keepY);
}
window.addEventListener('hashchange', route);

// ---------- COMPARTIDAS ----------
const TIC = { home: '<path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', dumb: '<path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/>', book: '<path d="M4 19V5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2 2 2 0 0 0 2 2h13"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>' };
const tIc = k => `<span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true">${TIC[k]}</svg></span>`;
const WA_IC = '<span class="waic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.4A8.5 8.5 0 1 1 21 11.5z"/><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01"/></svg></span>';
const RPEBAR = '<div class="rpebar"></div><div class="rpel"><span>1 · muy fácil</span><span>10 · máximo</span></div>';

/* ---------- v74 · COPIAR/MESOCICLO, CUMPLIMIENTO, CHECK-IN, COMENTARIOS,
   RESUMEN, RECORDATORIO, PROGRESO, EXPORTAR Y ONBOARDING ----------
   Sin migración: copiar usa las tablas actuales; check-in viaja en
   rest_checks con marcador vmcheck: si weekly_checkins aún no existe;
   comentarios viajan en observations/trainer_notes con marcadores si
   session_comments aún no existe; recordatorio y onboarding viven en el
   móvil. El la actualización de servidor  crea las tablas/columnas
   definitivas y queda PENDIENTE de ejecutar con copia y prueba RLS. */
// v74-helpers-start · funciones puras (probadas en tests/v74.test.mjs con mocks)
const v74AddDays = (d, n) => { const x = new Date(String(d).slice(0, 10) + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('sv-SE'); };
const v74Monday = d => { const x = new Date(String(d).slice(0, 10) + 'T12:00:00'); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x.toLocaleDateString('sv-SE'); };
const v74WdIdx = n => { const s = String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'].findIndex(x => s.startsWith(x)); };
const v74DayDate = (weekStart, dayName) => { const k = v74WdIdx(dayName), s = (new Date(String(weekStart).slice(0, 10) + 'T12:00:00').getDay() + 6) % 7; return k < 0 ? String(weekStart).slice(0, 10) : v74AddDays(weekStart, (k - s + 7) % 7); };
const v74LoadOf = notes => { const m = String(notes || '').match(/\[\[VM-LOAD:([\d.]+)\]\]/); return m ? +m[1] : null; };
const v74StripMarkers = t => String(t || '').replace(/\s*\[\[VM-(LOAD:[\d.]+|REST:\d+)\]\]\s*/g, ' ').replace(/^\[\[VM-REPLY\|[^\]]*\]\].*$/gm, '').trim();
/* Progresión editable de un ejercicio en la semana i (0 = primera copiada).
   +kg solo si hay carga base conocida (marcador VM-LOAD o último registro);
   si no, queda nota en claro para que el entrenador la ajuste al revisar. */
const v74ProgExercise = (x, i, p, baseLoad) => {
  const sets = Math.min(20, Math.max(1, (+x.sets || 1) + i * (+p.addSets || 0)));
  const rMin = Math.min(100, (+x.reps_min || 1) + i * (+p.addReps || 0));
  const rMax = Math.min(100, Math.max(rMin, (+x.reps_max || rMin) + i * (+p.addReps || 0)));
  const base = v74LoadOf(x.trainer_notes) ?? (baseLoad != null ? +baseLoad : null);
  const load = (p.addKg && base != null && base > 0) ? Math.round((base + i * +p.addKg) * 100) / 100 : (i === 0 ? base : null);
  const restM=String(x.trainer_notes||'').match(/\[\[VM-REST:\d+\]\]/); let notes = v74StripMarkers(x.trainer_notes); if(restM)notes=(notes+' '+restM[0]).trim();
  if (load != null && load > 0) notes = (notes + ` [[VM-LOAD:${load}]]`).trim();
  else if (p.addKg && i > 0) notes = (notes + ` Progresión: +${Math.round(i * p.addKg * 10) / 10} kg respecto a la primera semana copiada.`).trim();
  return { exercise_id: x.exercise_id, exercise_order: x.exercise_order, sets, reps_min: x.track_mode === 'time' ? x.reps_min : rMin, reps_max: x.track_mode === 'time' ? x.reps_max : rMax, rir_min: x.rir_min, rir_max: x.rir_max, trainer_notes: notes || null, track_mode: x.track_mode || 'reps', duration_target: x.duration_target ?? null, variant: x.variant ?? null, target_weight: load, _name: x.exercises?.name || '' };
};
/* Plan de copia: mode 'repeat' repite la semana origen; 'sequence' copia las
   semanas siguientes desde el origen (si faltan, repite la última). */
const v74PlanWeeks = (sourceWeeks, opts) => {
  const weeks = Math.min(8, Math.max(1, +opts.weeks || 1)), plan = [];
  for (let i = 0; i < weeks; i++) {
    const src = opts.mode === 'sequence' ? sourceWeeks[Math.min(i, sourceWeeks.length - 1)] : sourceWeeks[0];
    plan.push({ week_start: v74AddDays(v74Monday(opts.start), i * 7), source_week_number: src.week_number,
      days: [...(src.workout_days || [])].sort((a, b) => a.day_order - b.day_order).map(d => ({ day_name: d.day_name, title: String(d.title || '').replace(/\s*\[\[VM-REPLY\|.*$/, ''), day_order: d.day_order,
        exercises: [...(d.workout_exercises || [])].sort((a, b) => a.exercise_order - b.exercise_order).map(x => v74ProgExercise(x, i, opts, opts.baseLoads?.[x.exercise_id])) })) });
  }
  return plan;
};
/* Cumplimiento de una semana: hechas / debidas hasta hoy, perdidas y RPE medio */
const v74Compliance = (week, sessions, todayStr) => {
  if (!week) return { planned: 0, due: 0, done: 0, missed: 0, pending: 0, rpeAvg: null, pct: null };
  const doneIds = new Set(sessions.map(s => s.workout_day_id)), days = week.workout_days || [];
  let due = 0, done = 0, missed = 0;
  days.forEach(d => { const fecha = v74DayDate(week.week_start, d.day_name), isDone = doneIds.has(d.id);
    if (isDone) done++;
    if (fecha < todayStr || (fecha === todayStr && isDone)) { due++; if (!isDone) missed++; } });
  const wkSes = sessions.filter(s => days.some(d => d.id === s.workout_day_id) && s.rpe);
  return { planned: days.length, due, done, missed, pending: days.length - done, rpeAvg: wkSes.length ? Math.round(wkSes.reduce((a, s) => a + s.rpe, 0) / wkSes.length * 10) / 10 : null, pct: due ? Math.min(100,Math.round(done / due * 100)) : null };
};
const v74Trend = (pts, weeks, todayStr) => {
  const clean = (pts || []).filter(p => p.w > 0).sort((a, b) => a.d < b.d ? -1 : 1);
  if (clean.length < 2) return null;
  const last = clean[clean.length - 1], cut = v74AddDays(String(last.d).slice(0, 10), -weeks * 7);
  const before = clean.filter(p => String(p.d).slice(0, 10) <= cut);
  if (!before.length) return null;
  const ref = before[before.length - 1];
  return { pct: ref.w ? Math.round((last.w - ref.w) / ref.w * 1000) / 10 : null, diff: Math.round((last.w - ref.w) * 10) / 10, from: ref.w, to: last.w };
};
const v74SetsByMuscle = (logs, weekStart) => {
  const end = v74AddDays(weekStart, 6), out = {};
  (logs || []).forEach(l => { const d = String(l.d || '').slice(0, 10); if (d < weekStart || d > end || l.type === 'calentamiento') return; const mg = l.mg || 'Sin especificar'; out[mg] = (out[mg] || 0) + 1; });
  return out;
};
const v74EncodeCheckin = c => 'vmcheck:' + encodeURIComponent(JSON.stringify({ s: c.sleep, e: c.energy, m: c.discomfort || '', n: c.note || '', w: c.weight_kg ?? null }));
const v74DecodeCheckin = (activity, weekStart, clientId) => {
  if (!String(activity || '').startsWith('vmcheck:')) return null;
  try { const o = JSON.parse(decodeURIComponent(String(activity).slice(8))); return { client_id: clientId, week_start: weekStart, sleep: o.s, energy: o.e, discomfort: o.m || '', note: o.n || '', weight_kg: o.w ?? null }; } catch (e) { return null; }
};
const v74ParseComments = obs => String(obs || '').split('\n').map(l => { const m = l.match(/^\[\[VM-CMT\|([^\]|]*)\|([^\]]*)\]\]\s?(.*)$/); return m ? { workout_exercise_id: m[1] === '-' ? null : m[1], created_at: m[2], body: m[3], author_role: 'CLIENT' } : null; }).filter(Boolean);
const v74StripComments = obs => String(obs || '').split('\n').filter(l => !/^\[\[VM-CMT\|/.test(l)).join('\n').trim();
const v74ParseReplies = text => String(text || '').split('\n').map(l => { const m = l.match(/\[\[VM-REPLY\|([^\]|]*)\|([^\]|]*)\]\]\s?(.*)$/); return m ? { session_id: m[1], workout_exercise_id: m[2] === '-' ? null : m[2], body: m[3], author_role: 'TRAINER' } : null; }).filter(Boolean);
const v74ReminderDue = (lastDate, todayStr, days) => {
  if (!days || +days <= 0) return null;
  if (!lastDate) return { days: null, due: true };
  const diff = Math.round((new Date(todayStr + 'T12:00:00') - new Date(String(lastDate).slice(0, 10) + 'T12:00:00')) / 864e5);
  return { days: diff, due: diff >= +days };
};
const v74CsvCell = v => { const s = String(v ?? ''); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const v74BuildCsv = rows => rows.map(r => r.map(v74CsvCell).join(';')).join('\r\n');
const v74PrsInWeek = (logs, weekStart) => {
  const end = v74AddDays(weekStart, 6), bestBefore = {}, prs = [];
  const e1 = l => l.w * (1 + Math.min(l.r, 12) / 30);
  [...(logs || [])].filter(l => l.w > 0 && l.r > 0 && l.type !== 'calentamiento').sort((a, b) => a.d < b.d ? -1 : 1).forEach(l => {
    const d = String(l.d).slice(0, 10), v = e1(l);
    if (d < weekStart) { if (!(bestBefore[l.exercise_id] >= v)) bestBefore[l.exercise_id] = v; }
    else if (d <= end && bestBefore[l.exercise_id] && v > bestBefore[l.exercise_id] + 0.01) { prs.push({ exercise_id: l.exercise_id, name: l.name, w: l.w, r: l.r, d }); bestBefore[l.exercise_id] = v; }
  });
  return prs;
};
const v74WeightSeries = checkins => (checkins || []).filter(c => c.weight_kg > 0).map(c => ({ d: c.week_start, w: +c.weight_kg, r: 0 })).sort((a, b) => a.d < b.d ? -1 : 1);
// v74-helpers-end

const loadOf = x => x?.target_weight ?? v74LoadOf(x?.trainer_notes);
const fmtKg = v => String(Math.round(+v * 100) / 100).replace('.', ',');
const normCheckin = r => ({ client_id: r.client_id, week_start: String(r.week_start).slice(0, 10), sleep: r.sleep ?? r.sleep_score, energy: r.energy ?? r.energy_score, discomfort: r.discomfort || '', note: r.note || '', weight_kg: r.weight_kg ?? null });
async function fetchCheckins(cid) {
  try { return (await allRows(() => sb.from('weekly_checkins').select('*').eq('client_id', cid))).map(normCheckin).sort((a, b) => a.week_start < b.week_start ? 1 : -1); }
  catch (e) { /* tabla aún no creada: marcador compatible en rest_checks */ }
  try { const rows = await ok(sb.from('rest_checks').select('check_date,activity').eq('client_id', cid));
    return rows.map(r => v74DecodeCheckin(r.activity, r.check_date, cid)).filter(Boolean).sort((a, b) => a.week_start < b.week_start ? 1 : -1); }
  catch (e) { console.error(e); }
  if (cid === me?.id) { try { return JSON.parse(localStorage.getItem('vm_checkins_' + cid) || '[]'); } catch (e) {} }
  return [];
}
async function fetchAllCheckins() {
  try { return (await allRows(() => sb.from('weekly_checkins').select('*'))).map(normCheckin); } catch (e) {}
  try { const rows = await ok(sb.from('rest_checks').select('client_id,check_date,activity'));
    return rows.map(r => v74DecodeCheckin(r.activity, r.check_date, r.client_id)).filter(Boolean); } catch (e) { console.error(e); return []; }
}
async function saveCheckin(c) {
  const row = { client_id: me.id, week_start: c.week_start, sleep_score: c.sleep, energy_score: c.energy, discomfort: c.discomfort || null, note: c.note || null, weight_kg: c.weight_kg };
  try { await ok(sb.from('weekly_checkins').upsert(row, { onConflict: 'client_id,week_start' })); return 'server'; } catch (e) { /* fallback compatible */ }
  try {
    await ok(sb.from('rest_checks').delete().eq('client_id', me.id).eq('check_date', c.week_start).like('activity', 'vmcheck:%'));
    await ok(sb.from('rest_checks').insert({ client_id: me.id, check_date: c.week_start, activity: v74EncodeCheckin(c) }));
    return 'compatible';
  } catch (e) { console.error(e); }
  try { const k = 'vm_checkins_' + me.id, list = JSON.parse(localStorage.getItem(k) || '[]').filter(x => x.week_start !== c.week_start); list.push({ ...c, client_id: me.id }); localStorage.setItem(k, JSON.stringify(list)); } catch (e) {}
  return 'local';
}
const CHECKIN_SCALE = [['1', 'Mal'], ['2', 'Regular'], ['3', 'Bien'], ['4', 'Muy bien'], ['5', 'Genial']];
const checkinCardHtml = (mine) => `<div class="card v74card" id="ckcard"><h3>Check-in de la semana · 30 segundos</h3>
 ${mine ? `<p class="muted">Hecho esta semana: sueño ${mine.sleep}/5 · energía ${mine.energy}/5${mine.discomfort ? ' · molestias: ' + esc(mine.discomfort) : ''}${mine.weight_kg ? ' · ' + fmtKg(mine.weight_kg) + ' kg' : ''}. Puedes cambiarlo cuando quieras.</p>` : '<p class="muted">Cuéntale a Víctor cómo vas. Solo lo veis tú y él.</p>'}
 <form id="ckform"><div class="g">
  <label class="flab">Sueño<select name="sleep" required><option value="" ${!mine?'selected':''}>Elige</option>${CHECKIN_SCALE.map(([v, l]) => `<option value="${v}" ${mine?.sleep == v ? 'selected' : ''}>${v} · ${l}</option>`).join('')}</select></label>
  <label class="flab">Energía<select name="energy" required><option value="" ${!mine?'selected':''}>Elige</option>${CHECKIN_SCALE.map(([v, l]) => `<option value="${v}" ${mine?.energy == v ? 'selected' : ''}>${v} · ${l}</option>`).join('')}</select></label>
  <label class="flab">Molestias<select name="discomfort">${['Sin molestias', 'Leves', 'Moderadas', 'Fuertes'].map(v => `<option ${mine?.discomfort === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
  <label class="flab">Peso (opcional, kg)<input name="weight" type="number" inputmode="decimal" step="0.1" min="30" max="300" placeholder="Ej. 72,5" value="${mine?.weight_kg ?? ''}"></label></div>
  <label class="flab">Algo que contar (opcional)<input name="note" maxlength="300" placeholder="Ej. me duele un poco la rodilla derecha" value="${esc(mine?.note || '')}"></label>
  <button class="v74btn">${mine ? 'Actualizar check-in' : 'Enviar check-in'}</button></form></div>`;
function bindCheckin() {
  const f = document.getElementById('ckform'); if (!f) return;
  f.onsubmit = async ev => { ev.preventDefault(); const fd2 = new FormData(f), w = parseFloat(String(fd2.get('weight')).replace(',', '.'));
    const btn = f.querySelector('button'); btn.disabled = true;
    const mode = await saveCheckin({ week_start: monday(today()), sleep: +fd2.get('sleep'), energy: +fd2.get('energy'), discomfort: fd2.get('discomfort'), note: fd2.get('note').trim(), weight_kg: Number.isFinite(w) ? w : null });
    toast(mode === 'local' ? 'Guardado solo en este móvil por ahora.' : 'Check-in guardado. ¡Gracias!'); btn.disabled=false; btn.textContent='Actualizar check-in'; };
}
const reminderDays = () => { const v = localStorage.getItem('vm_remind_' + (me?.id || '')); return v === null ? 4 : +v; };
const reminderCardHtml = (lastDate) => {
  const r = v74ReminderDue(lastDate, today(), reminderDays());
  if (!r?.due) return '';
  return `<div class="card v74card remind"><b>${r.days === null ? 'Cuando quieras, empezamos 💪' : `Hace ${r.days} ${r.days===1?'día':'días'} de tu último entreno`}</b>
   <p class="muted">Sin presión: una sesión corta también cuenta. Si esta semana no puedes, díselo a Víctor y lo ajustáis.</p>
   <div class="v74row"><a class="btn v74btn" href="#/hist">Ver mi historial</a><button type="button" class="ghost v74btn" id="remindoff">No recordármelo</button></div></div>`;
};
function bindReminder() { const b = document.getElementById('remindoff'); if (b) b.onclick = () => { try { localStorage.setItem('vm_remind_' + me.id, '0'); } catch (e) {} toast('Recordatorio desactivado. Puedes reactivarlo en Perfil.'); route(); }; }
function onboardingIfNew(sesCount) {
  if (me.role !== 'CLIENT' || sesCount > 0) return;
  const k = 'vm_onb_' + me.id;
  try { if (localStorage.getItem(k)) return; } catch (e) { return; }
  const steps = [['📅','1 · Tu semana', 'En Inicio verás tus días: el color de tu tema es entreno por hacer, verde es hecho y gris es descanso. Toca un día para ver su tarjeta.'],
    ['🏋️','2 · Entrenar sin pensar', 'Pulsa «Empezar sesión», toca una serie y anota peso y repeticiones. Al terminarla pulsa «Hecha» y el descanso arranca solo.'],
    ['💬','3 · Cuéntanos cómo vas', 'Al final, si quieres, dinos cómo de duro ha sido (1–10) y deja un comentario si algo te molesta. Es opcional. En Perfil puedes dejar, si quieres, tu teléfono, objetivo, material y limitaciones para que solo los vea Víctor.']];
  let i = 0;
  const m = modal(`<div id="onb"></div>`, 'center');
  new MutationObserver((_, ob) => { if (!document.body.contains(m)) { ob.disconnect(); try { localStorage.setItem(k, new Date().toISOString()); } catch (e) {} } }).observe(document.body, { childList: true });
  const paint = () => { m.querySelector('#onb').innerHTML = `<div class="onbhero"><span class="onbicon" aria-hidden="true">${steps[i][0]}</span><p class="muted">Bienvenido/a, ${esc(String(me.nombre).split(' ')[0])} · paso ${i + 1} de 3</p><div class="onbdots" aria-hidden="true">${steps.map((_,j)=>`<i class="${j<=i?'on':''}"></i>`).join('')}</div></div><h3>${steps[i][1]}</h3><p>${steps[i][2]}</p>
    <div class="v74row"><button type="button" class="ghost v74btn" id="onbskip">Saltar</button><button type="button" class="v74btn" id="onbnext">${i === 2 ? '¡Empezar!' : 'Siguiente'}</button></div>`;
    const done = () => { try { localStorage.setItem(k, new Date().toISOString()); } catch (e) {} try { sb.from('profiles').update({ onboarded_at: new Date().toISOString() }).eq('id', me.id).then(() => {}, () => {}); } catch (e) {} m.remove(); };
    m.querySelector('#onbskip').onclick = done;
    m.querySelector('#onbnext').onclick = () => { if (i < 2) { i++; paint(); } else done(); }; };
  paint();
}
async function fetchHistory(cid) {
  const [ses, logs, cks] = await Promise.all([
    allRows(() => sb.from('workout_sessions').select('id,completed_at,rpe,observations,workout_days(day_name,title)').eq('client_id', cid).eq('completed', true)),
    allRows(() => sb.from('set_logs').select('set_number,weight,reps,duration_seconds,variant,workout_exercises(exercises(name,muscle_group)),workout_sessions!inner(client_id,completed,completed_at,rpe,observations,workout_days(day_name,title))').eq('workout_sessions.client_id', cid).eq('workout_sessions.completed', true)),
    fetchCheckins(cid)]);
  return { ses, logs, cks };
}
async function exportHistory(cid, name, kind) {
  const { logs, cks } = await fetchHistory(cid);
  const rows = [['tipo', 'fecha', 'sesion', 'ejercicio', 'musculo', 'serie', 'peso_kg', 'repeticiones', 'segundos', 'tipo_serie', 'rpe', 'observaciones']];
  logs.sort((a, b) => a.workout_sessions.completed_at < b.workout_sessions.completed_at ? -1 : 1).forEach(l => rows.push(['serie', fd(l.workout_sessions.completed_at),
    (l.workout_sessions.workout_days?.day_name || '') + ' — ' + cleanTitle(l.workout_sessions.workout_days || {}), l.workout_exercises?.exercises?.name || '', l.workout_exercises?.exercises?.muscle_group || '',
    l.set_number, l.weight ?? '', l.reps ?? '', l.duration_seconds ?? '', SET_TYPES[parseVariant(l.variant).type] || 'Normal', l.workout_sessions.rpe ?? '', v74StripComments(l.workout_sessions.observations || '')]));
  cks.forEach(c => rows.push(['check-in', fd(c.week_start + 'T12:00:00'), 'Semana del ' + fd(c.week_start + 'T12:00:00'), '', '', '', c.weight_kg ?? '', '', '', '', '', `Sueño ${c.sleep}/5 · Energía ${c.energy}/5 · Molestias: ${c.discomfort || '—'}${c.note ? ' · ' + c.note : ''}`]));
  if (kind === 'csv') {
    const blob = new Blob(['\ufeff' + v74BuildCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'historial-entrenamiento.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('CSV descargado'); return;
  }
  const w = window.open('', '_blank');
  if (!w) { toast('El navegador ha bloqueado la ventana. Permite ventanas emergentes e inténtalo otra vez.'); return; }
  const trs = rows.slice(1).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('');
  w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Historial de entrenamiento</title><style>body{font:14px system-ui;margin:24px;color:#111}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:5px 7px;text-align:left;font-size:12px}th{background:#e3edff}@media print{button{display:none}}</style></head><body>
   <h1>Historial de entrenamiento${name ? ' · ' + esc(name) : ''}</h1><p>Exportado el ${fd(new Date())} desde la app de Víctor Martínez.</p>
   <button onclick="window.print()">Imprimir / Guardar como PDF</button>
   <table><thead><tr>${rows[0].map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${trs || '<tr><td colspan="12">Sin registros todavía.</td></tr>'}</tbody></table>
   <script>setTimeout(function(){window.print()},400)<\/script></body></html>`);
  w.document.close();
}
const exportBtnsHtml = `<div class="v74row"><button type="button" class="ghost v74btn" data-export="csv">Exportar CSV</button><button type="button" class="ghost v74btn" data-export="pdf">PDF / Imprimir</button></div>`;
function bindExport(cid, name) { document.querySelectorAll('[data-export]').forEach(b => b.onclick = async () => { b.disabled = true; try { await exportHistory(cid, name, b.dataset.export); } catch (e) { console.error(e); toast('No se ha podido exportar.'); } finally { b.disabled = false; } }); }


/* ---------- v81 · SEMANA EN PDF PARA COMPARTIR ----------
   PDF real generado en el móvil, sin librerías externas. Solo recoge
   programación y objetivo breve: nunca pago, teléfono, correo ni notas
   privadas. Si hay alias, manda el alias; si no, nombre y apellidos. */
// v81-pdf-helpers-start
const pdfCleanText=v=>String(v??'').replace(/\s*\[\[VM-[^\]]*\]\]\s*/g,' ').replace(/^\[\[VM-REPLY\|[^\]]*\]\].*$/gm,'').replace(/\*\*|__/g,'').replace(/\s+/g,' ').trim();
const pdfAddDays=(d,n)=>{const x=new Date(String(d).slice(0,10)+'T12:00:00');x.setDate(x.getDate()+n);return x.toLocaleDateString('sv-SE')};
const pdfMonday=d=>{const x=new Date(String(d).slice(0,10)+'T12:00:00');x.setDate(x.getDate()-(x.getDay()+6)%7);return x.toLocaleDateString('sv-SE')};
const pdfWdIdx=n=>{const s=String(n||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');return ['lunes','martes','miercoles','jueves','viernes','sabado','domingo'].findIndex(x=>s.startsWith(x))};
const pdfDate=d=>new Date(String(d).slice(0,10)+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric'});
const pdfDateShort=d=>new Date(String(d).slice(0,10)+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:'short'}).replace('.','');
const pdfDayCfg=d=>{const m=String(d?.title||'').match(/\s*\[\[VM-CIRCUIT:(\{.*?\})\]\]\s*$/);let c=null;try{c=m?JSON.parse(m[1]):null}catch(e){}
 if(d?.session_type==='circuit')c={...(c||{}),type:'circuit',rounds:d.circuit_rounds||c?.rounds||1,roundRest:d.circuit_round_rest??c?.roundRest??60,kind:d.circuit_kind||c?.kind||'hiit'};
 return c?.type==='circuit'?{kind:c.kind==='movilidad'?'movilidad':'hiit',rounds:Math.min(12,Math.max(1,+c.rounds||1)),roundRest:Math.min(600,Math.max(0,+c.roundRest||0))}:null};
const pdfCleanTitle=d=>pdfCleanText(String(d?.title||'').replace(/\s*\[\[VM-CIRCUIT:\{.*?\}\]\]\s*$/,''));
const pdfRest=x=>{if(x?.rest_seconds!=null)return Math.max(0,+x.rest_seconds||0);const m=String(x?.trainer_notes||'').match(/\[\[VM-REST:(\d+)\]\]/);return m?+m[1]:null};
const pdfLoad=x=>{if(x?.target_weight!=null)return +x.target_weight;const m=String(x?.trainer_notes||'').match(/\[\[VM-LOAD:([\d.]+)\]\]/);return m?+m[1]:null};
const pdfKg=v=>String(Math.round(+v*100)/100).replace('.',',');
const pdfClock=s=>{s=Math.max(0,Math.round(+s||0));const m=Math.floor(s/60),r=s%60;return m?`${m}:${String(r).padStart(2,'0')}`:`${r} s`};
const pdfVariantLabel=v=>({maquina:'Máquina',barra:'Barra',mancuerna:'Peso libre',polea:'Polea',libre:'Sin material'}[String(v||'').split('|')[0]]||'');
const pdfFileName=(label,weekStart)=>{const clean=String(label||'cliente').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').split('-').filter(Boolean).slice(0,2).join('-')||'cliente';return `semana-${clean}-${String(weekStart).slice(0,10)}.pdf`};
function buildWeekPdfModel({clientLabel,goal,week,checkinDone=false}={}){
 const start=pdfMonday(week?.week_start||new Date().toISOString().slice(0,10)),end=pdfAddDays(start,6);
 const allDays=[...(week?.workout_days||[])].sort((a,b)=>(((typeof wdIdx==='function'?wdIdx(a.day_name):-1)+7)%7)-(((typeof wdIdx==='function'?wdIdx(b.day_name):-1)+7)%7)||(a.day_order||0)-(b.day_order||0));
 const sessions=allDays.length,exCount=allDays.reduce((n,d)=>n+(d.workout_exercises||[]).length,0);
 const blocks=[
  {rect:true,color:[.04,.10,.28],height:148},
  {t:'Víctor Entrenador Personal',size:13,bold:true,color:[.45,.75,1],spaceBefore:-120,indent:0},
  {t:'Tu semana de entrenamiento',size:27,bold:true,color:[1,1,1],spaceBefore:8},
  {t:pdfCleanText(clientLabel)||'Cliente',size:17,bold:true,color:[1,1,1],spaceBefore:8},
  {t:`Semana ${week?.week_number||''} · ${pdfDateShort(start)} – ${pdfDate(end)}`.replace('  ',' '),size:12,color:[.85,.90,1],spaceBefore:6},
  {t:'',size:10,spaceBefore:30}];
 if(pdfCleanText(goal))blocks.push({t:'Objetivo',size:11,bold:true,color:[.08,.25,.65],spaceBefore:4},{t:pdfCleanText(goal).slice(0,220),size:12,spaceBefore:3});
 blocks.push({t:'Resumen',size:11,bold:true,color:[.08,.25,.65],spaceBefore:14},
  {t:`${sessions} sesión${sessions===1?'':'es'} programada${sessions===1?'':'s'} · ${exCount} ejercicio${exCount===1?'':'s'} en total.`,size:12,spaceBefore:3},
  {t:'Cómo leerlo: series × repeticiones, RIR es cuántas repeticiones te quedan en reserva al terminar la serie.',size:10.5,color:[.25,.3,.38],spaceBefore:4});
 const names=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
 const addDay=(dayName,date,day)=>{
  blocks.push({t:`${dayName} · ${pdfDateShort(date)}`,size:19,bold:true,color:[.04,.10,.28],spaceBefore:22,keepWithNext:true});
  if(!day){blocks.push({t:'Descanso',size:13,bold:true,color:[.08,.45,.25],spaceBefore:4},{t:'Recupera: caminar, movilidad suave o estirar si te apetece.',size:11.5,color:[.25,.3,.38],spaceBefore:3});return}
  const cfg=pdfDayCfg(day),title=pdfCleanTitle(day)||'Entrenamiento';
  blocks.push({t:title,size:14,bold:true,color:[.08,.25,.65],spaceBefore:4,keepWithNext:true});
  if(cfg)blocks.push({t:`Circuito ${cfg.kind==='movilidad'?'de movilidad / estiramientos':'HIIT'} · ${cfg.rounds} ronda${cfg.rounds===1?'':'s'} · descanso entre rondas ${pdfClock(cfg.roundRest)}`,size:11.5,color:[.25,.3,.38],spaceBefore:3});
  const ex=[...(day.workout_exercises||[])].sort((a,b)=>(a.exercise_order||0)-(b.exercise_order||0));
  if(!ex.length){blocks.push({t:'Sesión creada, ejercicios aún por programar.',size:11.5,color:[.25,.3,.38],spaceBefore:4});return}
  ex.forEach((x,i)=>{
   const e=x.exercises||{},name=pdfCleanText(e.name)||'Ejercicio';
   blocks.push({t:`${i+1}. ${name}`,size:12.5,bold:true,spaceBefore:11,keepWithNext:true});
   const dose=x.track_mode==='time'?`${x.sets||1} serie${+x.sets===1?'':'s'} × ${pdfClock(x.duration_target)}`:`${x.sets||1} × ${x.reps_min??''}${x.reps_max&&x.reps_max!==x.reps_min?'–'+x.reps_max:''} repeticiones · RIR ${x.rir_min??0}–${x.rir_max??0}`;
   const bits=[dose];const load=pdfLoad(x);if(load>0)bits.push(`objetivo ${pdfKg(load)} kg`);
   const rest=pdfRest(x);if(rest!=null&&(cfg||x.rest_seconds!=null||/\[\[VM-REST:/.test(x.trainer_notes||'')))bits.push(`descanso ${pdfClock(rest)}`);
   const variant=pdfVariantLabel(x.variant);if(variant)bits.push(variant);
   if(e.muscle_group)bits.push(pdfCleanText(e.muscle_group));
   blocks.push({t:bits.join(' · '),size:11,color:[.18,.22,.3],spaceBefore:2,indent:14});
   const note=pdfCleanText(x.trainer_notes);if(note)blocks.push({t:'Nota: '+note,size:10.5,color:[.25,.3,.38],spaceBefore:2,indent:14});
   const desc=pdfCleanText(e.description);if(desc)blocks.push({t:desc.slice(0,280),size:10.5,color:[.25,.3,.38],spaceBefore:2,indent:14});
   const alt=String(e.description||'').match(/\[\[VM-ALT:([^\]]+)\]\]/);if(alt)blocks.push({t:'Alternativas: '+alt[1].split('|').map(s=>s.trim()).filter(Boolean).join(' · '),size:10.5,color:[.25,.3,.38],spaceBefore:2,indent:14});
   const url=/^https:\/\//i.test(String(e.video_url||''))?String(e.video_url).trim():'';
   if(url)blocks.push({t:'Ver vídeo del ejercicio',size:10.5,bold:true,color:[.08,.25,.65],spaceBefore:2,indent:14,link:url});
  });
 };
 names.forEach((name,k)=>{const ds=allDays.filter(d=>pdfWdIdx(d.day_name)===k);if(!ds.length)addDay(name,pdfAddDays(start,k),null);else ds.forEach(d=>addDay(name,pdfAddDays(start,k),d))});
 allDays.filter(d=>pdfWdIdx(d.day_name)<0).forEach(d=>addDay(pdfCleanText(d.day_name)||'Día',start,d));
 blocks.push({t:'Si algo te duele o no tienes el material, escríbele a Víctor antes de improvisar.',size:11,color:[.25,.3,.38],spaceBefore:22});
 return {title:`Semana de entrenamiento · ${pdfCleanText(clientLabel)||'Cliente'}`,fileName:pdfFileName(clientLabel,start),blocks};
}
const pdfWinAnsiBytes=str=>{const map={'€':128,'‚':130,'ƒ':131,'„':132,'…':133,'†':134,'‡':135,'ˆ':136,'‰':137,'Š':138,'‹':139,'Œ':140,'Ž':142,'‘':145,'’':146,'“':147,'”':148,'•':149,'–':150,'—':151,'˜':152,'™':153,'š':154,'›':155,'œ':156,'ž':158,'Ÿ':159,'✓':51,'→':62,'≥':62,'≤':60};
 const out=[];for(const ch of String(str)){const code=ch.codePointAt(0);out.push(code<256?code:(map[ch]??63))}return Uint8Array.from(out)};
const pdfEscapeBytes=str=>{const bytes=pdfWinAnsiBytes(str),out=[];bytes.forEach(b=>{if(b===40||b===41||b===92)out.push(92);out.push(b)});return Uint8Array.from(out)};
function buildPdfBytes(model){
 const W=595.28,H=841.89,M=48,maxW=W-M*2,pages=[];let page={ops:[],links:[]},y=H-M;
 const wrap=(text,size,bold,indent=0)=>{const max=Math.max(12,Math.floor((maxW-indent)/(size*(bold?.56:.52)))),words=String(text||'').split(/\s+/).filter(Boolean),lines=[];let line='';
  words.forEach(w=>{while(w.length>max){if(line){lines.push(line);line=''}lines.push(w.slice(0,max));w=w.slice(max)}if(!line)line=w;else if((line+' '+w).length<=max)line+=' '+w;else{lines.push(line);line=w}});if(line||!lines.length)lines.push(line);return lines};
 const newPage=()=>{pages.push(page);page={ops:[],links:[]};y=H-M};
 const drawText=(text,x,yy,size,bold,color)=>{page.ops.push({kind:'text',text,x,y:yy,size,bold,color})};
 (model.blocks||[]).forEach((b,bi)=>{
  if(b.rect){if(y<H-M)newPage();page.ops.push({kind:'rect',x:0,y:H-b.height,w:W,h:b.height,color:b.color});y=H-b.height;return}
  const size=b.size||11,lh=size*1.32,lines=wrap(b.t,size,b.bold,b.indent||0),need=(b.spaceBefore||0)+lines.length*lh+(b.keepWithNext?28:0);
  if(y-need<M+34&&y<H-M)newPage();
  y-=(b.spaceBefore||0);
  lines.forEach(line=>{if(y-lh<M+34)newPage();y-=lh;drawText(line,M+(b.indent||0),y+size*.25,size,!!b.bold,b.color||[.08,.1,.16]);
   if(b.link)page.links.push({x:M+(b.indent||0),y:y-3,w:Math.min(maxW-(b.indent||0),line.length*size*.58+8),h:lh+4,url:b.link})});
 });
 pages.push(page);
 const objects=[];const add=content=>{objects.push(content);return objects.length};
 const catalogId=1,pagesId=2,fontId=3,fontBoldId=4;objects.push('','','','');
 const pageIds=[];
 pages.forEach((p,pi)=>{
  let stream='';const chunks=[];
  const pushStr=s=>chunks.push(pdfWinAnsiBytes(s));
  p.ops.forEach(op=>{if(op.kind==='rect'){pushStr(`${op.color.join(' ')} rg ${op.x} ${op.y} ${op.w} ${op.h} re f\n`)}
   else{pushStr(`BT /${op.bold?'F2':'F1'} ${op.size} Tf ${op.color.join(' ')} rg ${op.x.toFixed(2)} ${op.y.toFixed(2)} Td (`);chunks.push(pdfEscapeBytes(op.text));pushStr(') Tj ET\n')}});
  pushStr(`BT /F1 9 Tf .35 .4 .48 rg ${M} 30 Td (`);chunks.push(pdfEscapeBytes('Víctor Entrenador Personal · Tu salud no se negocia'));pushStr(`) Tj ET\nBT /F1 9 Tf .35 .4 .48 rg ${W-M-42} 30 Td (${pi+1} / ${pages.length}) Tj ET\n`);
  const total=chunks.reduce((n,c)=>n+c.length,0),streamBytes=new Uint8Array(total);let off=0;chunks.forEach(c=>{streamBytes.set(c,off);off+=c.length});
  const contentId=add({stream:streamBytes});
  const annots=p.links.map(l=>`<< /Type /Annot /Subtype /Link /Rect [${l.x.toFixed(2)} ${l.y.toFixed(2)} ${(l.x+l.w).toFixed(2)} ${(l.y+l.h).toFixed(2)}] /Border [0 0 0] /A << /S /URI /URI (${String(l.url).replace(/([()\\])/g,'\\$1')}) >> >>`).join(' ');
  const pageId=add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${fontId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R${annots?` /Annots [${annots}]`:''} >>`);
  pageIds.push(pageId);
 });
 objects[catalogId-1]=`<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
 objects[pagesId-1]=`<< /Type /Pages /Kids [${pageIds.map(id=>id+' 0 R').join(' ')}] /Count ${pageIds.length} >>`;
 objects[fontId-1]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
 objects[fontBoldId-1]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
 const infoId=add({info:model.title||'Semana de entrenamiento'});
 const parts=[],offsets=[0];let pos=0;const pushBytes=b=>{parts.push(b);pos+=b.length};const pushStr=s=>pushBytes(pdfWinAnsiBytes(s));
 pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
 objects.forEach((obj,i)=>{offsets.push(pos);pushStr(`${i+1} 0 obj\n`);
  if(obj&&obj.stream){pushStr(`<< /Length ${obj.stream.length} >>\nstream\n`);pushBytes(obj.stream);pushStr('\nendstream')}
  else if(obj&&obj.info){pushStr('<< /Title (');pushBytes(pdfEscapeBytes(obj.info));pushStr(') /Author (');pushBytes(pdfEscapeBytes('Víctor Entrenador Personal'));pushStr(') >>')}
  else pushStr(String(obj));
  pushStr('\nendobj\n')});
 const xref=pos;pushStr(`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`);
 for(let i=1;i<=objects.length;i++)pushStr(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
 pushStr(`trailer\n<< /Size ${objects.length+1} /Root ${catalogId} 0 R /Info ${infoId} 0 R >>\nstartxref\n${xref}\n%%EOF`);
 const out=new Uint8Array(pos);let o=0;parts.forEach(p=>{out.set(p,o);o+=p.length});return out;
}
// v81-pdf-helpers-end
const weekPdfBtnsHtml=`<div class="v74row weekpdfbtns"><button type="button" data-weekpdf="share">Compartir PDF</button><button type="button" class="ghost" data-weekpdf="download">Descargar PDF</button></div>`;
async function exportWeekPdf({client,weekId,goal='',mode='download'}){
 toast('Generando PDF…');
 if(!weekId)throw new Error('Sin semana');
 const [week,cks,allWks]=await Promise.all([
  ok(sb.from('workout_weeks').select('*,profiles(nombre,apellidos),workout_days(*,workout_exercises(*,exercises(name,muscle_group,description,video_url)))').eq('id',weekId).single()),
  fetchCheckins(client.id).catch(()=>[]),
  ok(sb.from('workout_weeks').select('id,client_id,week_number,week_start').eq('client_id',client.id)).catch(()=>[])]);
 chronoWeeks(allWks); const _found=(allWks||[]).find(w=>w.id===week.id); if(_found) week.week_number=_found.week_number;
 const profile={id:client.id,nombre:week.profiles?.nombre||client.nombre||'',apellidos:week.profiles?.apellidos||client.apellidos||''};
 const label=displayName(profile)||profile.nombre||'Cliente';
 const localGoal=readClientFileLocal(client.id).goal||'';
 const model=buildWeekPdfModel({clientLabel:label,goal:goal||localGoal,week,checkinDone:cks.some(c=>c.week_start===pdfMonday(week.week_start))});
 const file=new File([buildPdfBytes(model)],model.fileName,{type:'application/pdf'});
 if(mode==='share'&&navigator.share&&navigator.canShare?.({files:[file]})){
  try{await navigator.share({files:[file],title:model.title,text:'Te paso tu semana de entrenamiento en PDF.'});toast('PDF compartido');return}
  catch(e){if(e?.name==='AbortError')return;console.error(e)}
 }
 const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=model.fileName;a.target='_blank';a.rel='noopener';document.body.append(a);a.click();a.remove();
 const m=modal(`<h3>PDF listo</h3><p class="muted">Si no se ha descargado solo, toca el botón y guárdalo o compártelo desde ahí.</p><a class="btn pfbtn pdfopen" href="${url}" download="${model.fileName}" target="_blank" rel="noopener">Abrir / descargar PDF</a>`);
 m.querySelector('.pdfopen').onclick=()=>toast('Abriendo PDF…');
 setTimeout(()=>URL.revokeObjectURL(url),120000);
 toast(mode==='share'?'PDF listo: ábrelo y compártelo por WhatsApp':'PDF listo para descargar');
}

/* Copiar semana a otro cliente y mesociclo con progresión, con revisión.
   No pisa una semana existente en la fecha destino sin confirmación expresa. */
async function copyWeeksModal(srcClientId, srcWeeks) {
  const [allClients, org] = await Promise.all([
    ok(sb.from('profiles').select('id,nombre,apellidos').eq('trainer_id', me.id).order('nombre')),
    loadClientOrg()]);
  const clients = orgSortClients(orgActiveClients(allClients, org, srcClientId), org);
  const sorted = [...chronoWeeks(srcWeeks)].sort((a, b) => a.week_number - b.week_number);
  const m = modal(`<form id="cpf"><h3>Copiar semana / mesociclo</h3>
   <label class="flab">Semana de origen<select name="src">${sorted.map(w => `<option value="${w.id}">Semana ${w.week_number} · ${fdMes(w.week_start)}</option>`).join('')}</select></label>
   <label class="flab">Cliente destino<select name="dst">${clients.map(c => `<option value="${c.id}" ${c.id === srcClientId ? 'selected' : ''}>${esc(c.nombre + ' ' + c.apellidos)}${c.id === srcClientId ? ' (este cliente)' : ''}</option>`).join('')}</select></label>
   <label class="flab">Empieza el lunes<input name="start" type="date" required value="${dAdd(monday(today()), 7)}"></label>
   <div class="g"><label class="flab">Nº de semanas<input name="weeks" type="number" min="1" max="8" value="1"></label>
   <label class="flab">Modo<select name="mode"><option value="repeat">Repetir esta semana</option><option value="sequence">Copiar las siguientes semanas</option></select></label></div>
   <p class="muted">Progresión por semana (editable, 0 = sin cambio):</p>
   <div class="g"><label class="flab">+ kg / semana<input name="addKg" type="number" step="0.5" min="0" max="20" value="0"></label>
   <label class="flab">+ reps / semana<input name="addReps" type="number" min="0" max="5" value="0"></label>
   <label class="flab">+ series / semana<input name="addSets" type="number" min="0" max="2" value="0"></label></div>
   <button class="v74btn">Revisar antes de guardar</button><div id="cprev"></div></form>`);
  m.querySelector('#cpf').onsubmit = async ev => {
    ev.preventDefault(); const f = new FormData(ev.target), prev = m.querySelector('#cprev');
    const opts = { weeks: +f.get('weeks'), mode: f.get('mode'), start: f.get('start'), addKg: +f.get('addKg') || 0, addReps: +f.get('addReps') || 0, addSets: +f.get('addSets') || 0 };
    const srcIdx = sorted.findIndex(w => w.id === f.get('src'));
    const srcIds = (opts.mode === 'sequence' ? sorted.slice(srcIdx, srcIdx + opts.weeks) : [sorted[srcIdx]]).map(w => w.id);
    prev.innerHTML = '<p class="muted">Preparando revisión…</p>';
    try {
      const [full, targetWeeks] = await Promise.all([
        ok(sb.from('workout_weeks').select('*,workout_days(*,workout_exercises(*,exercises(name)))').in('id', srcIds)),
        ok(sb.from('workout_weeks').select('id,week_number,week_start').eq('client_id', f.get('dst')))]);
      const ordered = srcIds.map(id => full.find(w => w.id === id)).filter(Boolean);
      if (opts.addKg > 0) {
        const logs = await allRows(() => sb.from('set_logs').select('weight,workout_exercises(exercise_id),workout_sessions!inner(client_id,completed,completed_at)').eq('workout_sessions.client_id', srcClientId).eq('workout_sessions.completed', true));
        opts.baseLoads = {}; logs.sort((a, b) => a.workout_sessions.completed_at < b.workout_sessions.completed_at ? -1 : 1)
          .forEach(l => { if (l.weight > 0) opts.baseLoads[l.workout_exercises.exercise_id] = +l.weight; });
      }
      const plan = v74PlanWeeks(ordered, opts);
      const conflicts = plan.map(p => targetWeeks.find(w => String(w.week_start).slice(0, 10) === p.week_start)).filter(Boolean);
      const exCount = plan.reduce((a, p) => a + p.days.reduce((b, d) => b + d.exercises.length, 0), 0);
      const sample = plan[plan.length - 1].days[0]?.exercises.slice(0, 3).map(x => `${esc(x._name)}: ${x.sets}×${x.reps_min}–${x.reps_max}${x.target_weight ? ' · ' + fmtKg(x.target_weight) + ' kg' : ''}`).join('<br>') || '';
      prev.innerHTML = `<div class="card"><b>Revisión</b><p class="muted">${plan.length} semana(s) desde el ${fdMes(plan[0].week_start)} · ${plan.reduce((a, p) => a + p.days.length, 0)} días · ${exCount} ejercicios.<br>
       Progresión: +${opts.addKg} kg, +${opts.addReps} reps, +${opts.addSets} series por semana.</p>
       ${sample ? `<p class="muted">Última semana, primer día:<br>${sample}</p>` : ''}
       ${conflicts.length ? `<p class="err">Ya existe programación en ${conflicts.map(c => 'la semana del ' + fdMes(c.week_start)).join(', ')}. No se pisará nada sin tu confirmación.</p>
       <label class="checkrow"><input type="checkbox" id="cpreplace"><span>Sustituir esa(s) semana(s). Se borrará su programación y las sesiones registradas en ella.</span></label>` : ''}
       <button type="button" class="v74btn" id="cpgo">Guardar ${plan.length} semana(s)</button></div>`;
      unlockForm(ev.target);
      prev.querySelector('#cpgo').onclick = async ev2 => {
        if (conflicts.length && !prev.querySelector('#cpreplace')?.checked) { toast('Marca la casilla de sustitución o cambia la fecha de inicio.'); return; }
        if (conflicts.length && !confirm('¿Seguro? Se borrará la programación existente en esas fechas y sus sesiones registradas.')) return;
        ev2.target.disabled = true; let created = 0, maxNum = Math.max(0, ...targetWeeks.map(w => w.week_number));
        try {
          for (const p of plan) {
            const clash = targetWeeks.find(w => String(w.week_start).slice(0, 10) === p.week_start);
            if (clash) await ok(sb.from('workout_weeks').delete().eq('id', clash.id));
            const nw = await ok(sb.from('workout_weeks').insert({ client_id: f.get('dst'), week_number: ++maxNum, week_start: p.week_start }).select().single());
            for (const d of p.days) {
              const nd = await ok(sb.from('workout_days').insert({ week_id: nw.id, day_name: d.day_name, title: d.title, day_order: d.day_order }).select().single());
              if (d.exercises.length) {
                const rows = d.exercises.map(({ _name, ...r }) => ({ ...r, workout_day_id: nd.id }));
                try { await ok(sb.from('workout_exercises').insert(rows)); }
                catch (e) { await ok(sb.from('workout_exercises').insert(rows.map(({ target_weight, ...r }) => r))); }
              }
            }
            created++;
          }
          m.remove(); toast(`Guardadas ${created} semana(s)`); route();
        } catch (e) { console.error(e); ev2.target.disabled = false; toast(created ? `Se guardaron ${created} semana(s) y luego hubo un error. Revisa la programación.` : 'No se ha podido guardar. No se ha pisado nada.'); }
      };
    } catch (e) { console.error(e); unlockForm(ev.target); prev.innerHTML = '<p class="err">No se ha podido preparar la revisión.</p>'; }
  };
}

const TUTORIAL = `<div class="card tutcard"><div class="tutstrip" aria-hidden="true"><span>📅<small>Tu semana</small></span><span>🏋️<small>Entrena</small></span><span>🏅<small>Logros</small></span><span>💬<small>Víctor</small></span></div><div class="tuthead"><svg viewBox="0 0 24 24" aria-hidden="true">${TIC.book}</svg>Aprende a usar la app</div><p class="muted">Toca una sección para ver la explicación. Sin prisa: puedes volver aquí cuando quieras.</p>
 <details class="tut2"><summary>${tIc('home')}Inicio: tu semana<i class="chev"></i></summary><div><h4>La barra de la semana</h4><p>Cada círculo es un día, de lunes a domingo. <b>Color de tu tema</b> = entrenamiento aún por hacer. <b>Verde</b> = entrenamiento ya completado. <b>Gris</b> = descanso o día sin entrenamiento. El círculo con anillo alrededor marca el día de hoy. Toca un día para ver su tarjeta; las flechas ‹ › cambian de semana.</p><h4>Cómo hacer una sesión, paso a paso</h4><ol class="steps"><li>Pulsa <b>EMPEZAR SESIÓN</b> en la tarjeta del día.</li><li>Verás la <b>sesión completa</b>: todos los ejercicios y series de un vistazo. Toca una serie y se abre grande para anotarla.</li><li>En cada ejercicio verás cuántas <b>series</b> y <b>repeticiones</b> tocan. Una repetición es hacer el movimiento una vez. También verás el <b>RIR</b>: las repeticiones que te deberían quedar antes de no poder hacer otra. Ejemplo: RIR 2 significa parar cuando aún podrías hacer 2 más.</li><li>Anota el <b>peso en kilos</b> y las <b>repeticiones</b> que has hecho. Toca el número para escribirlo, o usa los botones <b>−</b> y <b>+</b>. El peso y las repeticiones ya vienen <b>propuestos</b> (objetivo de Víctor o tu última vez): si hoy es distinto, cámbialos; si no, pulsa <b>Hecha</b> y listo. La propuesta no se guarda hasta que pulsas Hecha. Lo que escribas en la primera serie se copia a las demás.</li><li>Dentro de la serie tienes tres botones: <b>Información</b> explica cómo hacer el ejercicio, <b>Vídeo</b> lo muestra en movimiento y <b>Última serie</b> enseña lo que hiciste la vez anterior.</li><li>Al terminar cada serie pulsa <b>Hecha</b>. Empezará el <b>descanso entre series</b>: una cuenta atrás que te avisa al acabar. Puedes pausarla, añadir 30 segundos o cerrarla con la ✕.</li><li>Algunos ejercicios van por <b>tiempo</b> en vez de por repeticiones: pulsa ▶ Empezar y la app cuenta el tiempo por ti.</li><li>Si cambias de material (por ejemplo, de barra a mancuernas), tócalo en «Material» dentro del ejercicio. Al final de cada ejercicio, con los botones <b>+ Serie</b> y <b>− Serie</b> puedes añadir o quitar series.</li><li>Al acabar puedes decir <b>cómo te has sentido</b> del 1 al 10 (eso es el <b>RPE</b>), pero es <b>opcional</b>: puedes finalizar sin marcarlo, también con la sesión a medias. Toca una observación rápida o escribe una nota si quieres y pulsa <b>FINALIZAR SESIÓN</b>.</li></ol><div class="tip">Hasta que pulses FINALIZAR SESIÓN, tu entrenador no ve la sesión.</div><p>Si sales a mitad, lo escrito se guarda en tu móvil y lo encontrarás al volver. Si en el gimnasio no hay cobertura, finaliza igual: la sesión queda guardada en tu móvil y se envía sola cuando vuelva la conexión. Puedes corregir una sesión hasta 3 días después de terminarla.</p></div></details>
 <details class="tut2"><summary>${tIc('dumb')}Circuito guiado: HIIT y movilidad<i class="chev"></i></summary><div><p>Algunas sesiones son un <b>circuito guiado</b>: la app te enseña un ejercicio cada vez, con el avatar de Víctor haciendo el movimiento, y te dice cuánto tiempo o cuántas repeticiones tocan. Al terminar, descansas lo que marque la pantalla y pasas al siguiente, ronda a ronda.</p><ol class="steps"><li>Antes de empezar verás cuánto dura en total, qué material necesitas y una versión más fácil y otra más exigente de cada ejercicio. Pulsa <b>EMPEZAR</b> y sigue la pantalla: ejercicio grande, tiempo o repeticiones, y qué viene después.</li><li>Si el ejercicio va por <b>repeticiones</b>, hazlas a tu ritmo y pulsa <b>Hecha</b>.</li><li>Puedes <b>pausar</b>, <b>saltar</b> un ejercicio o <b>terminar aquí</b> y guardar lo hecho.</li><li>En <b>movilidad y estiramientos</b> el ritmo es tranquilo: mantén la postura y respira despacio.</li><li>Al acabar, si quieres, dinos cómo te has sentido (opcional) y pulsa <b>FINALIZAR SESIÓN</b>.</li></ol></div></details>
 <details class="tut2"><summary>${tIc('clock')}Historial: lo que ya hiciste<i class="chev"></i></summary><div><p>Aquí están tus sesiones terminadas, ordenadas por semanas. Toca una para ver los pesos y repeticiones que apuntaste; puedes corregirla durante 3 días.</p><p>El círculo de color con un número es cómo te sentiste ese día, del 1 (muy fácil) al 10 (máximo esfuerzo):</p>${RPEBAR}</div></details>
 <details class="tut2"><summary>${tIc('dumb')}Ejercicios: tu progreso<i class="chev"></i></summary><div><p>Cada ejercicio que has hecho, con tu <b>último peso</b>, tu <b>mejor peso</b> y cuánto has mejorado desde la primera vez. Toca un ejercicio para ver su gráfica y su historial completo.</p><p>Si un ejercicio lo haces sin peso, solo con tu cuerpo (como las flexiones), la app muestra tu progreso en <b>repeticiones</b> en vez de en kilos. Si lo has hecho con distinto material, toca las etiquetas para ver cada material por separado.</p><p class="small muted">Los ejercicios por tiempo, como planchas o sprints, todavía no aparecen aquí.</p></div></details>
 <details class="tut2"><summary>${tIc('book')}Palabras que usa la app<i class="chev"></i></summary><div class="defs">
   <div class="defit"><div class="dh"><b>Serie</b><span>Un bloque del ejercicio</span></div><p>Ejemplo: 3 series de 10 repeticiones significa hacer 10 veces el movimiento, descansar, y repetirlo hasta completar 3 bloques.</p></div>
   <div class="defit"><div class="dh"><b>RIR</b><span>Repeticiones que te quedan</span></div><p>Cuántas repeticiones más podrías hacer antes de no poder con otra. RIR 2 = paras cuando aún te quedan 2. Sirve para no pasarte ni quedarte corto.</p></div>
   <div class="defit"><div class="dh"><b>RPE</b><span>Cómo de duro ha sido</span></div><p>Tu sensación de esfuerzo del 1 al 10: 1 es muy fácil y 10 es el máximo posible.</p>${RPEBAR}</div>
   <div class="defit"><div class="dh"><b>1RM</b><span>Tu peso máximo estimado</span></div><p>El peso que podrías levantar una sola vez, calculado por la app a partir de tus series. Es solo una estimación para ver tu progreso: no tienes que probarlo.</p></div>
   <div class="defit"><div class="dh"><b>Peso corporal</b><span>Sin peso añadido</span></div><p>Ejercicios que haces solo con tu cuerpo, como flexiones o sentadillas sin carga. En ellos la app cuenta repeticiones en vez de kilos.</p></div>
   <div class="defit"><div class="dh"><b>Descanso</b><span>Dos cosas distintas</span></div><p>El <b>día de descanso</b> es un día sin entrenamiento, para recuperarte. El <b>descanso entre series</b> es la pausa corta dentro de la sesión, con su cuenta atrás.</p></div>
   <div class="defit"><div class="dh"><b>Volumen</b><span>Cuánto trabajo haces</span></div><p>En Inicio verás los kilos totales que mueves en la semana. Sirve para ver si tu entrenamiento crece poco a poco.</p></div>
 </div></details>
 <details class="tut2"><summary>${tIc('book')}Comentarios y recordatorio<i class="chev"></i></summary><div><p>Al terminar una sesión puedes dejar un <b>comentario</b> en la sesión o en un ejercicio concreto (por ejemplo, si algo te dolió). Víctor te responde ahí mismo o por WhatsApp.</p><p>Si pasan varios días sin entrenar, la app te lo recuerda con un mensaje amable <b>al abrirla</b> (no envía notificaciones). Puedes cambiar los días o desactivarlo en <b>Perfil</b>.</p></div></details>
 <details class="tut2"><summary>${tIc('clock')}Tu progreso y exportar tu historial<i class="chev"></i></summary><div><p>En <b>Ejercicios</b> verás tu último peso, tu mejor peso (PR), la tendencia de las últimas 4 y 12 semanas, las series por músculo de esta semana y, tu peso corporal si consta.</p><p>Tu historial es tuyo: en <b>Historial</b> o <b>Perfil</b> puedes <b>exportarlo en CSV</b> (para Excel) o <b>imprimirlo / guardarlo como PDF</b> desde el navegador.</p></div></details>
 <details class="tut2"><summary>${tIc('user')}Perfil y la app en tu móvil<i class="chev"></i></summary><div><p>En <b>Perfil</b> puedes cambiar el aspecto de la app (fondo claro u oscuro y color), la figura de hombre o mujer que se ve en Ejercicios, leer esta ayuda, contactar con tu entrenador, ver la privacidad, descargar o borrar tus datos y cerrar sesión.</p><p>La app está pensada para usarse con una mano y sin hacer zoom: todo se toca con botones grandes. Cuando haya una versión nueva, se actualizará sola al abrirla; no tienes que hacer nada.</p></div></details></div>`;

/* v105 · Experiencia y logros: calculados de sesiones, semanas y series reales,
   sin tabla nueva ni servicios externos. Logros exigentes a propósito. */
const V105_LEVELS=[[0,'Arrancando'],[500,'En marcha'],[1200,'Constante'],[2200,'Fuerte'],[3500,'Imparable'],[5500,'Atleta'],[8000,'Élite'],[12000,'Leyenda']];
const v105Progress=(sessions,weeks,logs)=>{
 sessions=sessions||[];weeks=weeks||[];logs=logs||[];
 const done=new Set(sessions.map(s=>s.workout_day_id));
 const full=weeks.filter(w=>{const d=w.workout_days||[];return d.length>=2&&d.every(x=>done.has(x.id))})
   .sort((a,b)=>String(a.week_start)<String(b.week_start)?-1:1);
 let streak=0,best=0,prev=null;
 full.forEach(w=>{const t=Date.parse(w.week_start);streak=(prev&&t-prev<=8*864e5)?streak+1:1;best=Math.max(best,streak);prev=t});
 const n=sessions.length,f=full.length,xp=n*100+f*250;
 let li=0;V105_LEVELS.forEach((l,i)=>{if(xp>=l[0])li=i});
 const next=V105_LEVELS[li+1]||null;
 /* fechas: semana natural lunes-domingo y mes natural */
 const dayOf=v=>{const d=new Date(v);return isNaN(d)?null:new Date(d.getFullYear(),d.getMonth(),d.getDate())};
 const wkKey=d=>{const x=new Date(d);x.setDate(x.getDate()-((x.getDay()+6)%7));return x.getTime()};
 const sesDays=sessions.map(s=>dayOf(s.completed_at||s.started_at)).filter(Boolean);
 const byWeek={},byMonth={};
 sesDays.forEach(d=>{const k=wkKey(d);(byWeek[k]=byWeek[k]||new Set()).add(d.getTime());
   const m=d.getFullYear()+'-'+d.getMonth();(byMonth[m]=byMonth[m]||new Set()).add(k)});
 const weekKeys=Object.keys(byWeek).map(Number).sort((a,b)=>a-b);
 let run=0,weekStreak=0,pk=null;
 weekKeys.forEach(k=>{run=(pk!==null&&k-pk<=8*864e5)?run+1:1;weekStreak=Math.max(weekStreak,run);pk=k});
 const maxDaysWeek=Math.max(0,...Object.values(byWeek).map(x=>x.size));
 const weeks4=Object.values(byWeek).filter(x=>x.size>=4).length;
 const weeks5=Object.values(byWeek).filter(x=>x.size>=5).length;
 const fullMonths=Object.values(byMonth).filter(x=>x.size>=4).length;
 /* series: volumen, repeticiones, tiempos por tipo y récords */
 const dayTitle={};weeks.forEach(w=>(w.workout_days||[]).forEach(d=>dayTitle[d.id]=String(d.title||'')));
 let sets=0,volume=0,reps=0,cardioMin=0,circuitMin=0,mobMin=0;
 const volWeek={},cardioSes=new Set(),exSet=new Set(),catSet=new Set(),prDays={};
 logs.forEach((l,i)=>{
  if(String(l.variant||'').split('|').includes('calentamiento'))return;
  const we=l.workout_exercises||{},ex=we.exercises||{},ws=l.workout_sessions||{};
  const d=dayOf(ws.completed_at||ws.started_at),dur=+l.duration_seconds||0,w=+l.weight||0,r=+l.reps||0;
  if(w>0&&r>0||r>0||dur>0)sets++;
  if(ex.name)exSet.add(we.exercise_id||ex.name);
  if(ex.category)catSet.add(ex.category);
  if(w>0&&r>0){volume+=w*r;if(d){const k=wkKey(d);volWeek[k]=(volWeek[k]||0)+w*r}}
  reps+=r;
  if(dur>0){const title=dayTitle[ws.workout_day_id]||'';
   if(ex.category==='cardio'||/cardio|el[ií]ptica|bici|remo erg/i.test(ex.name||'')){cardioMin+=dur/60;cardioSes.add(ws.started_at||l.session_id||i)}
   else if(ex.category==='movilidad'||/movilidad|estiramiento/i.test(title))mobMin+=dur/60;
   else if(/hiit|circuito/i.test(title)||ex.category==='funcional'){circuitMin+=dur/60;cardioSes.add(ws.started_at||l.session_id||i)}}
  const mode=dur>0?'t':w>0?'w':'r',score=dur>0?dur:w>0?w*(1+Math.min(r,12)/30):r;
  if(score>0&&d){const key=(we.exercise_id||ex.name||'?')+'|'+mode,dk=d.getTime();
   prDays[key]=prDays[key]||{};if(!(prDays[key][dk]>=score))prDays[key][dk]=score}
 });
 let prs=0;
 Object.values(prDays).forEach(days=>{let top=null;
  Object.keys(days).map(Number).sort((a,b)=>a-b).forEach(k=>{if(top!==null&&days[k]>top+0.01)prs++;if(top===null||days[k]>top)top=days[k]})});
 const bestWeekVol=Math.max(0,...Object.values(volWeek));
 const A=(icon,name,cur,goal)=>({icon,name,cur:Math.floor(cur),goal,got:cur>=goal});
 const groups=[
  ['Constancia',[
   A('🏅','10 sesiones',n,10),A('🥉','25 sesiones',n,25),A('🥈','50 sesiones',n,50),A('🥇','100 sesiones',n,100),A('🏆','200 sesiones',n,200),
   A('📅','4 semanas completas',f,4),A('🔥','8 semanas completas',f,8),A('💎','12 semanas completas',f,12),A('👑','26 semanas completas',f,26),
   A('⚡','4 semanas seguidas completas',best,4),A('🌟','12 semanas seguidas completas',best,12),
   A('🔁','8 semanas seguidas entrenando',weekStreak,8),A('🧱','12 semanas seguidas entrenando',weekStreak,12),A('🗓️','26 semanas seguidas entrenando',weekStreak,26),
   A('🌙','1 mes completo',fullMonths,1),A('🌕','3 meses completos',fullMonths,3),A('🚀','6 meses completos',fullMonths,6),A('🏔️','12 meses completos',fullMonths,12)]],
  ['Fuerza',[
   A('🧮','250 series hechas',sets,250),A('💪','500 series hechas',sets,500),A('🦾','1.000 series hechas',sets,1000),A('🏋️','2.500 series hechas',sets,2500),A('👑','5.000 series hechas',sets,5000),
   A('⚖️','25.000 kg de volumen total',volume,25000),A('🚚','100.000 kg de volumen total',volume,100000),A('🏗️','250.000 kg de volumen total',volume,250000),A('🌋','500.000 kg de volumen total',volume,500000),A('🌍','1.000.000 kg de volumen total',volume,1000000),
   A('📈','5.000 kg en una semana',bestWeekVol,5000),A('🔝','10.000 kg en una semana',bestWeekVol,10000),A('💥','20.000 kg en una semana',bestWeekVol,20000),
   A('🔢','2.500 repeticiones totales',reps,2500),A('🎯','10.000 repeticiones totales',reps,10000),A('♾️','25.000 repeticiones totales',reps,25000),
   A('⭐','5 récords personales',prs,5),A('🌠','10 récords personales',prs,10),A('🏆','25 récords personales',prs,25),A('👑','50 récords personales',prs,50)]],
  ['Cardio y circuito',[
   A('🚴','300 min de cardio',cardioMin,300),A('❤️','600 min de cardio',cardioMin,600),A('🔥','1.500 min de cardio',cardioMin,1500),A('🏅','3.000 min de cardio',cardioMin,3000),
   A('⏱️','180 min de circuito',circuitMin,180),A('⚡','360 min de circuito',circuitMin,360),A('🌪️','900 min de circuito',circuitMin,900),A('🏆','1.800 min de circuito',circuitMin,1800),
   A('🧘','120 min de movilidad',mobMin,120),A('🌿','300 min de movilidad',mobMin,300),A('🕊️','600 min de movilidad',mobMin,600),
   A('🎽','10 sesiones de cardio o circuito',cardioSes.size,10),A('🥇','25 sesiones de cardio o circuito',cardioSes.size,25),A('👑','50 sesiones de cardio o circuito',cardioSes.size,50)]],
  ['Ritmo semanal',[
   A('📆','4 días en una semana',maxDaysWeek,4),A('🖐️','5 días en una semana',maxDaysWeek,5),A('🔥','6 días en una semana',maxDaysWeek,6),
   A('🧭','4 semanas con 4 o más días',weeks4,4),A('🛤️','12 semanas con 4 o más días',weeks4,12),A('🏔️','26 semanas con 4 o más días',weeks4,26),
   A('⭐','4 semanas de 5 días',weeks5,4),A('👑','12 semanas de 5 días',weeks5,12)]],
  ['Variedad',[
   A('🎲','15 ejercicios distintos',exSet.size,15),A('🧩','25 ejercicios distintos',exSet.size,25),A('🏆','40 ejercicios distintos',exSet.size,40),
   A('🌈','4 tipos de entrenamiento',catSet.size,4),A('🎨','6 tipos de entrenamiento',catSet.size,6),A('👑','7 tipos de entrenamiento',catSet.size,7)]]
 ].map(([cat,ach])=>({cat,ach,got:ach.filter(a=>a.got).length}));
 return {xp,n,f,best,weekStreak,fullMonths,sets,volume:Math.round(volume),bestWeekVol:Math.round(bestWeekVol),reps,
  cardioMin:Math.floor(cardioMin),circuitMin:Math.floor(circuitMin),mobMin:Math.floor(mobMin),prs,
  level:li+1,levelName:V105_LEVELS[li][1],nextXp:next?next[0]:null,nextName:next?next[1]:null,
  pct:next?Math.min(100,Math.round((xp-V105_LEVELS[li][0])/(next[0]-V105_LEVELS[li][0])*100)):100,
  groups,ach:groups.flatMap(g=>g.ach)};
};
const v105XpHtml=p=>{const nx=p.ach.filter(a=>!a.got).sort((a,b)=>(b.cur/b.goal)-(a.cur/a.goal))[0];return `<div class="card pfcard xpcard"><div class="xpmedal"><div class="xpmedal-ic" aria-hidden="true">🏅<span>${p.level}</span></div><div class="xpmedal-tx"><h3 class="pftitle">Tu experiencia</h3><p class="xpbig">Nivel ${p.level} · ${esc(p.levelName)}</p><p class="muted pfdesc">${p.xp.toLocaleString('es-ES')} XP · ${p.n} sesiones · ${p.f} semanas completas${nx?`<br>Próximo logro: <b>${esc(nx.name)}</b> (${Math.min(nx.cur,nx.goal).toLocaleString('es-ES')}/${nx.goal.toLocaleString('es-ES')})`:''}</p></div></div>
 <div class="xpbar" role="progressbar" aria-valuenow="${p.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progreso al siguiente nivel"><i style="width:${p.pct}%"></i></div>
 <p class="xpmeta"><b>${p.xp.toLocaleString('es-ES')} XP</b>${p.nextXp?` · faltan ${(p.nextXp-p.xp).toLocaleString('es-ES')} XP para ${esc(p.nextName)}`:' · nivel máximo'} · ${p.n} sesiones · ${p.f} semanas completas</p>
 <h4 class="xptitle">Logros <small>${p.ach.filter(a=>a.got).length}/${p.ach.length}</small></h4>
 ${p.groups.map((g,i)=>`<details class="achcat" ${i===0?'open':''}><summary><b>${esc(g.cat)}</b><span>${g.got}/${g.ach.length}</span></summary><div class="achgrid">${g.ach.map(a=>`<div class="ach ${a.got?'got':''}"><span aria-hidden="true">${a.icon}</span><b>${esc(a.name)}</b><small>${a.got?'Conseguido':`${Math.min(a.cur,a.goal).toLocaleString('es-ES')}/${a.goal.toLocaleString('es-ES')}`}</small></div>`).join('')}</div></details>`).join('')}</div>`};
/* v106 · Celebración al completar: compara progreso antes/después de ESTA sesión.
   Sin repetir: lo ya celebrado se guarda en el móvil y no vuelve a salir. */
const v106Celebration=(before,after,seen)=>{
 seen=new Set(seen||[]);
 const gotBefore=new Set((before?.ach||[]).filter(a=>a.got).map(a=>a.name));
 const fresh=(after?.ach||[]).filter(a=>a.got&&!gotBefore.has(a.name)&&!seen.has('ach:'+a.name));
 const levelUp=after&&before&&after.level>before.level&&!seen.has('level:'+after.level)?after.level:0;
 const xpGain=Math.max(0,(after?.xp||0)-(before?.xp||0));
 return {fresh,levelUp,xpGain,keys:[...fresh.map(a=>'ach:'+a.name),...(levelUp?['level:'+levelUp]:[])]};
};
const v106CelebHtml=(c,after)=>{
 if(!c||(!c.fresh.length&&!c.levelUp))return c&&c.xpGain?`<p class="finxp">+${c.xpGain} XP · Nivel ${after.level} ${esc(after.levelName)}</p>`:'';
 const medal=c.fresh[0]?.icon||'🏅';
 return `<section class="finach" role="status" aria-label="Logro desbloqueado"><span class="finconf" aria-hidden="true">${'<i></i>'.repeat(14)}</span>
 <div class="finmedal" aria-hidden="true">${medal}</div>
 <p class="finkick">${c.levelUp&&!c.fresh.length?'¡Nuevo nivel!':'¡Logro desbloqueado!'}</p>
 ${c.levelUp?`<h3>Nivel ${after.level} · ${esc(after.levelName)}</h3>`:''}
 ${c.fresh.map(a=>`<h3>${esc(a.name)}</h3>`).join('')}
 <p class="finxp">+${c.xpGain} XP · ${after.xp.toLocaleString('es-ES')} XP en total${after.nextXp?` · faltan ${(after.nextXp-after.xp).toLocaleString('es-ES')} para ${esc(after.nextName)}`:''}</p>
 <div class="xpbar finbar2" role="progressbar" aria-valuenow="${after.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progreso al siguiente nivel"><i style="width:${after.pct}%"></i></div></section>`;
};
const TERMS_HTML=`<h3>Términos y condiciones</h3><div class="desc rich"><p>Esta app es la herramienta de entrenamiento de <b>Víctor Martínez</b> para sus clientes. Al usarla aceptas usarla solo para tu entrenamiento y cuidar tu contraseña.</p><p>El entrenamiento lo programa tu entrenador a partir de lo que compartes. Si algo te duele o tienes una lesión, para y avísale antes de seguir; la app no sustituye el consejo médico.</p><p>La experiencia y los logros se calculan de tus sesiones registradas y son solo un reconocimiento de tu constancia.</p><p>Qué datos se guardan y tus derechos están explicados en <b>Privacidad en claro</b>, en este mismo apartado.</p></div>`;
async function perfil() {
  const t = me.role === 'TRAINER';
  let xpHtml = '';
  if (!t) { try { const [ses, wks, logs] = await Promise.all([
      allRows(() => sb.from('workout_sessions').select('workout_day_id,completed_at').eq('client_id', me.id).eq('completed', true)),
      allRows(() => sb.from('workout_weeks').select('id,week_start,workout_days(id,title)').eq('client_id', me.id)),
      allRows(() => sb.from('set_logs').select('session_id,weight,reps,duration_seconds,variant,workout_exercises(exercise_id,exercises(name,category)),workout_sessions!inner(client_id,completed,started_at,completed_at,workout_day_id)').eq('workout_sessions.client_id', me.id).eq('workout_sessions.completed', true)).catch(() => [])]);
    xpHtml = v105XpHtml(v105Progress(ses, wks, logs)); } catch (e) { console.error(e); xpHtml = v105XpHtml(v105Progress([], [])); } }
  let localClientData = {}; try { localClientData = JSON.parse(localStorage.getItem('vm_clientdata_' + me.id) || '{}'); } catch (e) {}
  const cd = { contact_phone: me.contact_phone || localClientData.contact_phone || '', training_goal: me.training_goal || localClientData.training_goal || '',
    training_days_per_week: me.training_days_per_week || localClientData.training_days_per_week || '', training_place: me.training_place || localClientData.training_place || '',
    equipment: me.equipment || localClientData.equipment || '', limitations: me.limitations || localClientData.limitations || '' };
  const cdCore = [cd.contact_phone, cd.training_goal, cd.training_days_per_week, cd.training_place].filter(v => String(v || '').trim()).length;
  const cdComplete = cdCore === 4, cdMissing = 4 - cdCore;
  const cdPhone = phoneDigits(cd.contact_phone), cdSummary = [
    cd.training_goal ? `<b>${esc(cd.training_goal)}</b>` : '',
    [cd.training_days_per_week ? `${esc(cd.training_days_per_week)} días/semana` : '', esc(cd.training_place)].filter(Boolean).join(' · '),
    [cdPhone ? `Teléfono ···${esc(cdPhone.slice(-3))}` : '', cd.equipment ? `Material: ${esc(cd.equipment)}` : '', cd.limitations ? 'Limitaciones compartidas' : ''].filter(Boolean).join(' · ')
  ].filter(Boolean);
  const personalizar = `<div class="card pfcard"><h3 class="pftitle">Personalizar</h3><p class="muted pfdesc">Color de la app, tu avatar y avisos. Se guarda solo, al momento.</p><p class="pflab" id="pflab-fondo">Fondo</p><div class="segtab" role="group" aria-labelledby="pflab-fondo"><button type="button" class="segtabbtn ${normTheme(me.theme).startsWith('pro_') ? '' : 'on'}" data-tm="light" aria-pressed="${!normTheme(me.theme).startsWith('pro_')}">Claro</button><button type="button" class="segtabbtn ${normTheme(me.theme).startsWith('pro_') ? 'on' : ''}" data-tm="dark" aria-pressed="${normTheme(me.theme).startsWith('pro_')}">Oscuro</button></div><p class="pflab" id="pflab-color">Color de la aplicación</p><div class="sw" id="sw" role="group" aria-labelledby="pflab-color">${swatchesHtml(normTheme(me.theme))}</div>
   ${t ? '' : `<p class="pflab">Tu avatar en Ejercicios</p><div class="segtab" role="group" aria-label="Avatar"><button type="button" class="segtabbtn ${me.silueta === 'chica' ? '' : 'on'}" data-s="chico" aria-pressed="${me.silueta !== 'chica'}">Chico</button><button type="button" class="segtabbtn ${me.silueta === 'chica' ? 'on' : ''}" data-s="chica" aria-pressed="${me.silueta === 'chica'}">Chica</button></div>
   <p class="pflab">Recordatorio amable</p><p class="muted pfdesc">Si pasan estos días sin entrenar, te lo recordamos al abrir la app, sin notificaciones.</p><label class="flab">Recordarme si no entreno en<select id="remindsel">${[[0,'Nunca (desactivado)'],[2,'2 días'],[3,'3 días'],[4,'4 días'],[5,'5 días'],[7,'7 días']].map(([v,l]) => `<option value="${v}" ${reminderDays() === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`}</div>`;
  const datos = t
    ? `<div class="card pfcard"><h3 class="pftitle">Datos personales</h3><p class="muted pfdesc">El teléfono que verán tus clientes en su Perfil. Se guarda en tu cuenta, no en el código de la app.</p><label class="flab">Teléfono / WhatsApp<input id="myphone" inputmode="tel" autocomplete="tel" placeholder="Ej. 600 123 123" value="${esc(me.contact_phone || '')}"></label><button type="button" id="savephone" class="pfbtn">Guardar contacto</button></div>`
    : `<div class="card pfcard clientdata" id="clientdatacard"><div class="clientdata-head"><h3 class="pftitle">Datos personales</h3><span class="clientdata-badge ${cdComplete ? 'done' : ''}">${cdComplete ? 'Completo' : `${cdCore}/4`}</span></div>
    <div class="clientdata-summary"><p><b>${esc(me.nombre + ' ' + me.apellidos)}</b> · ${esc(me.email)}</p>${cdSummary.map(x => `<p>${x}</p>`).join('')}
     <p class="muted">${cdComplete ? 'Solo los ve Víctor.' : `Te ${cdMissing === 1 ? 'falta 1 dato básico' : `faltan ${cdMissing} datos básicos`} para adaptar mejor tu plan. Es opcional y solo los ve Víctor.`}</p></div>
    <button type="button" id="clientdataedit" class="ghost pfbtn clientdata-toggle" aria-expanded="false" aria-controls="clientdataform">${cdComplete ? 'Cambiar mis datos' : 'Completar datos'}</button>
    <form id="clientdataform" hidden>
     <p class="muted pfdesc">Solo los ve Víctor, para contactarte y adaptar tu plan. No los ven otros clientes.</p>
     <label class="flab">Nombre<input name="nombre" autocomplete="given-name" maxlength="60" required value="${esc(me.nombre)}"></label>
     <label class="flab">Apellidos<input name="apellidos" autocomplete="family-name" maxlength="80" required value="${esc(me.apellidos)}"></label>
     <label class="flab">Tu teléfono / WhatsApp<input name="phone" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="Ej. 600 123 123" value="${esc(cd.contact_phone)}"></label>
     <label class="flab">Tu objetivo<input name="goal" maxlength="160" placeholder="Ej. perder grasa y ganar fuerza" value="${esc(cd.training_goal)}"></label>
     <label class="flab">Días que puedes entrenar por semana<input name="days" type="number" inputmode="numeric" min="1" max="7" placeholder="Ej. 5" value="${esc(cd.training_days_per_week)}"></label>
     <label class="flab">Dónde entrenas<input name="place" maxlength="120" placeholder="Ej. gimnasio, casa, parque" value="${esc(cd.training_place)}"></label>
     <label class="flab">Material que tienes<input name="equipment" maxlength="240" placeholder="Ej. máquinas, mancuernas, banda" value="${esc(cd.equipment)}"></label>
     <label class="flab">Lesiones o limitaciones que quieras compartir<textarea name="limitations" maxlength="500" rows="3" placeholder="Solo si quieres contarlo">${esc(cd.limitations)}</textarea></label>
     <div class="clientdata-actions"><button type="button" id="clientdatacancel" class="ghost pfbtn">Cancelar</button><button type="submit" class="pfbtn">Guardar mis datos</button></div>
    </form></div>`;
  html(`<div class="pflist"><div class="hero pf"><div class="av" aria-hidden="true">${esc(((me.nombre[0] || '') + (me.apellidos[0] || '')).toUpperCase())}</div><div class="pfwho"><h2>${esc(me.nombre + ' ' + me.apellidos)}</h2><small>${esc(me.email)}</small><span class="pfrole">${t ? 'Entrenador' : 'Tu cuenta de entrenamiento'}</span></div></div>
   ${xpHtml}
   ${t ? '' : `<div class="card pfcard" id="contactcard"><h3 class="pftitle">Habla con tu entrenador</h3><p class="muted pfdesc">¿Dudas con tu entrenamiento o con la app? Escríbele a <b>Víctor Martínez</b>.</p><div id="contactbody"><p class="muted">Buscando su contacto…</p></div></div>`}
   <h3 class="pfsection">Ajustes</h3>
   ${datos}
   ${personalizar}
   ${t ? '' : `<h3 class="pfsection">Tutorial</h3>${TUTORIAL}`}
    <div class="card pfcard"><h3 class="pftitle">Términos y condiciones</h3><p class="muted pfdesc">Las reglas de uso, tu privacidad y cómo descargar o borrar tus datos.</p>
     <button type="button" id="termsbtn" class="ghost pfbtn">Ver términos y condiciones</button>
     <button type="button" id="privbtn" class="ghost pfbtn">Ver privacidad en claro</button>
     ${t ? '<p class="muted pfdesc">El consentimiento de salud lo acepta cada cliente en su cuenta; en la tuya de entrenador no hace falta marcarlo.</p>' : `<label class="checkrow"><input type="checkbox" id="consent" ${me.consent_at || localStorage.getItem(consentKey()) ? 'checked' : ''}><span>Acepto que se guarde mi entrenamiento para programarlo y seguirlo.</span></label>`}
     <button type="button" id="exportbtn" class="ghost pfbtn">Descargar mis datos</button>
     ${t ? '' : `<p class="pflab">Exportar mi historial</p>${exportBtnsHtml}`}
     <button type="button" id="deletebtn" class="ghost pfbtn dangerbtn">Borrar mi cuenta</button></div>
   <div class="card pfcard"><h3 class="pftitle">Cerrar sesión</h3><p class="muted pfdesc">Cierra tu cuenta en este móvil. Tus entrenamientos quedan guardados.</p><button type="button" id="lo" class="ghost pfbtn">Cerrar sesión</button></div><p class="muted pfversion">Versión ${APP_VERSION} de la app</p></div>`);
  $app.onclick = async e => {
    const sv = e.target.dataset.s;
    if (sv) {
      const prevSil = me.silueta; me.silueta = sv; document.querySelectorAll('[data-s]').forEach(b => { b.classList.toggle('on', b.dataset.s === sv); b.setAttribute('aria-pressed', b.dataset.s === sv); });
      try { await ok(sb.from('profiles').update({ silueta: sv }).eq('id', me.id)); } catch (er) { console.error(er); me.silueta = prevSil; document.querySelectorAll('[data-s]').forEach(b => b.classList.toggle('on', b.dataset.s === prevSil)); toast('No se ha podido guardar la silueta.'); }
      return;
    }
    const setTheme = async k => {
      const prevTheme = me.theme; me.theme = k; applyTheme(k); const dk = k.startsWith('pro_');
      document.querySelectorAll('[data-tm]').forEach(b => { b.classList.toggle('on', (b.dataset.tm === 'dark') === dk); b.setAttribute('aria-pressed', (b.dataset.tm === 'dark') === dk); });
      document.getElementById('sw').innerHTML = swatchesHtml(k);
      try { await ok(sb.from('profiles').update({ theme: k }).eq('id', me.id)); } catch (er) { console.error(er); me.theme = prevTheme; applyTheme(prevTheme); document.getElementById('sw').innerHTML = swatchesHtml(normTheme(prevTheme)); toast('No se ha podido guardar el tema.'); }
    };
    const md = e.target.closest('[data-tm]');
    if (md) { const cur = normTheme(me.theme), isD = cur.startsWith('pro_'), want = md.dataset.tm === 'dark', col = isD ? cur.slice(4) : cur; if (want === isD) return; await setTheme(want ? 'pro_' + L2D[col] : D2L[col]); return; }
    const k = e.target.dataset.t; if (!k) return; await setTheme(k);
  };
  document.getElementById('privbtn').onclick = privacyModal;
  document.getElementById('termsbtn').onclick = () => modal(TERMS_HTML);
  document.getElementById('exportbtn').onclick = async ev => { ev.target.disabled = true; try { await exportMyData(); toast('Datos descargados'); } catch (e) { console.error(e); toast('No se han podido descargar.'); } finally { ev.target.disabled = false; } };
  document.getElementById('deletebtn').onclick = deleteAccountFlow;
  const consentEl=document.getElementById('consent'); if(consentEl) consentEl.onchange = async ev => { const saved = await setConsent(ev.target.checked); toast(saved ? 'Preferencia guardada' : 'Guardado solo en este móvil por ahora.'); };
  const sp = document.getElementById('savephone');
  if (sp) sp.onclick = async () => {
    const phone = document.getElementById('myphone').value.replace(/\D/g, '');
    sp.disabled = true;
    try { await ok(sb.from('profiles').update({ contact_phone: phone || null }).eq('id', me.id)); me.contact_phone = phone; toast('Contacto guardado'); }
    catch (e) { console.error(e); toast('Aún no se puede guardar en tu cuenta. Inténtalo más tarde.'); }
    finally { sp.disabled = false; }
  };
  const cdf = document.getElementById('clientdataform'), cdEdit = document.getElementById('clientdataedit');
  const setClientDataOpen = open => { if (!cdf || !cdEdit) return; cdf.hidden = !open; cdEdit.hidden = open; cdEdit.setAttribute('aria-expanded', String(open)); if (open) cdf.querySelector('input')?.focus({ preventScroll: true }); };
  if (cdEdit) cdEdit.onclick = () => setClientDataOpen(true);
  const cdCancel = document.getElementById('clientdatacancel');
  if (cdCancel) cdCancel.onclick = () => { cdf.reset(); setClientDataOpen(false); cdEdit.focus({ preventScroll: true }); };
  if (cdf) cdf.onsubmit = async ev => {
    ev.preventDefault(); const f = new FormData(ev.target), btn = cdf.querySelector('button'); btn.disabled = true;
    const row = { nombre: String(f.get('nombre') || '').trim() || me.nombre, apellidos: String(f.get('apellidos') || '').trim() || me.apellidos, contact_phone: phoneDigits(f.get('phone')) || null, training_goal: String(f.get('goal') || '').trim() || null,
      training_days_per_week: f.get('days') ? Math.min(7, Math.max(1, +f.get('days') || 0)) : null,
      training_place: String(f.get('place') || '').trim() || null, equipment: String(f.get('equipment') || '').trim() || null,
      limitations: String(f.get('limitations') || '').trim() || null };
    let msg = 'Datos guardados. Solo los ve Víctor.';
    try { await ok(sb.from('profiles').update(row).eq('id', me.id)); try { localStorage.removeItem('vm_clientdata_' + me.id); } catch (er) {} }
    catch (e) { console.error(e); try { localStorage.setItem('vm_clientdata_' + me.id, JSON.stringify(row)); } catch (er) {} msg = 'Guardado solo en este móvil por ahora.'; }
    Object.assign(me, row); await perfil(); document.getElementById('clientdatacard')?.scrollIntoView({ block: 'center' }); toast(msg);
  };
  const cb = document.getElementById('contactbody');
  if (cb) (async () => {
    let phone = CONTACT_PHONE, email = CONTACT_EMAIL;
    try { const r = await sb.rpc('get_trainer_contact'); if (!r.error && r.data) { phone = String(r.data.phone || phone).replace(/\D/g, ''); email = r.data.email || email; } } catch (e) { console.error(e); }
    if (!document.body.contains(cb)) return;
    const intl = phone.length === 9 ? '34' + phone : phone;
    cb.innerHTML = phone
      ? `<a class="btn pfbtn wabtn" href="https://wa.me/${intl}" target="_blank" rel="noopener">${WA_IC}Escribir por WhatsApp</a><a class="btn ghost pfbtn" href="tel:+${intl}">Llamar</a>`
      : email ? `<a class="btn pfbtn" href="mailto:${esc(email)}">Escribir un email</a>`
      : '<p class="muted">Víctor aún no ha publicado su contacto en la app. Escríbele por donde habléis normalmente.</p>';
  })();
  const rs = document.getElementById('remindsel');
  if (rs) rs.onchange = async () => { try { localStorage.setItem('vm_remind_' + me.id, rs.value); } catch (e) {} try { await ok(sb.from('profiles').update({ reminder_days: +rs.value }).eq('id', me.id)); } catch (e) { /* columna la actualización de servidor pendiente: queda en el móvil */ } toast(+rs.value ? 'Recordatorio activado' : 'Recordatorio desactivado'); };
  bindExport(me.id, me.nombre + ' ' + me.apellidos);
  document.getElementById('lo').onclick = () => sb.auth.signOut();
}
async function ver(h) {
  const s = await ok(sb.from('workout_sessions').select('*,profiles(nombre,apellidos),workout_days(id,day_name,title,workout_exercises(id,exercise_order,sets,reps_min,reps_max,track_mode,duration_target,trainer_notes,exercises(name))),set_logs(*)').eq('id', h[1]).single());
  const ex = [...s.workout_days.workout_exercises].sort((a, b) => a.exercise_order - b.exercise_order);
  const can = me.role === 'CLIENT' && s.completed && Date.now() - new Date(s.completed_at) < 3 * 864e5;
  html(`<a class="backlink" href="${me.role === 'TRAINER' ? '#/seg' : '#/hist'}">← Volver</a><h2>${esc(s.workout_days.day_name)} — ${esc(cleanTitle(s.workout_days))}</h2>
   <p class="muted">${me.role === 'TRAINER' ? esc(s.profiles.nombre + ' ' + s.profiles.apellidos) + ' · ' : ''}${s.completed_at ? fd(s.completed_at) : 'En curso'} · RPE ${s.rpe ?? '—'}/10</p>
   ${can ? `<a class="btn" href="#/sesion/${s.workout_day_id}">✏️ Editar sesión</a><p class="muted c"><small>Editable hasta el ${fd(new Date(s.completed_at).getTime() + 3 * 864e5)}</small></p>` : ''}
   ${v74StripComments(s.observations) ? `<div class="card histquote">“${esc(v74StripComments(s.observations))}”</div>` : ''}
   ${ex.map(x => { const logs = s.set_logs.filter(l => l.workout_exercise_id === x.id).sort((a, b) => a.set_number - b.set_number), variant = parseVariant(logs.find(l => l.variant)?.variant).base; return `<div class="card histex"><div class="histex-head"><b>${esc(x.exercises.name)}</b><small>${x.track_mode === 'time' ? `${x.sets} × ${fmtTime(x.duration_target)}` : `${x.sets} × ${x.reps_min}–${x.reps_max}`}${variant && VARIANTS[variant] ? ' · ' + esc(VARIANTS[variant]) : ''}</small></div>${logs.map(l => `<div class="set histset"><span>Serie ${l.set_number}${parseVariant(l.variant).type !== 'normal' ? ' · ' + SET_TYPES[parseVariant(l.variant).type] : ''}</span>${x.track_mode === 'time' ? `<b>${fmtTime(l.duration_seconds)}</b>` : `<b>${+l.weight} kg <small>× ${l.reps}</small></b>`}</div>`).join('') || '<div class="muted histnone">Sin registros</div>'}</div>`; }).join('')}
   <div class="card v74card histcomments" id="cmtcard"><h3>Comentarios de esta sesión</h3><div id="cmtlist"><p class="muted">Cargando…</p></div>
   <form id="cmtform"><label class="flab">Sobre<select name="anchor"><option value="">Toda la sesión</option>${ex.map(x => `<option value="${x.id}">${esc(x.exercises.name)}</option>`).join('')}</select></label>
   <label class="flab">${me.role === 'TRAINER' ? 'Tu respuesta' : 'Tu comentario'}<textarea name="body" maxlength="500" required placeholder="${me.role === 'TRAINER' ? 'Responde a tu cliente…' : 'Ej. en la última serie me molestó el hombro'}"></textarea></label>
   <button class="v74btn">${me.role === 'TRAINER' ? 'Responder aquí' : 'Enviar comentario'}</button></form>
   <div id="cmtwa"></div></div>`);
  const exName = id => ex.find(x => x.id === id)?.exercises.name || '';
  const paintComments = async () => {
    /* v103: fusionar tabla y marcadores antiguos; si la tabla existe pero el
       comentario viejo viajó en observations, debe verse igual al responder. */
    const markerList = [...v74ParseComments(s.observations),
      ...v74ParseReplies(s.workout_days.title).filter(r => r.session_id === s.id),
      ...ex.flatMap(x => v74ParseReplies(x.trainer_notes).filter(r => r.session_id === s.id))];
    let list = null;
    try { const tableList = (await ok(sb.from('session_comments').select('*').eq('session_id', s.id).order('created_at'))).map(r => ({ workout_exercise_id: r.workout_exercise_id, body: r.body, author_role: r.author_role, created_at: r.created_at }));
      list = [...markerList.filter(mk => !tableList.some(t2 => t2.body === mk.body && t2.author_role === mk.author_role)), ...tableList]; }
    catch (e) { list = markerList; }
    const el = document.getElementById('cmtlist'); if (!el) return;
    el.innerHTML = list.length ? list.map(c => `<div class="cmtitem"><b>${c.author_role === 'TRAINER' ? 'Víctor' : esc(s.profiles.nombre)}</b>${c.workout_exercise_id ? ` <small class="muted">· ${esc(exName(c.workout_exercise_id))}</small>` : ' <small class="muted">· sesión</small>'}<br>${esc(c.body)}</div>`).join('')
      : '<p class="muted">Sin comentarios todavía.</p>';
  };
  paintComments();
  (async () => { /* WhatsApp enlazado sin teléfono en el código */
    const wa = document.getElementById('cmtwa'); if (!wa) return;
    const txt = encodeURIComponent('Hola, sobre mi sesión del ' + (s.completed_at ? fd(s.completed_at) : '') + ' (' + cleanTitle(s.workout_days) + '): ');
    if (me.role === 'TRAINER') { wa.innerHTML = `<a class="btn v74btn wabtn" href="https://api.whatsapp.com/send?text=${txt}" target="_blank" rel="noopener">${WA_IC}Responder por WhatsApp</a>`; return; }
    let phone = CONTACT_PHONE;
    try { const r = await sb.rpc('get_trainer_contact'); if (!r.error && r.data?.phone) phone = String(r.data.phone).replace(/\D/g, ''); } catch (e) {}
    if (phone) wa.innerHTML = `<a class="btn v74btn wabtn" href="https://wa.me/${phone.length === 9 ? '34' + phone : phone}?text=${txt}" target="_blank" rel="noopener">${WA_IC}Escribir a Víctor por WhatsApp</a>`;
  })();
  document.getElementById('cmtform').onsubmit = async ev => {
    ev.preventDefault(); const f = new FormData(ev.target), body = f.get('body').trim(), anchor = f.get('anchor') || null;
    if (!body) return; const btn = ev.target.querySelector('button'); btn.disabled = true;
    try {
      try { await ok(sb.from('session_comments').insert({ session_id: s.id, client_id: s.client_id, workout_exercise_id: anchor, author_id: me.id, author_role: me.role, body })); }
      catch (e) { /* fallback compatible sin migración */
        if (me.role === 'CLIENT') {
          const marker = `[[VM-CMT|${anchor || '-'}|${new Date().toISOString()}]] ` + body.replace(/\n/g, ' ');
          const obs = ((s.observations || '') + '\n' + marker).trim();
          if (obs.length > 2000) throw new Error('obs-long');
          await ok(sb.from('workout_sessions').update({ observations: obs }).eq('id', s.id)); s.observations = obs;
        } else if (anchor) {
          const x = ex.find(y => y.id === anchor);
          const kept = String(x.trainer_notes || '').split('\n').filter(l => !l.includes(`[[VM-REPLY|${s.id}|`)).join('\n').trim();
          x.trainer_notes = (kept + `\n[[VM-REPLY|${s.id}|${anchor}]] ` + body.replace(/\n/g, ' ')).trim();
          await ok(sb.from('workout_exercises').update({ trainer_notes: x.trainer_notes }).eq('id', anchor));
        } else {
          const base = cleanTitle(s.workout_days), circ = String(s.workout_days.title).match(CIRCUIT_RE)?.[0] || '';
          s.workout_days.title = base + circ + ` [[VM-REPLY|${s.id}|-]] ` + body.replace(/\n/g, ' ');
          await ok(sb.from('workout_days').update({ title: s.workout_days.title }).eq('id', s.workout_days.id));
        }
      }
      ev.target.reset(); toast(me.role === 'TRAINER' ? 'Respuesta guardada' : 'Comentario enviado'); paintComments();
    } catch (e) { console.error(e); toast(e.message === 'obs-long' ? 'La sesión ya tiene muchos comentarios. Escríbele por WhatsApp.' : 'No se ha podido guardar el comentario.'); }
    finally { btn.disabled = false; }
  };
}
async function exView(cid, back) {
  const L = await allRows(() => sb.from('set_logs').select('weight,reps,variant,workout_exercises(exercise_id,exercises(name,category,muscle_group)),workout_sessions!inner(started_at,client_id,completed)').eq('workout_sessions.client_id', cid).eq('workout_sessions.completed', true));
  let sil = cid === me.id ? me.silueta : null;
  if (cid !== me.id) { try { sil = (await ok(sb.from('profiles').select('silueta').eq('id', cid).single())).silueta; } catch (er) { sil = null; } }
  const g = {}, hasData = new Set();
  L.forEach(l => {
    if (l.weight == null || l.reps == null || parseVariant(l.variant).type === 'calentamiento') return;
    const x = l.workout_exercises, k = x.exercise_id, d = l.workout_sessions.started_at, w = +l.weight, variant = parseVariant(l.variant).base;
    g[k] ??= { n: x.exercises.name, c: x.exercises.category, mg: x.exercises.muscle_group || '', byVariant: {} };
    if (x.exercises.muscle_group) hasData.add(x.exercises.muscle_group);
    g[k].byVariant[variant] ??= {};
    const by = g[k].byVariant[variant], o = by[d];
    if (!o || w > o.w || (w === o.w && l.reps > o.r)) by[d] = { w, r: l.reps };
  });
  const ptsOf = (byVariant, variant) => {
    if (variant) { const src = byVariant[variant] || {}; return Object.keys(src).sort().map(d => ({ d, ...src[d] })); }
    const src = {}; /* mismo día con varias variantes: se queda la mejor serie, no la última que llegue */
    Object.values(byVariant).forEach(bv => Object.entries(bv).forEach(([d, v]) => { if (!src[d] || v.w > src[d].w || (v.w === src[d].w && v.r > src[d].r)) src[d] = v; }));
    return Object.keys(src).sort().map(d => ({ d, ...src[d] }));
  };
  const chart = (pts, unit = 'kg') => {
    const W = 300, H = 140, l = 34, r = 10, t = 16, b = 24, v = pts.map(p => p.w), hi = Math.max(...v), lo = Math.min(...v), pad = hi === lo ? 5 : (hi - lo) * .15, mx = hi + pad, mn = Math.max(0, lo - pad);
    const t0 = new Date(pts[0].d).getTime(), t1 = new Date(pts[pts.length - 1].d).getTime(), X = i => l + (t1 > t0 ? (new Date(pts[i].d).getTime() - t0) / (t1 - t0) * (W - l - r) : (W - l - r) / 2), Y = w => t + (mx - w) / (mx - mn) * (H - t - b);
    const grid = [lo, hi].filter((w, i, a) => a.indexOf(w) === i).map(w => `<line x1="${l}" x2="${W - r}" y1="${Y(w)}" y2="${Y(w)}" stroke="#e5eaf3"/><text x="${l - 4}" y="${Y(w) + 3}" text-anchor="end" font-size="9" fill="#6b7280">${fmtKg(w)}</text>`).join('');
    const bestI = v.indexOf(hi), labI = [...new Set([0, bestI, pts.length - 1])];
    const dots = pts.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.w)}" r="${labI.includes(i) ? 4 : 3}" style="fill:var(--b)"><title>${fd(p.d)}: ${unit === 'kg' ? fmtKg(p.w) + ' kg' + (p.r ? ' × ' + p.r : '') : p.w + ' reps'}</title></circle>${labI.includes(i) ? `<text class="chartlab" x="${Math.min(W - r - 14, Math.max(l + 14, X(i)))}" y="${Math.max(11, Y(p.w) - 9)}" text-anchor="middle" font-size="10" font-weight="700">${fmtKg(p.w)}</text>` : ''}`).join('');
    const xl = pts.map((p, i) => pts.length <= 6 || i === 0 || i === pts.length - 1 ? `<text x="${Math.min(W - r - 16, Math.max(l + 16, X(i)))}" y="${H - 6}" text-anchor="middle" font-size="9" fill="#6b7280">${fdShort(p.d)}</text>` : '').join('');
    return `<svg viewBox="0 0 ${W} ${H}" class="chart">${grid}<polyline fill="none" style="stroke:var(--b)" stroke-width="2.5" points="${pts.map((p, i) => X(i) + ',' + Y(p.w)).join(' ')}"/>${dots}${xl}</svg>`;
  };
  const bodyHtml = pts => {
    if (!pts.length) return '<p class="muted"><small>Sin registros con este filtro.</small></p>';
    /* 0 kg = peso corporal: si hay sesiones con carga, la progresión en kg usa solo esas;
       si todas son a peso corporal, se muestra la progresión en repeticiones */
    const wp = pts.filter(p => p.w > 0);
    if (!wp.length) {
      const rp = pts.map(p => ({ d: p.d, w: p.r, r: p.r })), last = rp[rp.length - 1], best = Math.max(...rp.map(p => p.w)), dl = last.w - rp[0].w;
      return `<div class="exstats"><div><small>Última</small><b>${last.w} reps</b><span>${fd(last.d)}</span></div><div><small>Mejor</small><b>${best} reps</b><span>Peso corporal</span></div><div><small>Desde el inicio</small><b>${dl > 0 ? '+' : ''}${dl} reps</b><span>${rp.length} sesiones</span></div></div>${chart(rp, 'reps')}<div class="exhist">${rp.slice().reverse().map(p => `<div class="exhrow"><span>${fd(p.d)}</span><b>${p.w} reps</b></div>`).join('')}</div>`;
    }
    pts = wp;
    const last = pts[pts.length - 1], best = Math.max(...pts.map(p => p.w)), dl = Math.round((last.w - pts[0].w) * 10) / 10, rm = Math.max(...pts.map(p => p.w * (1 + Math.min(p.r, 12) / 30))) /* Epley se infla en series largas: tope 12 reps */;
    const t4 = v74Trend(pts, 4, today()), t12 = v74Trend(pts, 12, today());
    const trendTxt = [t4 ? `4 sem: ${t4.diff > 0 ? '+' : ''}${fmtKg(t4.diff)} kg (${t4.pct > 0 ? '+' : ''}${fmtKg(t4.pct)}%)` : '', t12 ? `12 sem: ${t12.diff > 0 ? '+' : ''}${fmtKg(t12.diff)} kg (${t12.pct > 0 ? '+' : ''}${fmtKg(t12.pct)}%)` : ''].filter(Boolean).join(' · ');
    return `<div class="exstats"><div><small>Último</small><b>${fmtKg(last.w)} kg</b><span>${fd(last.d)}</span></div><div><small>PR</small><b>${fmtKg(best)} kg</b><span>1RM est. ${Math.round(rm)} kg</span></div><div><small>Desde el inicio</small><b>${dl > 0 ? '+' : ''}${fmtKg(dl)} kg</b><span>${pts.length} sesiones</span></div></div>${trendTxt ? `<p class="extrend">Tendencia · ${trendTxt}</p>` : ''}${chart(pts)}<div class="exhist">${pts.slice().reverse().map(p => `<div class="exhrow"><span>${fd(p.d)}</span><b>${fmtKg(p.w)} kg <small>× ${p.r}</small></b></div>`).join('')}</div>`;
  };
  const items = Object.entries(g).sort((a, b) => a[1].n.localeCompare(b[1].n)).map(([id, e]) => {
    const variants = Object.keys(e.byVariant).filter(v2 => v2);
    const chips = variants.length > 0 ? `<div class="vchips"><button class="vchip on" data-v="">Todas</button>${variants.filter(v2 => VARIANTS[v2]).map(v2 => `<button class="vchip" data-v="${esc(v2)}">${esc(VARIANTS[v2])}</button>`).join('')}</div>` : '';
    const all = ptsOf(e.byVariant, ''), wp = all.filter(x2 => x2.w > 0), last = wp[wp.length - 1] || all[all.length - 1];
    const sum = last ? (wp.length ? `Último ${fmtKg(last.w)}&nbsp;kg · PR ${fmtKg(Math.max(...wp.map(x2 => x2.w)))}&nbsp;kg` : `Peso corporal · Última ${last.r}&nbsp;reps`) : '';
    const p = libPoseFor(e.n), src = p && (window.POSES || {})[p[0]];
    const mats = materialOf({ name: e.n });
    const bits = [e.mg, CATS[e.c]?.[0], ...mats].filter(Boolean);
    return `<details class="card it ${cc(e.c)}" data-exid="${id}" data-mg="${esc(e.mg)}" data-q="${esc(normTxt(e.n + ' ' + e.mg))}"><summary class="exsum"><span class="exic" aria-hidden="true">${src ? `<img src="${src}" alt="">` : '🏋️'}</span><span class="exsum-main"><b>${esc(e.n)}</b><span class="exmeta">${bits.map(b => `<span>◎ ${esc(b)}</span>`).join('')}</span><small>${sum}</small></span></summary>${chips}<div class="vbody">${bodyHtml(all)}</div></details>`;
  });
  const zonesOf = view => [...new Set((SIL[sil] || SIL.chico).z[view].map(([k]) => k))].filter(k => hasData.has(k));
  const chipsHtml = view => zonesOf(view).map(k => `<button type="button" class="mgchip" data-mgchip="${esc(k)}" aria-pressed="false">${esc(k)}</button>`).join('');
  const silhouette = `<div class="silcard"><div class="segtab bodyswitch" data-view="front" role="group" aria-label="Vista del cuerpo"><i class="segpill" aria-hidden="true"></i><button type="button" class="segtabbtn on" data-view="front" aria-pressed="true">Frontal</button><button type="button" class="segtabbtn" data-view="back" aria-pressed="false">Posterior</button></div>
   <div class="bodywrap"><div id="bodyFront">${bodySvg('front', hasData, null, sil)}</div><div id="bodyBack" style="display:none">${bodySvg('back', hasData, null, sil)}</div></div>
   <p class="muted c silhint">Destacados, los músculos con registros. Toca la figura o un nombre.</p>
   <div class="mgchips" id="mgChips">${chipsHtml('front')}</div>
   <p class="muted c" id="mgLabel"></p></div>`;
  const byMuscle = v74SetsByMuscle(L.map(l => ({ d: l.workout_sessions.started_at, mg: l.workout_exercises.exercises.muscle_group, type: parseVariant(l.variant).type })), monday(today()));
  const muscleCard = Object.keys(byMuscle).length ? `<div class="card v74card"><h3>Series por músculo esta semana</h3><div class="chips">${Object.entries(byMuscle).sort((a, b) => b[1] - a[1]).map(([mg, n]) => `<span class="chip done">${esc(mg)} · ${n}</span>`).join('')}</div></div>` : '';
  const wSeries = v74WeightSeries(await fetchCheckins(cid));
  const weightCard = wSeries.length ? `<div class="card v74card"><h3>Peso corporal</h3><p class="muted"><small>Último: ${fmtKg(wSeries[wSeries.length - 1].w)} kg · ${fd(wSeries[wSeries.length - 1].d)} (si consta)</small></p>${wSeries.length > 1 ? chart(wSeries) : ''}</div>` : '';
  html(`${back ? `<a href="${back}">← Volver</a>` : ''}<h2 class="exhero">Ejercicios</h2><p class="muted exsub">Explora la biblioteca y toca un músculo para ver tu progresión.</p>${silhouette}<p class="muted">Cada punto es tu mejor serie de la sesión.</p>${muscleCard}${weightCard}${items.length ? '<div class="libsearch"><input id="exq" type="search" placeholder="🔎 Buscar ejercicio, músculo…" aria-label="Buscar ejercicio" autocomplete="off"></div><div class="exseg" role="group" aria-label="Ver ejercicios"><button type="button" class="on" data-exseg="todos">Todos</button><button type="button" data-exseg="fav">★ Favoritos</button><button type="button" data-exseg="rec"><svg class="segic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg> Recientes</button></div><p class="muted" id="exnone" hidden>Sin ejercicios con ese filtro. Prueba con otro nombre o quita el músculo elegido.</p>' : ''}<div id="exList">${items.join('') || '<div class="card empty"><b>Todavía no hay registros</b>Completa tu primera sesión y aquí verás tu progresión.</div>'}</div>`);
  let activeMg = null, bodyView = 'front', segF = 'todos';
  $app.querySelectorAll('[data-exseg]').forEach(b => b.onclick = () => { segF = b.dataset.exseg; $app.querySelectorAll('[data-exseg]').forEach(x => x.classList.toggle('on', x === b)); setMg(activeMg); });
  document.getElementById('exq')?.addEventListener('input', () => setMg(activeMg));
  const redrawBody = () => { document.getElementById('bodyFront').innerHTML = bodySvg('front', hasData, activeMg, sil); document.getElementById('bodyBack').innerHTML = bodySvg('back', hasData, activeMg, sil); };
  const setMg = mg => {
    activeMg = mg; redrawBody();
    $app.querySelectorAll('[data-mgchip]').forEach(c => { const on = c.dataset.mgchip === activeMg; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); });
    document.getElementById('mgLabel').innerHTML = activeMg ? `<small>Mostrando: <b>${esc(activeMg)}</b> · <a href="#" id="mgClear">ver todos</a></small>` : '';
    const q = normTxt(document.getElementById('exq')?.value || ''); const segIds = segF === 'fav' ? favIds() : segF === 'rec' ? recentIds() : null; let vis = 0; $app.querySelectorAll('#exList [data-exid]').forEach(d2 => { const show = (!activeMg || d2.dataset.mg === activeMg) && (!q || d2.dataset.q.includes(q)) && (!segIds || segIds.includes(d2.dataset.exid)); d2.style.display = show ? '' : 'none'; if (show) vis++; }); const none = document.getElementById('exnone'); if (none) none.hidden = vis > 0;
    const clr = document.getElementById('mgClear'); if (clr) clr.onclick = ev2 => { ev2.preventDefault(); setMg(null); };
  };
  $app.querySelector('.bodyswitch').addEventListener('click', e => {
    const b = e.target.closest('.segtabbtn'); if (!b || b.dataset.view === bodyView) return;
    bodyView = b.dataset.view;
    const sw = $app.querySelector('.bodyswitch'); sw.dataset.view = bodyView;
    sw.querySelectorAll('.segtabbtn').forEach(x2 => { const on = x2 === b; x2.classList.toggle('on', on); x2.setAttribute('aria-pressed', on); });
    document.getElementById('bodyFront').style.display = bodyView === 'front' ? '' : 'none';
    document.getElementById('bodyBack').style.display = bodyView === 'back' ? '' : 'none';
    document.getElementById('mgChips').innerHTML = chipsHtml(bodyView);
    if (activeMg && !zonesOf(bodyView).includes(activeMg)) setMg(null); else setMg(activeMg);
  });
  $app.querySelector('.bodywrap').addEventListener('click', e => {
    const el = e.target.closest('[data-mg]'); if (!el) return;
    setMg(activeMg === el.dataset.mg ? null : el.dataset.mg);
  });
  document.getElementById('mgChips').addEventListener('click', e => {
    const c = e.target.closest('[data-mgchip]'); if (!c) return;
    setMg(activeMg === c.dataset.mgchip ? null : c.dataset.mgchip);
  });
  $app.querySelectorAll('.vchips').forEach(row => row.addEventListener('click', e => {
    const b = e.target.closest('.vchip'); if (!b) return;
    row.querySelectorAll('.vchip').forEach(c2 => c2.classList.toggle('on', c2 === b));
    const det = row.closest('[data-exid]'), id = det.dataset.exid;
    det.querySelector('.vbody').innerHTML = bodyHtml(ptsOf(g[id].byVariant, b.dataset.v));
  }));
}


/* ---------- v102 · Tandas 1+2 auditoría entrenador ----------
   Patrón de semana por cliente y recientes/favoritos viven en localStorage
   (este móvil): no tocan SQL ni datos reales. El material del filtro se
   infiere del nombre porque exercises no tiene columna de material. */
const v102Ls=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k)||'null');return v??d}catch(e){return d}};
const v102LsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const patternKey=cid=>'vm_pattern_'+(me?.id||'anon')+'_'+cid;
const readPattern=cid=>{const p=v102Ls(patternKey(cid),null);return p&&Array.isArray(p.days)&&p.days.length?p:null};
const favIds=()=>v102Ls('vm_ex_fav',[]);
const recentIds=()=>v102Ls('vm_ex_recent',[]);
const pushRecent=ids=>v102LsSet('vm_ex_recent',[...new Set([...ids,...recentIds()])].slice(0,30));
const toggleFav=id=>{const f=favIds(),i=f.indexOf(id);i<0?f.push(id):f.splice(i,1);v102LsSet('vm_ex_fav',f);return i<0};
/* v103 · bases rápidas: favoritos/recientes locales, usar en cliente y duplicar */
const baseFavIds=()=>v102Ls('vm_base_fav',[]);
const baseRecentIds=()=>v102Ls('vm_base_recent',[]);
const pushBaseRecent=id=>v102LsSet('vm_base_recent',[...new Set([id,...baseRecentIds()])].slice(0,20));
const toggleBaseFav=id=>{const f=baseFavIds(),i=f.indexOf(id);i<0?f.push(id):f.splice(i,1);v102LsSet('vm_base_fav',f);return i<0};
const DAY_NAMES=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];

/* ---------- v118 · CARGAR UNA BASE DE SESIÓN EN UN DÍA ----------
   Mismo selector (buscador, favoritas, recientes) para montar una base de
   semana y para programar la semana de un cliente. Siempre copia
   independiente: editar el destino no toca la base y viceversa. Si el día
   ya tiene ejercicios se pregunta sustituir o añadir debajo. */
const baseCfgOf=t=>{const cfg=tplCfg(t);if(cfg)return cfg;const ex=t?.template_exercises||[];
  return isHiitTitle(t?.name)&&ex.length&&ex.every(x=>x.track_mode==='time')
    ?{type:'circuit',kind:'hiit',rounds:Math.min(12,Math.max(1,...ex.map(x=>+x.sets||1))),roundRest:60}:null};
const basePickSub=t=>{const cfg=baseCfgOf(t),n=t.template_exercises?.length||0;
  return `${cfg?`Circuito ${cfg.kind==='movilidad'?'movilidad':'HIIT'} · ${cfg.rounds} rondas · `:''}${n?n+' ejercicio'+(n===1?'':'s'):'Sin ejercicios todavía'}`};
const sortedTplEx=full=>[...(full.template_exercises||[])].sort((a,b)=>(a.exercise_order||0)-(b.exercise_order||0));
async function loadBaseIntoDayModal({contextLabel,currentCount=0,onLoad}){
  let bases=[];
  try{bases=await ok(sb.from('session_templates').select('id,name,template_exercises(id)').order('name'));}
  catch(e){console.error(e);toast('No se han podido cargar tus bases de sesión.');return;}
  if(!bases.length){toast('Aún no tienes bases de sesión. Crea una en Bases → Sesiones.');return;}
  const m=modal(`<h3>Cargar desde una base</h3>
   <p class="muted">${esc(contextLabel)}. Se copia el entreno completo (título, tipo y ejercicios con su dosis). La base no se toca.</p>
   <input id="pickbaseq" type="search" placeholder="🔎 Buscar base de sesión" aria-label="Buscar base de sesión">
   <div class="manytabs" role="group" aria-label="Lista de bases"><button type="button" data-btab="all" class="on">Todas</button><button type="button" data-btab="recent">Recientes</button><button type="button" data-btab="fav">★ Favoritas</button></div>
   <div id="pickbaselist" class="manylist"></div><p class="muted" id="pickbaseempty" hidden></p>
   <p class="err" id="pickbasee" role="alert"></p>`);
  let tab='all',busy=false;
  const list=m.querySelector('#pickbaselist'),err=m.querySelector('#pickbasee');
  const paintTabs=()=>m.querySelectorAll('[data-btab]').forEach(b=>{b.classList.toggle('on',b.dataset.btab===tab);b.style.setProperty('color',b.dataset.btab===tab?'#fff':'var(--d)','important');});
  const paint=()=>{
    const q=normTxt(m.querySelector('#pickbaseq').value);
    let rows=bases.filter(t=>!q||normTxt(tplTitle(t)).includes(q));
    if(tab==='recent'){const r=baseRecentIds();rows=rows.filter(t=>r.includes(t.id)).sort((a,b)=>r.indexOf(a.id)-r.indexOf(b.id));}
    if(tab==='fav'){const f=baseFavIds();rows=rows.filter(t=>f.includes(t.id));}
    const favs=baseFavIds();
    list.innerHTML=rows.map(t=>`<div class="manyrow basepickrow">
      <button type="button" class="basepick" data-pickbase="${t.id}"><span><b>${esc(tplTitle(t))}</b><small>${esc(basePickSub(t))}</small></span></button>
      <button type="button" class="favbtn ${favs.includes(t.id)?'on':''}" data-pickfav="${t.id}" aria-label="${favs.includes(t.id)?'Quitar de favoritas':'Marcar favorita'}: ${esc(tplTitle(t))}" aria-pressed="${favs.includes(t.id)}">${favs.includes(t.id)?'★':'☆'}</button></div>`).join('');
    const em=m.querySelector('#pickbaseempty');em.hidden=rows.length>0;
    em.textContent=tab==='recent'?'Aún no hay recientes: las bases que uses aparecerán aquí.':tab==='fav'?'Sin favoritas todavía: toca la ☆ de una base para guardarla.':'Ninguna base con ese nombre.';
  };
  paint();paintTabs();
  m.querySelector('#pickbaseq').oninput=paint;
  const finish=async(full,mode,confirmModal)=>{
    await onLoad(full,mode);
    pushBaseRecent(full.id);
    confirmModal?.remove();m.remove();
    toast(mode==='append'?`«${tplTitle(full)}» añadida debajo`:`«${tplTitle(full)}» cargada`);
    route();
  };
  m.addEventListener('click',async e=>{
    const tb=e.target.closest('[data-btab]');
    if(tb){tab=tb.dataset.btab;paintTabs();paint();return;}
    const fv=e.target.closest('[data-pickfav]');
    if(fv){toggleBaseFav(fv.dataset.pickfav);paint();return;}
    const pick=e.target.closest('[data-pickbase]');
    if(!pick||busy)return;
    busy=true;err.textContent='';pick.disabled=true;
    try{
      const full=await ok(sb.from('session_templates')
        .select('*,template_exercises(*,exercises(name,category))').eq('id',pick.dataset.pickbase).single());
      if(!sortedTplEx(full).length){
        err.textContent=`«${tplTitle(full)}» no tiene ejercicios todavía. Añádele ejercicios en Bases → Sesiones o elige otra base.`;
        busy=false;pick.disabled=false;return;
      }
      if(!currentCount){await finish(full,'replace',null);return;}
      const cm=modal(`<h3>Este día ya tiene ${currentCount} ejercicio${currentCount===1?'':'s'}</h3>
       <p class="muted">¿Qué hago con «${esc(tplTitle(full))}» (${sortedTplEx(full).length} ejercicios)?</p>
       <div class="loadbaseacts">
        <button type="button" data-loadmode="replace">Sustituir el día</button>
        <p class="muted">Quita los ejercicios actuales y deja el título, el tipo y los ejercicios de la base.</p>
        <button type="button" class="ghost" data-loadmode="append">Añadir debajo</button>
        <p class="muted">Conserva el título y el tipo del día y añade los ejercicios de la base al final.</p>
        <button type="button" class="ghost" data-loadcancel>Cancelar</button>
       </div><p class="err" id="loadbasee" role="alert"></p>`);
      cm.addEventListener('click',async ev=>{
        if(ev.target.closest('[data-loadcancel]')){cm.remove();busy=false;pick.disabled=false;return;}
        const mb=ev.target.closest('[data-loadmode]');if(!mb||mb.disabled)return;
        cm.querySelectorAll('button').forEach(b=>b.disabled=true);
        try{await finish(full,mb.dataset.loadmode,cm);}
        catch(er){console.error(er);cm.querySelectorAll('button').forEach(b=>b.disabled=false);
          cm.querySelector('#loadbasee').textContent='No se ha podido cargar la base. No se ha cambiado nada más; inténtalo de nuevo.';}
      });
    }catch(er){console.error(er);busy=false;pick.disabled=false;
      err.textContent='No se ha podido cargar esa base. Inténtalo de nuevo.';}
  });
  return m;
}
async function loadBaseIntoWeekDay(state,t,d,full,mode,lib){
  const cfg=baseCfgOf(full),exs=sortedTplEx(full);
  if(mode==='replace'){
    for(const x of [...d.exercises])await deleteWeekTemplateExercise(state,t,d,x);
    await updateWeekTemplateDay(state,t,d,{title:tplTitle(full),
      session_type:cfg?'circuit':'gym',circuit_kind:cfg?cfg.kind:null,
      circuit_rounds:cfg?cfg.rounds:null,circuit_round_rest:cfg?cfg.roundRest:null});
  }else if(!d.title){
    await updateWeekTemplateDay(state,t,d,{title:tplTitle(full)});
  }
  for(const x of exs)await addWeekTemplateExercise(state,t,d,{...x},lib);
}
async function loadBaseIntoClientDay(d,full,mode){
  const cfg=baseCfgOf(full),exs=sortedTplEx(full);
  let offset=0;
  if(mode==='replace'){
    await ok(sb.from('workout_exercises').delete().eq('workout_day_id',d.id));
    await ok(sb.from('workout_days').update({title:withCfg(tplTitle(full),cfg)}).eq('id',d.id));
  }else{
    offset=Math.max(0,...(d.workout_exercises||[]).map(y=>y.exercise_order||0));
  }
  const rows=exs.map((x,i)=>{const s=weekExSnapshot(x);
    return {workout_day_id:d.id,exercise_id:s.exercise_id,exercise_order:offset+i+1,sets:s.sets,
      reps_min:s.reps_min,reps_max:s.reps_max,rir_min:s.rir_min,rir_max:s.rir_max,
      trainer_notes:s.trainer_notes,track_mode:s.track_mode,duration_target:s.duration_target,
      variant:s.variant,target_weight:s.target_weight};});
  if(rows.length)await ok(sb.from('workout_exercises').insert(rows));
}
async function useBaseModal(t){
  let cl=[];try{const [allClients,org]=await Promise.all([ok(sb.from('profiles').select('id,nombre,apellidos').eq('trainer_id',me.id).order('nombre')),loadClientOrg()]);cl=orgSortClients(orgActiveClients(allClients,org),org)}catch(e){console.error(e)}
  if(!cl.length){toast('Aún no tienes clientes activos para usar esta base.');return}
  const todayName=DAY_NAMES[(new Date(today()+'T12:00:00').getDay()+6)%7];
  const m=modal(`<form id="usebasef"><h3>Usar en un cliente</h3><p class="muted">«${esc(tplTitle(t))}» se copiará como día en la semana que elijas. La base no se toca.</p>
   <label class="flab">Cliente<select name="cid" required>${cl.map(c=>`<option value="${c.id}">${esc(displayName(c))}</option>`).join('')}</select></label>
   <label class="flab">Semana (lunes)<input name="start" type="date" required value="${monday(today())}"></label>
   <label class="flab">Día<select name="day">${DAY_NAMES.map(d=>`<option ${d===todayName?'selected':''}>${d}</option>`).join('')}</select></label>
   <button>Crear día con esta base</button><p class="err" id="usebasee"></p></form>`);
  m.querySelector('#usebasef').onsubmit=async ev=>{ev.preventDefault();const f=new FormData(ev.target),cid=f.get('cid'),start=monday(f.get('start')),day=f.get('day');
    try{
      const ws=await ok(sb.from('workout_weeks').select('id,week_number,week_start').eq('client_id',cid));
      let wk=ws.find(w=>String(w.week_start).slice(0,10)===start);
      if(!wk)wk=await ok(sb.from('workout_weeks').insert({client_id:cid,week_number:Math.max(0,...ws.map(w=>w.week_number||0))+1,week_start:start}).select().single());
      const days=await ok(sb.from('workout_days').select('id,day_name,title').eq('week_id',wk.id));
      const dup=days.find(d=>d.day_name===day);
      if(dup&&!confirm(`Esa semana ya tiene un día el ${day} («${cleanTitle(dup)}»). ¿Añadir otro día el ${day} con esta base?`)){unlockForm(ev.target);return}
      await ok(sb.rpc('add_day_from_template',{p_week:wk.id,p_template:t.id,p_day_name:day}));
      pushBaseRecent(t.id);m.remove();toast(`Día creado el ${day}`);location.hash='#/w/'+wk.id;
    }catch(er){console.error(er);unlockForm(ev.target);m.querySelector('#usebasee').textContent='No se ha podido crear el día. Revisa la semana del cliente e inténtalo de nuevo.'}};
}
async function duplicateBase(t){
  const full=await ok(sb.from('session_templates').select('*,template_exercises(*)').eq('id',t.id).single());
  const cfg=tplCfg(full);let created=null,lastErr=null;
  for(const suffix of [' copia',' copia 2',' copia 3',' copia 4',' copia 5']){
    try{created=await ok(sb.from('session_templates').insert({trainer_id:me.id,name:withCfg(tplTitle(full)+suffix,cfg)}).select().single());break}
    catch(e){lastErr=e}
  }
  if(!created)throw lastErr||new Error('dup');
  const rows=(full.template_exercises||[]).slice().sort((a,b)=>a.exercise_order-b.exercise_order).map(x=>{
    const r={template_id:created.id,exercise_id:x.exercise_id,exercise_order:x.exercise_order,sets:x.sets,reps_min:x.reps_min,reps_max:x.reps_max,rir_min:x.rir_min,rir_max:x.rir_max,track_mode:x.track_mode,duration_target:x.duration_target,variant:x.variant,trainer_notes:x.trainer_notes};
    if(x.target_weight!==undefined)r.target_weight=x.target_weight;
    if(x.rest_seconds!==undefined)r.rest_seconds=x.rest_seconds;
    return r});
  try{if(rows.length)await ok(sb.from('template_exercises').insert(rows))}
  catch(e){try{await ok(sb.from('session_templates').delete().eq('id',created.id))}catch(er){}throw e}
  pushBaseRecent(created.id);
  return created;
}
const materialLabel=e=>materialOf(e)[0]||(/^(flexiones|plancha|lumbares|soldaditos|escalador|zancada con salto|plancha lateral.*|plancha tocando hombro|puente de gluteo|elevacion de isquios|gato-camello)$/.test(normTxt(e?.name||''))?'Sin material':'Sin especificar');
const exSnapshot=x=>({exercise_id:x.exercise_id,exercise_order:x.exercise_order,sets:x.sets,reps_min:x.reps_min,reps_max:x.reps_max,rir_min:x.rir_min,rir_max:x.rir_max,trainer_notes:x.trainer_notes,track_mode:x.track_mode,duration_target:x.duration_target,variant:x.variant,target_weight:x.target_weight??null});
const patternFromDays=days=>({v:1,savedAt:new Date().toISOString(),days:days.map(d=>({day_name:d.day_name,title:d.title,exercises:(d.workout_exercises||[]).map(exSnapshot)}))});
async function applyPatternToWeek(weekId,existingDays,pattern){
  let madeDays=0,madeEx=0;const have=new Set((existingDays||[]).map(d=>d.day_name));
  let order=Math.max(0,...(existingDays||[]).map(d=>d.day_order||0));
  for(const pd of pattern.days){ if(have.has(pd.day_name))continue;
    const nd=await ok(sb.from('workout_days').insert({week_id:weekId,day_name:pd.day_name,title:pd.title,day_order:++order}).select().single());
    madeDays++;
    if(pd.exercises?.length){await ok(sb.from('workout_exercises').insert(pd.exercises.map((x,i)=>({...x,workout_day_id:nd.id,exercise_order:i+1}))));madeEx+=pd.exercises.length;}
  }
  return {madeDays,madeEx};
}
/* ---------- v116 · BASES DE SEMANA ----------
   Semana completa reutilizable (lunes-domingo) con snapshot de días y
   ejercicios. Con la migración v116 vive en Supabase (week_templates,
   week_template_days, week_template_exercises + RPC atómica). Sin SQL
   funciona solo en este móvil con aviso y se sube sola al activar el
   servidor; aplicar a un cliente nunca pisa una semana con días. */
/* v116-weekbase-helpers-start */
const weekTplCleanName=(raw,templates=[],exceptId=null)=>{
  const name=String(raw||'').trim().replace(/\s+/g,' ');
  if(!name)throw new Error('Escribe un nombre para la base de semana.');
  if(name.length>80)throw new Error('El nombre es demasiado largo (máximo 80).');
  if((templates||[]).some(t=>String(t.id)!==String(exceptId)&&normTxt(t.name)===normTxt(name)))
    throw new Error('Ya tienes una base de semana con ese nombre.');
  return name;
};
const weekExSnapshot=x=>{
  let notes=String(x?.trainer_notes||'').replace(/\s*\[\[VM-REPLY\|.*$/,'').trim();
  const load=x?.target_weight??null, rest=x?.rest_seconds??null;
  if(load!=null&&+load>0&&!/\[\[VM-LOAD:/.test(notes))notes=(notes+` [[VM-LOAD:${+load}]]`).trim();
  if(rest!=null&&!/\[\[VM-REST:/.test(notes))notes=(notes+` [[VM-REST:${Math.min(600,Math.max(0,+rest||0))}]]`).trim();
  return {exercise_id:x.exercise_id,exercise_order:x.exercise_order||1,sets:x.sets||3,
    reps_min:x.reps_min??1,reps_max:x.reps_max??1,rir_min:x.rir_min??0,rir_max:x.rir_max??0,
    trainer_notes:notes||null,track_mode:x.track_mode||'reps',duration_target:x.duration_target??null,
    variant:x.variant??null,target_weight:load,rest_seconds:rest,_name:x.exercises?.name||x._name||''};
};
const weekTplNormalizeDays=days=>DAY_NAMES.map((dayName,i)=>{
  const src=(days||[]).filter(d=>d.day_name===dayName)
    .sort((a,b)=>(a.day_order||0)-(b.day_order||0));
  const first=src[0]||{};
  const cfg=first.session_type==='circuit'
    ?{type:'circuit',kind:first.circuit_kind==='movilidad'?'movilidad':'hiit',
      rounds:Math.min(12,Math.max(1,+first.circuit_rounds||1)),
      roundRest:Math.min(600,Math.max(0,+first.circuit_round_rest||0))}
    :dayCfg(first);
  const exercises=src.flatMap(d=>[...(d.week_template_exercises||d.workout_exercises||d.exercises||[])]
    .sort((a,b)=>(a.exercise_order||0)-(b.exercise_order||0)))
    .map((x,j)=>({...weekExSnapshot(x),id:x.id||null,exercise_order:j+1,
      exercises:x.exercises||(x._name?{name:x._name,category:x._category||''}:undefined)}));
  return {id:first.id||null,day_name:dayName,day_order:i+1,
    title:cleanTitle(first)||'',session_type:cfg?'circuit':'gym',
    circuit_kind:cfg?cfg.kind:null,circuit_rounds:cfg?cfg.rounds:null,
    circuit_round_rest:cfg?cfg.roundRest:null,exercises};
});
const weekTplNormalize=t=>({id:t.id,name:cleanTitle(t)||t.name||'Base de semana',
  trainer_id:t.trainer_id||null,days:weekTplNormalizeDays(t.week_template_days||t.days||[])});
const weekTplStats=t=>{
  const days=weekTplNormalizeDays(t?.days||t?.week_template_days||[]);
  const training=days.filter(d=>d.title||d.exercises.length);
  return {training:training.length,rest:7-training.length,
    exercises:days.reduce((n,d)=>n+d.exercises.length,0)};
};
const weekTplSnapshotFromDays=days=>weekTplNormalizeDays(days);
const weekTplApplyPlan=(weeks,start)=>{
  const wk=(weeks||[]).find(w=>String(w.week_start||'').slice(0,10)===start);
  if(!wk)return {kind:'create',week:null};
  const days=wk.workout_days||[];
  return days.length?{kind:'clash',week:wk,days}:{kind:'reuse-empty',week:wk,days};
};
/* v116-weekbase-helpers-end */
const weekTplLocalKey=()=>'vm_week_templates_'+(me?.id||'anon');
const readWeekTplLocal=()=>{
  try{const s=JSON.parse(localStorage.getItem(weekTplLocalKey())||'{}');
    return {templates:Array.isArray(s.templates)?s.templates.map(weekTplNormalize):[],pendingSync:!!s.pendingSync};}
  catch(e){return {templates:[],pendingSync:false}};
};
const writeWeekTplLocal=(templates,pendingSync=true)=>{
  try{localStorage.setItem(weekTplLocalKey(),JSON.stringify({templates:templates.map(weekTplNormalize),pendingSync}));}
  catch(e){console.error(e);toast('No se ha podido guardar la base de semana en este móvil.');}
};
const weekTplLocalId=()=>'local-week-'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const weekTplDayRow=(templateId,d)=>({week_template_id:templateId,day_name:d.day_name,day_order:d.day_order,
  title:d.title||'',session_type:d.session_type||'gym',circuit_kind:d.circuit_kind||null,
  circuit_rounds:d.circuit_rounds||null,circuit_round_rest:d.circuit_round_rest??null});
const weekTplExRow=(dayId,x,i)=>{const s=weekExSnapshot(x);
  return {week_template_day_id:dayId,exercise_id:s.exercise_id,exercise_order:i+1,sets:s.sets,
    reps_min:s.reps_min,reps_max:s.reps_max,rir_min:s.rir_min,rir_max:s.rir_max,
    trainer_notes:s.trainer_notes,track_mode:s.track_mode,duration_target:s.duration_target,
    variant:s.variant,target_weight:s.target_weight,rest_seconds:s.rest_seconds};};
async function insertWeekTemplateServer(name,days){
  const t=await ok(sb.from('week_templates').insert({trainer_id:me.id,name}).select().single());
  try{
    const madeDays=await ok(sb.from('week_template_days')
      .insert(weekTplNormalizeDays(days).map(d=>weekTplDayRow(t.id,d))).select());
    const byName=Object.fromEntries((madeDays||[]).map(d=>[d.day_name,d]));
    const rows=[];
    weekTplNormalizeDays(days).forEach(d=>{
      const made=byName[d.day_name];if(!made)return;
      d.exercises.forEach((x,i)=>rows.push(weekTplExRow(made.id,x,i)));
    });
    if(rows.length)await ok(sb.from('week_template_exercises').insert(rows));
    return t;
  }catch(e){
    try{await ok(sb.from('week_templates').delete().eq('id',t.id));}catch(er){}
    throw e;
  }
}
async function loadWeekTemplates(){
  const local=readWeekTplLocal();
  let rows;
  try{
    rows=await ok(sb.from('week_templates')
      .select('*,week_template_days(*,week_template_exercises(*,exercises(name,category)))')
      .eq('trainer_id',me.id).order('name'));
  }catch(e){
    return {server:false,templates:local.templates,pendingSync:local.pendingSync};
  }
  let templates=(rows||[]).map(weekTplNormalize);
  if(local.pendingSync&&local.templates.length){
    try{
      for(const lt of local.templates){
        let name=lt.name;
        if(templates.some(t=>normTxt(t.name)===normTxt(name)))name=(name+' · este móvil').slice(0,80);
        if(templates.some(t=>normTxt(t.name)===normTxt(name)))continue;
        await insertWeekTemplateServer(name,lt.days);
      }
      try{localStorage.removeItem(weekTplLocalKey());}catch(e){}
      rows=await ok(sb.from('week_templates')
        .select('*,week_template_days(*,week_template_exercises(*,exercises(name,category)))')
        .eq('trainer_id',me.id).order('name'));
      templates=(rows||[]).map(weekTplNormalize);
      return {server:true,templates,migrated:true};
    }catch(e){
      console.error(e);
      return {server:false,templates:local.templates,pendingSync:true,migrationError:true};
    }
  }
  return {server:true,templates};
}
async function createWeekTemplate(state,rawName,days){
  const name=weekTplCleanName(rawName,state.templates);
  const normDays=weekTplNormalizeDays(days||[]);
  if(state.server){
    const t=await insertWeekTemplateServer(name,normDays);
    const fresh=await loadWeekTemplates();
    return fresh.templates.find(x=>String(x.id)===String(t.id))||weekTplNormalize({id:t.id,name,days:normDays});
  }
  const t=weekTplNormalize({id:weekTplLocalId(),name,days:normDays});
  state.templates=[...state.templates,t].sort((a,b)=>a.name.localeCompare(b.name,'es'));
  writeWeekTplLocal(state.templates,true);
  return t;
}
async function duplicateWeekTemplate(state,t){
  let lastErr=null;
  for(const suffix of [' copia',' copia 2',' copia 3',' copia 4',' copia 5']){
    try{return await createWeekTemplate(state,(t.name+suffix).slice(0,80),t.days);}
    catch(e){lastErr=e;if(!/Ya tienes una base de semana/.test(e.message||''))throw e;}
  }
  throw lastErr||new Error('No se ha podido duplicar la base de semana.');
}
async function renameWeekTemplate(state,t,rawName){
  const name=weekTplCleanName(rawName,state.templates,t.id);
  if(state.server)await ok(sb.from('week_templates').update({name,updated_at:new Date().toISOString()})
    .eq('id',t.id).eq('trainer_id',me.id));
  else{const local=readWeekTplLocal();const f=local.templates.find(x=>String(x.id)===String(t.id));
    if(f)f.name=name;writeWeekTplLocal(local.templates,true);}
  t.name=name;state.templates.sort((a,b)=>a.name.localeCompare(b.name,'es'));
  return t;
}
async function deleteWeekTemplate(state,t){
  if(state.server)await ok(sb.from('week_templates').delete().eq('id',t.id).eq('trainer_id',me.id));
  else writeWeekTplLocal(readWeekTplLocal().templates.filter(x=>String(x.id)!==String(t.id)),true);
  state.templates=state.templates.filter(x=>String(x.id)!==String(t.id));
}
const persistWeekTplLocalFromState=state=>{if(!state.server)writeWeekTplLocal(state.templates,true);};
async function updateWeekTemplateDay(state,t,day,patch){
  Object.assign(day,patch);
  if(state.server){
    await ok(sb.from('week_template_days').update({
      title:day.title||'',session_type:day.session_type||'gym',
      circuit_kind:day.circuit_kind||null,circuit_rounds:day.circuit_rounds||null,
      circuit_round_rest:day.circuit_round_rest??null})
      .eq('id',day.id));
    await ok(sb.from('week_templates').update({updated_at:new Date().toISOString()}).eq('id',t.id));
  }else persistWeekTplLocalFromState(state);
}
async function addWeekTemplateExercise(state,t,day,row,lib){
  const ex=(lib||[]).find(e=>String(e.id)===String(row.exercise_id));
  const snap={...weekExSnapshot({...row,_name:ex?.name||''}),
    exercises:ex?{name:ex.name,category:ex.category||''}:undefined,
    exercise_order:day.exercises.length+1};
  if(state.server){
    const made=await ok(sb.from('week_template_exercises')
      .insert(weekTplExRow(day.id,snap,day.exercises.length)).select().single());
    snap.id=made.id;
  }else snap.id=weekTplLocalId();
  day.exercises.push(snap);
  if(!day.title)day.title='Entreno';
  persistWeekTplLocalFromState(state);
  return snap;
}
async function updateWeekTemplateExercise(state,t,day,x,row,lib){
  const ex=(lib||[]).find(e=>String(e.id)===String(row.exercise_id));
  const snap={...weekExSnapshot({...row,_name:ex?.name||x.exercises?.name||x._name||''}),
    id:x.id,exercise_order:x.exercise_order,
    exercises:ex?{name:ex.name,category:ex.category||''}:x.exercises};
  if(state.server){
    const r=weekTplExRow(day.id,snap,(x.exercise_order||1)-1);delete r.week_template_day_id;
    await ok(sb.from('week_template_exercises').update(r).eq('id',x.id));
  }
  Object.assign(x,snap);persistWeekTplLocalFromState(state);
  return x;
}
async function deleteWeekTemplateExercise(state,t,day,x){
  if(state.server)await ok(sb.from('week_template_exercises').delete().eq('id',x.id));
  day.exercises=day.exercises.filter(y=>String(y.id)!==String(x.id));
  day.exercises.forEach((y,i)=>y.exercise_order=i+1);
  if(state.server)await Promise.all(day.exercises.map((y,i)=>
    ok(sb.from('week_template_exercises').update({exercise_order:i+1}).eq('id',y.id))));
  persistWeekTplLocalFromState(state);
}
async function moveWeekTemplateExercise(state,t,day,x,delta){
  const list=day.exercises.slice(),i=list.findIndex(y=>String(y.id)===String(x.id)),j=i+delta;
  if(i<0||j<0||j>=list.length)return false;
  [list[i],list[j]]=[list[j],list[i]];
  list.forEach((y,k)=>y.exercise_order=k+1);day.exercises=list;
  if(state.server)await Promise.all(list.map((y,k)=>
    ok(sb.from('week_template_exercises').update({exercise_order:k+1}).eq('id',y.id))));
  persistWeekTplLocalFromState(state);
  return true;
}
async function applyWeekTemplateDirect(state,t,cid,start){
  const weeks=await ok(sb.from('workout_weeks')
    .select('id,week_number,week_start,workout_days(id,day_name,title,day_order)')
    .eq('client_id',cid));
  const plan=weekTplApplyPlan(weeks,start);
  if(plan.kind==='clash')throw new Error('Esa semana ya tiene días programados. Elige otro lunes para no pisarla.');
  let wk=plan.week,createdWeek=false;const madeDayIds=[];
  try{
    if(!wk){
      wk=await ok(sb.from('workout_weeks').insert({
        client_id:cid,week_number:Math.max(0,...weeks.map(w=>w.week_number||0))+1,week_start:start})
        .select().single());
      createdWeek=true;
    }
    for(const d of weekTplNormalizeDays(t.days)){
      if(!d.title&&!d.exercises.length)continue;
      const cfg=d.session_type==='circuit'
        ?{type:'circuit',kind:d.circuit_kind||'hiit',rounds:d.circuit_rounds||1,roundRest:d.circuit_round_rest??60}:null;
      const nd=await ok(sb.from('workout_days').insert({
        week_id:wk.id,day_name:d.day_name,title:withCfg(d.title||'Entreno',cfg),day_order:d.day_order})
        .select().single());
      madeDayIds.push(nd.id);
      if(d.exercises.length){
        const rows=d.exercises.map((x,i)=>{const s=weekExSnapshot(x);
          return {workout_day_id:nd.id,exercise_id:s.exercise_id,exercise_order:i+1,sets:s.sets,
            reps_min:s.reps_min,reps_max:s.reps_max,rir_min:s.rir_min,rir_max:s.rir_max,
            trainer_notes:s.trainer_notes,track_mode:s.track_mode,duration_target:s.duration_target,
            variant:s.variant};});
        await ok(sb.from('workout_exercises').insert(rows));
      }
    }
    return wk.id;
  }catch(e){
    try{
      if(createdWeek&&wk?.id)await ok(sb.from('workout_weeks').delete().eq('id',wk.id));
      else for(const did of madeDayIds)await ok(sb.from('workout_days').delete().eq('id',did));
    }catch(er){}
    throw e;
  }
}
async function applyWeekTemplate(state,t,cid,start){
  if(state.server){
    const r=await sb.rpc('apply_week_template',{p_template:t.id,p_client:cid,p_week_start:start});
    if(r.error)throw r.error;
    return r.data;
  }
  return applyWeekTemplateDirect(state,t,cid,start);
}
function weekTemplateNameModal({title,initial='',submit='Guardar',onSave}){
  const m=modal(`<form id="weekbasef"><h3>${esc(title)}</h3>
   <label class="flab">Nombre<input name="name" required maxlength="80" value="${esc(initial)}" placeholder="Ej. Rocío · Semana 1"></label>
   <p class="muted">La base guarda una copia: cambiarla después no toca semanas ya asignadas, y cambiar una semana de un cliente no cambia la base.</p>
   <button>${esc(submit)}</button><p class="err" id="weekbasee" role="alert"></p></form>`);
  m.querySelector('#weekbasef').onsubmit=async ev=>{
    ev.preventDefault();
    try{await onSave(new FormData(ev.target).get('name'));m.remove();}
    catch(e){console.error(e);unlockForm(ev.target);
      m.querySelector('#weekbasee').textContent=e.message||'No se ha podido guardar la base de semana.';}
  };
  return m;
}
async function useWeekTemplateModal(state,t){
  let cl=[];
  try{
    const [allClients,org]=await Promise.all([
      ok(sb.from('profiles').select('id,nombre,apellidos').eq('trainer_id',me.id).order('nombre')),
      loadClientOrg()]);
    cl=orgSortClients(orgActiveClients(allClients,org),org);
  }catch(e){console.error(e);}
  if(!cl.length){toast('Aún no tienes clientes activos para usar esta base de semana.');return;}
  const stats=weekTplStats(t);
  const m=modal(`<form id="useweekf"><h3>Usar semana en un cliente</h3>
   <p class="muted">«${esc(t.name)}» creará la semana completa (${stats.training} entrenos y ${stats.rest} descansos). La base no se toca y no se pisa una semana que ya tenga días.</p>
   ${state.server?'':'<p class="orgnote">Esta base está guardada solo en este móvil hasta activar la actualización del servidor. La semana que crees para el cliente sí quedará programada.</p>'}
   <label class="flab">Cliente<select name="cid" required>${cl.map(c=>`<option value="${c.id}">${esc(displayName(c))}</option>`).join('')}</select></label>
   <label class="flab">Semana (lunes)<input name="start" type="date" required value="${monday(today())}"></label>
   <button>Crear semana completa</button><p class="err" id="useweeke" role="alert"></p></form>`);
  m.querySelector('#useweekf').onsubmit=async ev=>{
    ev.preventDefault();const f=new FormData(ev.target),cid=f.get('cid'),start=monday(f.get('start'));
    try{
      const weeks=await ok(sb.from('workout_weeks')
        .select('id,week_number,week_start,workout_days(id,day_name,title,day_order)')
        .eq('client_id',cid));
      const plan=weekTplApplyPlan(weeks,start);
      if(plan.kind==='clash'){
        unlockForm(ev.target);
        m.querySelector('#useweeke').textContent='Esa semana ya tiene días programados. Elige otro lunes para no pisarla.';
        return;
      }
      const weekId=await applyWeekTemplate(state,t,cid,start);
      m.remove();toast('Semana completa creada');location.hash='#/w/'+weekId;
    }catch(e){
      console.error(e);unlockForm(ev.target);
      m.querySelector('#useweeke').textContent=/ya tiene|ya existe|ocupad/i.test(e.message||'')
        ?'Esa semana ya tiene días programados. Elige otro lunes para no pisarla.'
        :'No se ha podido crear la semana. Revisa el cliente y la fecha.';
    }
  };
}
async function saveClientWeekAsTemplate(days,defaultName){
  const state=await loadWeekTemplates();
  weekTemplateNameModal({title:'Guardar como base de semana',initial:defaultName,submit:'Guardar base de semana',
    onSave:async raw=>{
      const t=await createWeekTemplate(state,raw,weekTplSnapshotFromDays(days));
      toast('Base de semana guardada');location.hash='#/weekbase/'+t.id;
    }});
}

/* Añadir varios compartido (semana y base): recientes/favoritos + filtro
   músculo/material. onInsert(ids,dose) hace el insert de cada contexto. */
function manyModal(lib,existingIds,contextLabel,onInsert){
  const dose=v102Ls('vm_manydose',{sets:3,r1:8,r2:12,i1:1,i2:2});
  const muscles=[...new Set(lib.map(e=>e.muscle_group).filter(Boolean))].sort();
  const mats=[...new Set(lib.map(materialLabel))].sort();
  const m=modal(`<form id="manyf"><h3>Añadir varios ejercicios</h3><p class="muted">${esc(contextLabel)}. Marca todos los que quieras y se añaden de una vez.</p>
   <input id="manyq" type="search" placeholder="Buscar ejercicio o músculo">
   <div class="manyfilters"><select id="manymg" aria-label="Filtrar por músculo"><option value="">Músculo: todos</option>${muscles.map(x=>`<option>${esc(x)}</option>`).join('')}</select>
   <select id="manymat" aria-label="Filtrar por material"><option value="">Material: todo</option>${mats.map(x=>`<option>${esc(x)}</option>`).join('')}</select></div>
   <div class="manytabs" role="group" aria-label="Lista de ejercicios"><button type="button" data-mtab="all" class="on">Todos</button><button type="button" data-mtab="recent">Recientes</button><button type="button" data-mtab="fav">★ Favoritos</button></div>
   <div class="g"><label class="flab">Series<input name="sets" type="number" min="1" max="12" value="${dose.sets}"></label><label class="flab">Reps desde<input name="r1" type="number" min="1" max="100" value="${dose.r1}"></label><label class="flab">Reps hasta<input name="r2" type="number" min="1" max="100" value="${dose.r2}"></label><label class="flab">RIR desde<input name="i1" type="number" min="0" max="10" value="${dose.i1}"></label><label class="flab">RIR hasta<input name="i2" type="number" min="0" max="10" value="${dose.i2}"></label></div>
   <div id="manylist" class="manylist"></div><p class="muted" id="manyempty" hidden></p><button>Añadir marcados</button></form>`);
  enhanceRangeInputs(m);
  let tab='all';const checked=new Set();
  const paintTabs=()=>m.querySelectorAll('[data-mtab]').forEach(b=>{b.style.setProperty('color',b.dataset.mtab===tab?'#fff':'var(--d)','important');});
  const list=m.querySelector('#manylist');
  const paint=()=>{const q=normTxt(m.querySelector('#manyq').value),mg=m.querySelector('#manymg').value,mat=m.querySelector('#manymat').value;
    let rows=lib.filter(e=>(!q||normTxt(e.name+' '+(e.muscle_group||'')).includes(q))&&(!mg||e.muscle_group===mg)&&(!mat||materialLabel(e)===mat));
    if(tab==='recent'){const r=recentIds();rows=rows.filter(e=>r.includes(e.id)).sort((a,b)=>r.indexOf(a.id)-r.indexOf(b.id));}
    if(tab==='fav'){const f=favIds();rows=rows.filter(e=>f.includes(e.id));}
    const favs=favIds();
    list.innerHTML=rows.map(e=>{const dup=existingIds.includes(e.id);return `<div class="manyrow"><label class="manypick"><input type="checkbox" name="ex" value="${e.id}" ${checked.has(e.id)?'checked':''} ${dup?'data-dup="1"':''}><span><b>${esc(e.name)}</b><small>${esc(e.muscle_group||'')} · ${esc(materialLabel(e))}${dup?' · Ya está aquí':''}</small></span></label><button type="button" class="favbtn ${favs.includes(e.id)?'on':''}" style="color:${favs.includes(e.id)?'#f59e0b':'var(--m)'}!important" data-fav="${e.id}" aria-label="${favs.includes(e.id)?'Quitar de favoritos':'Marcar favorito'}: ${esc(e.name)}" aria-pressed="${favs.includes(e.id)}">${favs.includes(e.id)?'★':'☆'}</button></div>`}).join('');
    const em=m.querySelector('#manyempty');em.hidden=rows.length>0;
    em.textContent=tab==='recent'?'Aún no hay recientes: los ejercicios que añadas aparecerán aquí.':tab==='fav'?'Sin favoritos todavía: toca la ☆ de un ejercicio para guardarlo.':'Ningún ejercicio con ese filtro.';};
  paint();paintTabs();
  m.querySelector('#manyq').oninput=paint;m.querySelector('#manymg').onchange=paint;m.querySelector('#manymat').onchange=paint;
  m.addEventListener('click',e=>{const t=e.target.closest('[data-mtab]');if(t){tab=t.dataset.mtab;m.querySelectorAll('[data-mtab]').forEach(b=>b.classList.toggle('on',b===t));paintTabs();paint();return;}
    const f=e.target.closest('[data-fav]');if(f){toggleFav(f.dataset.fav);paint();}});
  list.addEventListener('change',e=>{const c=e.target.closest('input[name=ex]');if(c)c.checked?checked.add(c.value):checked.delete(c.value);});
  m.querySelector('#manyf').onsubmit=async ev=>{ev.preventDefault();const f=new FormData(ev.target),ids=[...checked];
    if(!ids.length){unlockForm(ev.target);return toast('Marca al menos un ejercicio')}
    const dups=ids.filter(id=>existingIds.includes(id)).length;
    if(dups&&!confirm(dups===1?'Uno de los marcados ya está aquí. ¿Añadirlo otra vez?':dups+' de los marcados ya están aquí. ¿Añadirlos otra vez?')){unlockForm(ev.target);return}
    const d={sets:+f.get('sets')||3,r1:+f.get('r1')||8,r2:+f.get('r2')||12,i1:+f.get('i1')||0,i2:+f.get('i2')||0};
    v102LsSet('vm_manydose',d);
    try{await onInsert(ids,d);pushRecent(ids);m.remove();toast(`Añadidos ${ids.length} ejercicios`);route();}
    catch(er){console.error(er);unlockForm(ev.target);toast('No se han podido añadir.')}};
  return m;
}

// ---------- ENTRENADOR ----------
const T = {
  async home() {
    const [cl, ws, ses, org] = await Promise.all([
      ok(sb.from('profiles').select('id,nombre,apellidos,email,client_color,client_emoji').eq('trainer_id', me.id).order('nombre')),
      ok(sb.from('workout_weeks').select('id,client_id,week_number,week_start,workout_days(id,day_name,title,day_order)')),
      allRows(() => sb.from('workout_sessions').select('client_id,workout_day_id,completed_at,rpe,workout_days(day_name,title)').eq('completed', true).order('completed_at', { ascending: false })),
      loadClientOrg()]);
    chronoWeeks(ws);
    const nextMon = dAdd(monday(today()), 7);
    const active = orgActiveClients(cl, org), archived = cl.filter(c => orgIsArchived(org, c.id));
    const { fee, payRows } = await loadFeeState(cl, org);
    /* v102: Pendiente hoy agrupado por cliente; v116: archivados fuera */
    const alertGroups = active.map(c => { const cws = ws.filter(w => w.client_id === c.id), my = ses.filter(x => x.client_id === c.id), out=[];
      const wk = cws.find(w => String(w.week_start).slice(0, 10) <= today() && today() <= dAdd(String(w.week_start).slice(0, 10), 6));
      const cp = v74Compliance(wk, my, today());
      if (!wk) out.push({t:'Sin semana programada',act:'Programar',href:'#/c/'+c.id+'/prog'});
      else if (cp.missed) out.push({t:`${cp.missed} sesión(es) perdida(s) esta semana`,act:'Ver semana',href:'#/w/'+wk.id});
      if (wk && !cws.some(w=>String(w.week_start).slice(0,10)===nextMon)) out.push({t:'Sin semana para el lunes que viene',act:'Copiar al lunes',copy:wk.id});
      const feeSum = feePendingSummary(feeConfigOf(fee, c.id), payRows.filter(r=>r.client_id===c.id), today(), false);
      if (feeSum?.reported) out.push({t:'Dice que ha pagado · pendiente de confirmar',act:'Confirmar',href:'#/pagos/'+feeMonthFirst(feeSum.oldest.month).slice(0,7)});
      else if (feeSum && feeSum.oldest.due_date < today()) out.push({t:'Pago vencido'+(feeSum.count>1?` (${feeSum.count} cuotas)`:'') ,act:'Ver pago',href:'#/pagos/'+feeMonthFirst(feeSum.oldest.month).slice(0,7)});
      else if (feeSum) out.push({t:'Cuota vence hoy',act:'Ver pago',href:'#/pagos/'+feeMonthFirst(feeSum.oldest.month).slice(0,7)});
      return {c,out}; }).filter(g=>g.out.length);
    const alertsTotal = alertGroups.reduce((n,g)=>n+g.out.length,0);
    const filterKey = 'vm_client_filter_' + me.id;
    let filter = 'all';
    try { filter = localStorage.getItem(filterKey) || 'all'; } catch (e) {}
    const validFilters = new Set(['all','priority','none','archived',...org.folders.map(f=>'folder:'+f.id)]);
    if (!validFilters.has(filter)) filter = 'all';
    const inFilter = c => {
      const o = orgOf(org, c.id);
      if (filter === 'archived') return !!o.archived_at;
      if (o.archived_at) return false;
      if (filter === 'priority') return o.priority === 'alta';
      if (filter === 'none') return !o.folder_id;
      if (filter.startsWith('folder:')) return o.folder_id === filter.slice(7);
      return true;
    };
    const visible = orgSortClients(cl.filter(inFilter), org);
    const countFor = f => cl.filter(c => {
      const o = orgOf(org, c.id);
      if (f === 'archived') return !!o.archived_at;
      if (o.archived_at) return false;
      if (f === 'priority') return o.priority === 'alta';
      if (f === 'none') return !o.folder_id;
      if (f.startsWith('folder:')) return o.folder_id === f.slice(7);
      return true;
    }).length;
    const chip = (value, label) => `<button type="button" class="orgchip ${filter===value?'on':''}" data-client-filter="${esc(value)}" aria-pressed="${filter===value}">${esc(label)} <span>${countFor(value)}</span></button>`;
    const emptyText = filter === 'archived'
      ? '<b>Sin clientes archivados</b>Cuando quites a alguien de tu lista, aparecerá aquí y podrás restaurarlo.'
      : filter === 'priority'
        ? '<b>Sin clientes prioritarios</b>Marca prioridad Alta desde «Organizar» y aparecerán aquí arriba.'
        : filter === 'none'
          ? '<b>Todos tienen carpeta</b>No queda ningún cliente activo sin carpeta.'
          : filter.startsWith('folder:')
            ? '<b>Carpeta vacía</b>Asigna clientes desde «Organizar» en cada tarjeta.'
            : '<b>Aún no tienes clientes</b>Pulsa “+ Invitar cliente” y envía el enlace.';
    const cardHtml = c => {
      const cws = ws.filter(w => w.client_id === c.id), my = ses.filter(s => s.client_id === c.id), ad = adherence(cws, my);
      const o = orgOf(org, c.id), folder = orgFolder(org, c.id), pri = ORG_PRIORITY[o.priority];
      const curWk = weekContaining(cws), st = stat(cws, my, curWk);
      const nextWk = cws.find(w => String(w.week_start).slice(0,10) === nextMon);
      const mainBtn = !curWk ? `<a class="btn clientprog" href="#/c/${c.id}/prog">Programar semana</a>`
        : !nextWk ? `<a class="btn clientprog" href="#/c/${c.id}/prog">Programar semana que viene</a>`
        : `<a class="btn clientprog" href="#/w/${curWk.id}">Editar semana actual</a>`;
      const actions = o.archived_at
        ? `<a class="btn ghost clientprofile" href="#/c/${c.id}/perfil">Ver perfil</a><button type="button" class="btn clientrestore" data-client-restore="${c.id}">Restaurar</button>`
        : `${mainBtn}<a class="btn ghost clientprofile" href="#/c/${c.id}/perfil">Ver perfil</a>`;
      return `<article class="card clientcard ${o.archived_at?'archived':''}"><div class="clientcard-head"><span class="clientcard-name">${tagBadge(c)}<b>${esc(displayName(c))}</b></span>${ad.pct !== null ? `<span class="tag clientcard-pct ${ad.pct < 70 ? 'neg' : ''}">${ad.pct}%${ad.streak >= 2 ? ' · 🔥' + ad.streak : ''}</span>` : ''}</div>
       <div class="orgmeta"><span class="orgtag pri-${o.priority}">${pri.icon} Prioridad ${pri.label.toLowerCase()}</span><span class="orgtag">${folder ? '📁 ' + esc(folder.name) : 'Sin carpeta'}</span>${o.archived_at ? '<span class="orgtag archivedtag">Archivado</span>' : ''}</div>
       <p class="clientcard-status">${st.w ? `Semana ${st.w.week_number} · ${st.done}/${st.days.length} sesiones hechas` : cws.length ? 'Sin semana programada esta semana' : 'Sin programación todavía'}</p>
       <p class="clientcard-next">${st.w && st.next ? `Próxima: ${esc(st.next.day_name + ' · ' + cleanTitle(st.next))}` : my[0] ? `Última: ${esc(dn(my[0].completed_at) + ' · ' + cleanTitle(my[0].workout_days))}` : 'Sin sesiones todavía'}</p>
       <div class="clientactions">${actions}<button type="button" class="ghost clientorganize" data-client-organize="${c.id}">Organizar</button></div></article>`;
    };
    html(`<h2>Hola, ${esc(me.nombre)}</h2>
     ${secHead('Clientes','Ordenados por prioridad. Carpetas y archivados solo los ves tú.')}
     <div class="clienttools"><button id="inv">+ Invitar cliente</button><a class="btn ghost" href="#/seg">Hoy</a></div>
     <div class="orgtools"><button type="button" class="ghost" id="foldernew">+ Nueva carpeta</button><button type="button" class="ghost" id="foldermanage">Gestionar carpetas</button></div>
     ${org.server ? (org.migrated ? '<p class="orgnote">✓ Tu organización guardada en este móvil ya está en el servidor.</p>' : '') : '<p class="orgnote">Carpetas, prioridad y archivados se guardan por ahora solo en este móvil. Al activar la actualización del servidor se subirán solos.</p>'}
     <div class="orgfilters" role="group" aria-label="Filtrar clientes">
       ${chip('all','Todos')}${chip('priority','★ Prioritarios')}${chip('none','Sin carpeta')}
       ${org.folders.map(f=>chip('folder:'+f.id,'📁 '+f.name)).join('')}
       ${chip('archived','Archivados')}
     </div>
     ${alertsTotal && filter !== 'archived' ? `<details class="card clientalerts" ${alertsTotal<=3?'open':''}><summary>⚠ Pendiente hoy (${alertsTotal})</summary>${alertGroups.map(g=>`<div class="alertgroup"><b>${esc(displayName(g.c))}</b>${g.out.map(a=>`<div class="alertrow"><span>${esc(a.t)}</span>${a.copy?`<button type="button" class="sm" data-copyweek="${a.copy}">${esc(a.act)}</button>`:`<a class="btn sm" href="${a.href}">${esc(a.act)}</a>`}</div>`).join('')}</div>`).join('')}</details>` : ''}
     <div class="clientlist">
     ${visible.map(cardHtml).join('') || `<div class="card empty">${emptyText}</div>`}
     </div>`);
    $app.querySelectorAll('[data-client-filter]').forEach(b=>b.onclick=()=>{
      try { localStorage.setItem(filterKey, b.dataset.clientFilter); } catch (e) {}
      route();
    });
    document.getElementById('foldernew').onclick=()=>folderCreateModal(org, f=>{
      try { localStorage.setItem(filterKey, 'folder:'+f.id); } catch (e) {}
      route();
    });
    document.getElementById('foldermanage').onclick=()=>folderManageModal(org, cl, ()=>route());
    $app.querySelectorAll('[data-client-organize]').forEach(b=>b.onclick=()=>{
      const c = cl.find(x=>x.id===b.dataset.clientOrganize);
      if (c) organizeClientModal(org, c, ()=>route());
    });
    $app.querySelectorAll('[data-client-restore]').forEach(b=>b.onclick=async()=>{
      const c = cl.find(x=>x.id===b.dataset.clientRestore); if (!c || b.disabled) return;
      b.disabled = true;
      try { await setClientArchived(org, c, false, ()=>route()); }
      catch (e) { console.error(e); b.disabled = false; toast('No se ha podido restaurar.'); }
    });
    $app.querySelectorAll('[data-copyweek]').forEach(b=>b.onclick=async()=>{if(b.disabled)return;b.disabled=true;b.textContent='Copiando…';
      try{const nid=await ok(sb.rpc('copy_week',{p_week:b.dataset.copyweek}));toast('Semana copiada al lunes que viene');location.hash='#/w/'+nid;}
      catch(e){console.error(e);b.disabled=false;b.textContent='Copiar al lunes';toast('No se ha podido copiar la semana.');}});
    document.getElementById('inv').onclick = async ev => { const ib = ev.currentTarget; if (ib.disabled) return; ib.disabled = true;
      try {
        const r = await ok(sb.from('invitations').insert({ trainer_id: me.id }).select().single());
        const u = location.origin + location.pathname + '?invite=' + r.code;
        const m = modal(`<h3>Enlace de invitación</h3><p class="muted">Un solo uso, caduca en 7 días. El cliente debe abrirlo, crear su cuenta o entrar.</p><input readonly value="${u}" onclick="this.select()"><button id="cp">Copiar</button><a class="btn wabtn" target="_blank" rel="noopener" href="https://api.whatsapp.com/send?text=${encodeURIComponent('Hola, te envío tu enlace para crear tu cuenta de entrenamiento: '+u)}">${WA_IC}Enviar por WhatsApp</a><p class="muted">Envíalo cerca del día de inicio para que no caduque.</p>`);
        m.querySelector('#cp').onclick = async () => { try { await navigator.clipboard.writeText(u); toast('Copiado'); } catch (er) { m.querySelector('input').select(); toast('Selecciona y copia el enlace'); } };
      } catch (e) { console.error(e); toast('No se ha podido crear la invitación.'); } finally { ib.disabled = false; }
    };
  },
  async c(h) {
    const id = h[1]; if (h[2] === 'ej') return exView(id, '#/c/' + id + '/perfil'); const cmode = h[2] === 'perfil' ? 'perfil' : 'prog';
    const [p, ws, ses, org] = await Promise.all([
      ok(sb.from('profiles').select('*').eq('id', id).single()),
      ok(sb.from('workout_weeks').select('*,workout_days(id,day_name,title,day_order)').eq('client_id', id).order('week_start', { ascending: true })),
      allRows(() => sb.from('workout_sessions').select('id,workout_day_id,completed_at,rpe,observations,workout_days(day_name,title)').eq('client_id', id).eq('completed', true).order('completed_at', { ascending: false })),
      loadClientOrg()]);
    chronoWeeks(ws); ws.sort((a, b) => a.week_number - b.week_number);
    const cks = await fetchCheckins(id);
    const vol = await allRows(() => sb.from('set_logs').select('weight,reps,duration_seconds,variant,workout_exercises(exercises(category,muscle_group)),workout_sessions!inner(client_id,completed,started_at,workout_day_id)').eq('workout_sessions.client_id', id).eq('workout_sessions.completed', true));
    const ad = adherence(ws, ses);
    const cw = weekContaining(ws), sw = h[2] === 's' ? ws.find(x => x.week_number === +h[3]) : null, st = stat(ws, ses, sw || cw), rp = ses.slice(0, 3).map(s => s.rpe).filter(Boolean), ra = rp.length ? rp.reduce((a, b) => a + b, 0) / rp.length : 0;
    const pct = st.days?.length ? Math.round(st.done / st.days.length * 100) : 0, ini = ((p.nombre[0] || '') + (p.apellidos[0] || '')).toUpperCase(), rc = v => `hsl(${130 - (v - 1) * 13} 55% 85%)`, cm = ses.filter(s => s.observations).slice(0, 3);
    let manualFile = {}, fileServer = true;
    try { manualFile = (await ok(sb.from('trainer_client_profiles').select('*').eq('trainer_id', me.id).eq('client_id', id).maybeSingle())) || {}; }
    catch (e) { fileServer = false; manualFile = readClientFileLocal(id); }
    const monthKey = today().slice(0, 7), monthFirst = monthKey + '-01';
    const { fee, payRows: feePayRows, payServer } = await loadFeeState([p], org);
    const feeCfg = feeConfigOf(fee, id);
    const payRow = feeEffectiveRow(feeCfg, feePayRows.find(r => r.client_id === id && feeMonthFirst(r.month) === monthFirst) || null, monthFirst);
    const feeSum = feePendingSummary(feeCfg, feePayRows.filter(r => r.client_id === id), today(), orgIsArchived(org, id));
    const earliestWeek = ws.length ? String(ws[0].week_start).slice(0, 10) : '';
    const latestCk = cks[0] || null;
    const file = mergeClientFile(p, manualFile, { days: st.days?.length || [...ws].sort((a,b)=>weekStartOf(a)<weekStartOf(b)?1:-1)[0]?.workout_days?.length || null, start: earliestWeek,
      limitations: latestCk?.discomfort && latestCk.discomfort !== 'Sin molestias' ? 'Molestias compartidas: ' + latestCk.discomfort : '' });
    const payExpected = (+payRow?.expected_cents || 0) / 100, payPaid = (+payRow?.paid_cents || 0) / 100;
    const payState = payExpected ? payStatus(payExpected, payPaid, payRow?.due_date, today()) : 'Sin importe';
    const _mn = new Date(monthFirst + 'T12:00:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }); const monthName = _mn.charAt(0).toUpperCase() + _mn.slice(1);
    const intl = phoneIntl(file.phone);
    const fileRow = (label, value) => `<div class="cfrow"><span>${label}</span><b>${value || '—'}</b></div>`;
    const clientFileHtml = `${secHead('Ficha del cliente','Contacto, pago y datos para trabajar. Solo lo ves tú.')}
     <div class="card clientfile">
      ${fileServer ? '' : '<p class="muted">Por ahora, tus notas y datos manuales se guardan solo en este móvil.</p>'}
      ${fileRow('Nombre', esc((p.nombre + ' ' + p.apellidos).trim()))}
      ${fileRow('Alias en tus listas', esc(aliasOf(p) || 'Sin alias'))}
      ${fileRow('Carpeta', esc(orgFolder(org, id)?.name || 'Sin carpeta'))}
      ${fileRow('Prioridad', esc(ORG_PRIORITY[orgOf(org, id).priority].label))}
      ${fileRow('Estado en tu lista', orgIsArchived(org, id) ? 'Archivado' : 'Activo')}
      ${fileRow('Correo', p.email ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : '—')}
      ${fileRow('Teléfono', file.phone ? `${esc(file.phone)} <small class="muted">· ${esc(file.phoneSource)}</small>` : 'Sin teléfono todavía')}
      ${file.phone ? `<div class="progact cfactions"><a class="btn" href="tel:+${intl}">Llamar</a><a class="btn wabtn" target="_blank" rel="noopener" href="https://wa.me/${intl}">${WA_IC}WhatsApp</a></div>` : '<p class="muted">Puedes apuntarlo abajo o pedirle que lo rellene en su Perfil.</p>'}
      ${fileRow('Alta en la app', p.created_at ? fd(p.created_at) : '—')}
      ${fileRow('Inicio', file.start ? fd(file.start + 'T12:00:00') : '—')}
      ${fileRow('Objetivo', esc(file.goal))}
      ${fileRow('Días por semana', file.days ? esc(file.days) : '—')}
      ${fileRow('Dónde entrena', esc(file.place))}
      ${fileRow('Material', esc(file.equipment))}
      ${fileRow('Lesiones / limitaciones compartidas', esc(file.limitations))}
      <div class="cfrow"><span>Pago · ${esc(monthName)}</span><b><span class="tag pay-${payState.toLowerCase()}">${payState}</span>${payExpected ? ` ${eurFmt(payPaid)} de ${eurFmt(payExpected)} · falta ${eurFmt(Math.max(0, payExpected - payPaid))}` : ''}</b></div>
      ${payRow?.due_date || payRow?.paid_at || payRow?.method ? `<p class="muted">${payRow.due_date ? 'Vence ' + fd(payRow.due_date + 'T12:00:00') : ''}${payRow.paid_at ? ' · Último pago ' + fd(payRow.paid_at + 'T12:00:00') : ''}${payRow.method ? ' · ' + esc(payRow.method) : ''}${payServer ? '' : ' · guardado en este móvil'}</p>` : ''}
      ${feeSum?.reported ? `<p class="feereported">✓ Dice que ha pagado · pendiente de confirmar (${eurFmt(feePendingCents(feeSum.oldest)/100)} de ${esc(feeMonthName(feeSum.oldest.month).toLowerCase())})</p>` : ''}
      <div class="cfrow feecfrow"><span>Cuota mensual</span><b>${esc(feeConfigSummary(feeCfg, today(), orgIsArchived(org, id), fee.rows))}</b></div>
      ${fee.server ? '' : '<p class="muted">La cuota se guarda solo en este móvil por ahora: el aviso todavía no llega al cliente.</p>'}
      <div class="progact cfactions"><button type="button" class="ghost" data-fee-config-profile>${feeCfg ? 'Configurar cuota' : '+ Configurar cuota'}</button>${orgIsArchived(org, id) ? '' : `<a class="btn ghost cfpaylink" href="#/pagos/${feeSum ? feeMonthFirst(feeSum.oldest.month).slice(0,7) : monthKey}">${feeSum?.reported ? 'Confirmar pago' : 'Abrir Pagos'}</a>`}</div>
      ${orgIsArchived(org, id) ? '<p class="muted">Archivado: no aparece en Pagos ni en Hoy hasta que lo restaures. Su historial de pago se conserva aquí.</p>' : ''}
      ${fileRow('Última sesión', ses[0] ? fd(ses[0].completed_at) + ' · ' + esc(cleanTitle(ses[0].workout_days)) : '—')}
      ${fileRow('Cumplimiento', ad.pct !== null ? ad.pct + '%' : '—')}
      ${file.privateNotes ? `<div class="cfnotes"><span>Notas privadas</span><p>${esc(file.privateNotes)}</p></div>` : ''}
      <details class="cfedit"><summary>Editar ficha y notas privadas</summary>
       <form id="clientfileform">
        <label class="flab">Alias privado<input name="alias" maxlength="40" value="${esc(aliasOf(p))}" placeholder="Ej. Cliente A"></label>
        <label class="flab">Teléfono apuntado por ti<input name="phone" inputmode="tel" maxlength="20" value="${esc(manualFile.phone_manual || '')}" placeholder="${p.contact_phone ? 'El cliente ya puso el suyo' : 'Ej. 600 123 123'}"></label>
        <label class="flab">Objetivo<input name="goal" maxlength="160" value="${esc(manualFile.goal || '')}" placeholder="${esc(p.training_goal || 'Ej. perder grasa y ganar fuerza')}"></label>
        <div class="g"><label class="flab">Fecha de inicio<input name="start" type="date" value="${esc(manualFile.start_date || '')}"></label>
        <label class="flab">Días por semana<input name="days" type="number" min="1" max="7" value="${esc(manualFile.days_per_week || '')}"></label></div>
        <label class="flab">Dónde entrena<input name="place" maxlength="120" value="${esc(manualFile.training_place || '')}" placeholder="${esc(p.training_place || 'Ej. gimnasio')}"></label>
        <label class="flab">Material<input name="equipment" maxlength="240" value="${esc(manualFile.equipment || '')}" placeholder="${esc(p.equipment || 'Ej. máquinas y mancuernas')}"></label>
        <label class="flab">Lesiones / limitaciones que te ha compartido<textarea name="limitations" maxlength="500" rows="3">${esc(manualFile.limitations || '')}</textarea></label>
        <label class="flab">Notas privadas, solo para ti<textarea name="notes" maxlength="2000" rows="4" placeholder="Horarios, preferencias, cosas a vigilar…">${esc(manualFile.private_notes || '')}</textarea></label>
        <button>Guardar ficha</button>
       </form>
      </details>
     </div>`;
    const orgCur = orgOf(org, id), orgPri = ORG_PRIORITY[orgCur.priority];
    const orgHtml = `<div class="card orgbanner ${orgCur.archived_at ? 'archived' : ''}"><div><b>${orgCur.archived_at ? 'Archivado' : 'En tu lista'}</b><small>${orgPri.icon} Prioridad ${orgPri.label.toLowerCase()} · ${orgFolder(org, id) ? '📁 ' + esc(orgFolder(org, id).name) : 'Sin carpeta'}${org.server ? '' : ' · guardado en este móvil'}</small></div><button type="button" class="ghost" data-client-organize-profile>Organizar</button></div>`;
    const nextMonC = dAdd(monday(today()),7), nextWkC = ws.find(x=>String(x.week_start).slice(0,10)===nextMonC);
    const latestWk = [...ws].sort((x,y)=>x.week_start<y.week_start?1:-1)[0]||null;
    const showCopy = latestWk && !nextWkC && String(latestWk.week_start).slice(0,10) < nextMonC;
    const copyLabel = latestWk && dAdd(monday(String(latestWk.week_start).slice(0,10)),7)===nextMonC ? 'Copiar última al lunes' : 'Copiar última semana';
    const pattern = readPattern(id);
    const v102top = `<div class="card v102top"><div class="v102top-head"><b>Programar</b><span class="muted">${cw?`Semana actual S${cw.week_number} · ${fdMes(cw.week_start)} – ${fdMes(dAdd(cw.week_start,6))}`:'Sin semana actual'}${nextWkC?` · Semana que viene S${nextWkC.week_number} ✓`:' · Sin semana que viene'}</span></div>
     <div class="v102acts">${cw?`<a class="btn" href="#/w/${cw.id}">Editar actual</a>`:'<button data-a="new">Crear semana actual</button>'}${nextWkC?`<a class="btn ghost" href="#/w/${nextWkC.id}">Editar semana que viene</a>`:showCopy?`<button class="ghost" data-a="copynext">${copyLabel}</button>`:''}<button class="ghost" data-a="new">Nueva semana</button></div>
     ${pattern?`<div class="v102pattern"><span>Patrón guardado: ${pattern.days.map(d=>esc(d.day_name.slice(0,2))).join(' · ')} (${pattern.days.length} días)</span><button type="button" data-a="patternapply">Aplicar patrón</button><button type="button" class="ghost" data-a="patterndel">Borrar patrón</button></div>`
       :'<p class="muted v102hint">Sin patrón guardado. Ábrelo en una semana (menú ⋯ → Guardar como patrón) y aquí podrás aplicarlo en un toque.</p>'}
     </div>`;
    html(`<a class="backlink" href="#/">← Clientes</a><div class="hero pf"><div class="av" ${p.client_color ? `style="background:${CLIENT_TAGS[p.client_color]}"` : ''}>${p.client_emoji ? esc(p.client_emoji) : esc(ini)}<button class="avedit" data-a="tagedit" title="Identificar a este cliente">✏️</button></div><div><h2>${esc(p.nombre + ' ' + p.apellidos)}</h2><small>${esc(p.email)}</small></div></div>
     <div class="clienttabs" role="tablist" aria-label="Apartados del cliente"><a role="tab" aria-selected="${cmode === 'prog'}" class="${cmode === 'prog' ? 'on' : ''}" href="#/c/${id}/prog">Programar</a><a role="tab" aria-selected="${cmode === 'perfil'}" class="${cmode === 'perfil' ? 'on' : ''}" href="#/c/${id}/perfil">Ver perfil</a></div>
     ${orgHtml}
     ${v102top}
     ${clientFileHtml}
     <div class="wsel">${ws.map(w => `<a class="wp ${w.id === st.w?.id ? 'on' : ''}" href="#/c/${id}/s/${w.week_number}">S${w.week_number}${w.id === cw?.id ? '<i></i>' : ''}</a>`).join('')}</div>${ws.length ? '<small class="muted">● semana actual · toca una semana para verla arriba</small>' : ''}
     <details class="card v102stats"><summary>Estadísticas de la semana</summary><div class="tiles"><div class="tile"><small>Semana${st.w && st.w.id === cw?.id ? ' · actual' : ''}</small><b>${st.w ? st.w.week_number : '—'}</b></div>
      <div class="tile"><small>Sesiones</small><b>${st.w ? st.done + '/' + st.days.length : '—'}</b><div class="bar"><i style="width:${pct}%"></i></div></div>
      <div class="tile" ${ra ? `style="background:${rc(ra)}"` : ''}><small>RPE reciente</small><b>${ra ? ra.toFixed(1) : '—'}</b></div>
      <div class="tile"><small>Última sesión</small><b>${ses[0] ? fdShort(ses[0].completed_at) : '—'}</b></div>
      <div class="tile" ${ad.pct !== null && ad.pct < 70 ? 'style="background:#fbe4e4"' : ''}><small>Cumplimiento</small><b>${ad.pct !== null ? ad.pct + '%' : '—'}</b></div>
      <div class="tile"><small>Racha actual</small><b>${ad.streak ? '🔥 ' + ad.streak : '—'}</b></div></div></details>
     ${ws[0] ? `${secHead('Copiar varias semanas','Mesociclo con progresión, para cuando no basta copiar una.')}<div class="progact"><button data-a="copyweeks" class="ghost">Copiar / mesociclo</button></div>` : ''}
     ${secHead('Cómo va','Resumen rápido de cumplimiento y carga.')}${volumeCard(vol, st.w, ws)}
     ${st.w ? `<div class="chips">${st.days.map(d => `<span class="chip ${st.doneSet.has(d.id) ? 'done' : 'pend'}">${esc(d.day_name)}</span>`).join('')}</div>` : ''}
     ${st.next ? `<div class="card next"><small class="muted">Próxima sesión</small><br><b>${esc(st.next.day_name)} · ${esc(st.next.title)}</b></div>` : ''}
     ${cm.length ? '<h3>💬 Últimos comentarios</h3>' + cm.map(s => `<div class="card cmt"><small class="muted">${fd(s.completed_at)} · ${esc(cleanTitle(s.workout_days))}</small><br>“${esc(stripMarkers(s.observations))}”</div>`).join('') : ''}
     ${secHead('Semanas programadas','Toca una semana para ver y editar sus días.')}
     ${ws.map(w => `<div class="card row wkrow ${w.id === cw?.id ? 'cur' : ''}"><a class="grow" href="#/w/${w.id}"><div class="wkt1"><b>Semana ${w.week_number}</b>${w.id === cw?.id ? '<span class="tag">actual</span>' : ''}</div><small class="muted">${fdMes(w.week_start)} – ${fdMes(dAdd(w.week_start, 6))} · ${w.workout_days.length} ${w.workout_days.length === 1 ? 'día' : 'días'}</small></a><button class="sm ghost ic" data-del="${w.id}" title="Eliminar semana" aria-label="Eliminar semana">🗑</button></div>`).join('') || '<div class="card empty"><b>Sin semanas todavía</b>Crea la primera con “+ Semana”.</div>'}
     <details class="card v102more"><summary>Más: PDF y exportar</summary>
     ${ws.length?`<div class="card v74card weekpdf"><h3>Semana en PDF para WhatsApp</h3><p class="muted">Lunes a domingo con cada entreno, descanso, series, repeticiones, RIR y notas. Sin pago, teléfono ni notas privadas.</p><label class="flab">Semana<select id="weekpdfsel">${ws.map(w=>`<option value="${w.id}" ${w.id===st.w?.id?'selected':''}>Semana ${w.week_number} · ${fdMes(w.week_start)} – ${fdMes(dAdd(w.week_start,6))}</option>`).join('')}</select></label>${weekPdfBtnsHtml}</div>`:''}
     <div class="card v74card"><h3>Exportar historial de ${esc(p.nombre)}</h3>${exportBtnsHtml}</div>
     </details>
     ${secHead('Sesiones recientes','Las últimas 10 sesiones completadas.')}<div class="row"><h3>📈 Sesiones</h3><a href="#/c/${id}/ej">📊 Progresión por ejercicio →</a></div>
     ${ses.slice(0,10).map(s => `<a class="card link" href="#/ver/${s.id}"><span class="rpe-dot" style="--rpebg:${rc(s.rpe)}">${s.rpe}</span><b>${fd(s.completed_at)}</b> · ${esc(s.workout_days.day_name + ' — ' + cleanTitle(s.workout_days))}${s.observations ? `<br><small class="muted">${esc(stripMarkers(s.observations).slice(0, 90))}</small>` : ''}</a>`).join('') || '<div class="card empty"><b>Sin sesiones completadas</b>Cuando entrene, aparecerán aquí.</div>'}`);
    { /* v84: una pantalla por tarea, sin perder funciones */
      const perfilSecs = ['Ficha del cliente', 'Cómo va', 'Sesiones recientes'];
      let show = cmode === 'prog';
      [...$app.children].forEach(el => {
        if (el.classList.contains('sechead')) show = perfilSecs.includes(el.querySelector('h3')?.textContent) === (cmode === 'perfil');
        else if (el.classList.contains('orgbanner')) show = true;
        else if (el.classList.contains('v102top') || el.classList.contains('v102stats') || el.classList.contains('v102more')) show = cmode === 'prog';
        else if (el.classList.contains('wsel') || el.classList.contains('tiles') || (el.tagName === 'SMALL' && el.textContent.includes('semana actual'))) show = cmode === 'prog';
        if (!el.classList.contains('backlink') && !el.classList.contains('hero') && !el.classList.contains('clienttabs')) el.style.display = show ? '' : 'none';
      });
    }
    document.getElementById('clientfileform').onsubmit = async ev => {
      ev.preventDefault(); const f = new FormData(ev.target), btn = ev.target.querySelector('button'); btn.disabled = true;
      try { const alias = String(f.get('alias') || '').trim(); alias ? localStorage.setItem('vm_alias_' + me.id + '_' + id, alias) : localStorage.removeItem('vm_alias_' + me.id + '_' + id); } catch (e) {}
      const row = { trainer_id: me.id, client_id: id, phone_manual: phoneDigits(f.get('phone')) || null,
        goal: String(f.get('goal') || '').trim() || null, start_date: f.get('start') || null,
        days_per_week: f.get('days') ? Math.min(7, Math.max(1, +f.get('days') || 0)) : null,
        training_place: String(f.get('place') || '').trim() || null, equipment: String(f.get('equipment') || '').trim() || null,
        limitations: String(f.get('limitations') || '').trim() || null, private_notes: String(f.get('notes') || '').trim() || null,
        updated_at: new Date().toISOString() };
      try { await ok(sb.from('trainer_client_profiles').upsert(row, { onConflict: 'trainer_id,client_id' })); toast('Ficha guardada. Solo la ves tú.'); }
      catch (e) { console.error(e); try { localStorage.setItem(clientFileKey(id), JSON.stringify(row)); } catch (er) {} toast('Ficha guardada solo en este móvil por ahora.'); }
      route();
    };
    $app.onclick = async e => {
      if (e.target.closest('[data-fee-config-profile]')) { feeConfigModal(fee, p, org, () => route()); return; }
      if (e.target.closest('[data-client-organize-profile]')) {
        organizeClientModal(org, p, () => {
          if (org.server && !org.clients[id]) location.hash = '#/';
          else route();
        });
        return;
      }
      if (e.target.closest('[data-a="tagedit"]')) {
        const m = modal(`<h3>Identificar a ${esc(p.nombre)}</h3><p class="muted">Solo lo ves tú, te ayuda a reconocerlo rápido en tus listas.</p>
         <div class="sw">${Object.entries(CLIENT_TAGS).map(([k, hex]) => `<button class="swb ${p.client_color === k ? 'on' : ''}" data-tag="client_color" data-v="${k}" style="background:${hex}"></button>`).join('')}</div>
         <label class="flab">Alias privado en tus listas<input id="aliasin" maxlength="40" value="${esc(aliasOf(p))}" placeholder="Ej. Cliente A"></label><button type="button" id="aliassave">Guardar alias</button><div class="emo">${EMOJIS.map(em => `<button class="emob ${p.client_emoji === em ? 'on' : ''}" data-tag="client_emoji" data-v="${em}">${em}</button>`).join('')}</div>`);
        m.querySelector('#aliassave').onclick=()=>{try{const v=m.querySelector('#aliasin').value.trim();v?localStorage.setItem('vm_alias_'+me.id+'_'+id,v):localStorage.removeItem('vm_alias_'+me.id+'_'+id)}catch(e){} m.remove();toast('Alias guardado solo en este móvil por ahora.');route()};
        m.addEventListener('click', async ev => {
          const tg = ev.target.dataset.tag; if (!tg) return;
          try { await ok(sb.from('profiles').update({ [tg]: ev.target.dataset.v }).eq('id', id)); m.remove(); route(); } catch (er) { console.error(er); toast('No se ha podido guardar la etiqueta.'); }
        });
        return;
      }
      const tg = e.target.dataset.tag;
      if (tg) { try { await ok(sb.from('profiles').update({ [tg]: e.target.dataset.v }).eq('id', id)); route(); } catch (er) { console.error(er); toast('No se ha podido guardar la etiqueta.'); } return; }
      const dl = e.target.dataset.del;
      if (dl) {
        const w = ws.find(x => x.id === dl), n = ses.filter(x => w.workout_days.some(d => d.id === x.workout_day_id)).length;
        if (!confirm(n ? `La semana ${w.week_number} tiene ${n} sesión(es) registradas por el cliente y se borrarán con ella para siempre. ¿Eliminar igualmente?` : `¿Eliminar la semana ${w.week_number}?`)) return;
        try { await ok(sb.from('workout_weeks').delete().eq('id', dl)); route(); } catch (er) { console.error(er); toast('No se ha podido eliminar la semana.'); }
        return;
      }
      const a = e.target.dataset.a; if (!a) return; const ab = e.target.closest('button'); if (ab?.disabled) return; if (ab) ab.disabled = true;
      try {
        if (a === 'new') {
          const mt = monday(today()), last = [...ws].sort((x, y) => x.week_start < y.week_start ? 1 : -1)[0], nx = last ? dAdd(monday(last.week_start), 7) : mt, v = nx < mt ? mt : nx;
          const m = modal(`<form id="nwf"><h3>Nueva semana</h3><p class="muted">Elige cualquier día: la semana se guardará desde su lunes. Si empieza un viernes, programa solo viernes-domingo o los días que toquen.</p><label class="flab">Fecha de inicio<input name="start" type="date" required value="${v}"></label><p class="err" id="nwe"></p><button>Crear semana</button></form>`);
          m.querySelector('#nwf').onsubmit=async ev=>{ev.preventDefault();const start=monday(new FormData(ev.target).get('start'));if(ws.some(w=>String(w.week_start).slice(0,10)===start)){m.querySelector('#nwe').textContent='Ya existe una semana que empieza ese lunes.';unlockForm(ev.target);return}try{const nw=await ok(sb.from('workout_weeks').insert({client_id:id,week_number:(Math.max(0,...ws.map(x=>x.week_number||0))+1),week_start:start}).select().single());m.remove();location.hash='#/w/'+nw.id}catch(er){console.error(er);unlockForm(ev.target);m.querySelector('#nwe').textContent='No se ha podido crear la semana.'}};
          return;
        }
        if (a === 'copy' || a === 'copynext') { const latest = [...ws].sort((x, y) => x.week_start < y.week_start ? 1 : -1)[0]; const nid = await ok(sb.rpc('copy_week', { p_week: latest.id })); toast('Semana copiada'); location.hash = '#/w/' + nid; }
        if (a === 'patterndel') { try{localStorage.removeItem(patternKey(id))}catch(e){} toast('Patrón borrado de este móvil'); route(); return; }
        if (a === 'patternapply') { const pat = readPattern(id); if (!pat) return toast('No hay patrón guardado para este cliente.');
          const targetStart = nextWkC ? nextMonC : (cw ? nextMonC : monday(today()));
          let tw = ws.find(x=>String(x.week_start).slice(0,10)===targetStart);
          if (!tw) tw = await ok(sb.from('workout_weeks').insert({client_id:id,week_number:(Math.max(0,...ws.map(x=>x.week_number))+1),week_start:targetStart}).select().single());
          const r = await applyPatternToWeek(tw.id, tw.workout_days||[], pat);
          toast(r.madeDays?`Patrón aplicado: ${r.madeDays} día(s), ${r.madeEx} ejercicios`:'El patrón ya estaba en esa semana');
          location.hash = '#/w/' + tw.id; return; }
        if (a === 'copyweeks') { await copyWeeksModal(id, ws); }
      } catch (er) { console.error(er); toast('No se ha podido completar la acción.'); } finally { if (ab) ab.disabled = false; }
    };
    bindExport(id, displayName(p));
    $app.querySelectorAll('[data-weekpdf]').forEach(b=>b.onclick=async()=>{const old=b.textContent;b.disabled=true;b.setAttribute('aria-busy','true');b.textContent='Generando PDF…';try{await exportWeekPdf({client:p,weekId:document.getElementById('weekpdfsel')?.value,goal:file.goal,mode:b.dataset.weekpdf})}catch(e){console.error(e);toast('No se ha podido crear el PDF. Comprueba tu conexión e inténtalo otra vez.')}finally{b.disabled=false;b.removeAttribute('aria-busy');b.textContent=old}});
  },
  async w(h) {
    const id = h[1];
    const [w, lib, tpls] = await Promise.all([
      ok(sb.from('workout_weeks').select('*,profiles(nombre,apellidos),workout_days(*,workout_exercises(*,exercises(name,category)))').eq('id', id).single()),
      ok(sb.from('exercises').select('id,name,category,muscle_group').order('muscle_group').order('name')), ok(sb.from('session_templates').select('id,name').order('name'))]);
    const days = w.workout_days.sort((a, b) => ((wdIdx(a.day_name) + 7) % 7) - ((wdIdx(b.day_name) + 7) % 7) || a.day_order - b.day_order); days.forEach(d => d.workout_exercises.sort((a, b) => a.exercise_order - b.exercise_order));
    const dnSet = new Set((await allRows(() => sb.from('workout_sessions').select('workout_day_id').eq('client_id', w.client_id).eq('completed', true))).map(s => s.workout_day_id));
    const wsIdx = (new Date(w.week_start + 'T12:00:00').getDay() + 6) % 7, shortD = s => new Date(s + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', ''), dayDate = nm => { const k = wdIdx(nm); return k < 0 ? '' : dAdd(w.week_start, (k - wsIdx + 7) % 7); };
    const trSet = new Set(days.map(d => wdIdx(d.day_name))), wkStrip = `<div class="wfull">${Array.from({ length: 7 }, (_, n) => (wsIdx + n) % 7).map(k => { const dt = dAdd(w.week_start, (k - wsIdx + 7) % 7); return `<div class="wf ${trSet.has(k) ? 'tr' : ''} ${dt === today() ? 'td' : ''}"><small>${WDL[k]}</small><b>${new Date(dt + 'T12:00:00').getDate()}</b></div>`; }).join('')}</div>`;
    const monFix = wsIdx === 0 ? '' : `<div class="card"><small>Esta semana empieza en ${WDN[wsIdx].toLowerCase()}. Las semanas deben empezar en lunes.</small><br><button class="ghost sm" data-a="fixmon">Mover al lunes ${shortD(monday(w.week_start))}</button></div>`;
    const wks = chronoWeeks(await ok(sb.from('workout_weeks').select('id,client_id,week_number,week_start').eq('client_id', w.client_id).order('week_start'))).sort((a, b) => a.week_number - b.week_number), wi = wks.findIndex(x => x.id === id), pv = wks[wi - 1], nx = wks[wi + 1]; if (wks[wi]) w.week_number = wks[wi].week_number;
    const patternW = readPattern(w.client_id);
    const openDayId = (days.find(d=>dayDate(d.day_name)===today()) || days.find(d=>dayDate(d.day_name)>=today() && !dnSet.has(d.id)) || days[0])?.id;
    const stepper=(x,d,field,label,val)=>`<div class="dosegroup"><span class="doselab">${label}</span><span class="stepper"><button type="button" style="color:var(--d)!important" data-step="${field}:-1" data-id="${x.id}" data-d="${d.id}" aria-label="Menos ${label.toLowerCase()}">−</button>${field==='reps'||field==='rir'?`<button type="button" class="doseval" data-doseedit="${field}" data-id="${x.id}" data-d="${d.id}" aria-label="Editar rango de ${label.toLowerCase()}: ${val}. Toca para cambiar mínimo y máximo"><b data-dose="${field}">${val}</b></button>`:`<b data-dose="${field}">${val}</b>`}<button type="button" style="color:var(--d)!important" data-step="${field}:1" data-id="${x.id}" data-d="${d.id}" aria-label="Más ${label.toLowerCase()}">+</button></span></div>`;
    const doseHtml=(d,x)=>x.track_mode==='time'
      ? stepper(x,d,'sets','Series',x.sets)+stepper(x,d,'time','Tiempo',fmtTime(x.duration_target))
      : stepper(x,d,'sets','Series',x.sets)+stepper(x,d,'reps','Reps',`${x.reps_min}–${x.reps_max}`)+stepper(x,d,'rir','RIR',`${x.rir_min}–${x.rir_max}`);
    const exRow=(d,x,i)=>`<div class="ex ${cc(x.exercises.category)}" data-exrow="${x.id}" data-day="${d.id}">
      <div class="exhead"><label class="exsel"><input type="checkbox" data-sel="${x.id}" data-d="${d.id}" aria-label="Seleccionar ${esc(x.exercises.name)}"></label>
      <button type="button" class="dragh" style="color:var(--m)!important" draggable="true" data-drag="${x.id}" data-d="${d.id}" aria-label="Arrastrar para reordenar ${esc(x.exercises.name)}" title="Arrastra para reordenar">⠿</button>
      <div class="exn"><b><span data-num>${i+1}</span>. ${esc(x.exercises.name)}</b>${x.variant&&VARIANTS[x.variant]||loadOf(x)?`<small>${[x.variant&&VARIANTS[x.variant]?esc(VARIANTS[x.variant]):'',loadOf(x)?'Objetivo '+fmtKg(loadOf(x))+' kg':''].filter(Boolean).join(' · ')}</small>`:''}</div>
      <div class="acts"><button class="sm ghost" data-a="up" data-id="${x.id}" data-d="${d.id}" aria-label="Subir">↑</button><button class="sm ghost" data-a="dn" data-id="${x.id}" data-d="${d.id}" aria-label="Bajar">↓</button><button class="sm ghost" data-a="ed" data-id="${x.id}" data-d="${d.id}">Editar</button><button class="sm ghost" data-a="del" data-id="${x.id}" data-d="${d.id}" aria-label="Quitar">✕</button></div></div>
      <div class="dose" data-dosefor="${x.id}">${doseHtml(d,x)}</div>
      ${cleanNote(x)?`<p class="exnote">${esc(cleanNote(x))}</p>`:''}</div>`;
    html(`<a class="backlink" href="#/c/${w.client_id}">← ${esc(w.profiles.nombre)}</a><div class="row"><span class="wk"><a class="${pv ? '' : 'off'}" href="#/w/${(pv || w).id}">‹</a><b>Semana ${w.week_number}</b><a class="${nx ? '' : 'off'}" href="#/w/${(nx || w).id}">›</a></span><span class="v102saved" id="v102saved" role="status"></span><button data-a="addday">+ Día</button></div>
     <p class="muted">${shortD(w.week_start)} – ${shortD(dAdd(w.week_start, 6))}</p>${wkStrip}${monFix}${secHead('Programar la semana','Toca − / + para ajustar la dosis; toca el rango (8–14) para cambiar mínimo y máximo por separado. Marca varios para cambiarlos en lote; arrastra ⠿ para reordenar.')}
     <div class="progact"><button data-a="lv">Programar L-V de golpe</button><details class="dmenu wmenu"><summary aria-label="Más acciones de la semana">⋯ Más</summary><div class="dmenu-list"><button type="button" class="dmenubtn" data-a="pdfshare">Compartir semana PDF</button><button type="button" class="dmenubtn" data-a="pdfdownload">Descargar semana PDF</button><button type="button" class="dmenubtn" data-a="saveweekbase">Guardar como base de semana</button><button type="button" class="dmenubtn" data-a="savepattern">Guardar como patrón del cliente</button>${patternW?'<button type="button" class="dmenubtn" data-a="applypattern">Aplicar patrón a esta semana</button>':''}</div></details></div>
     ${days.map((d, i) => { const dn = dnSet.has(d.id), dd = dayDate(d.day_name), open = d.id===openDayId; return `<div class="card dcard ${dn ? 'done' : 'pend'}" data-daycard="${d.id}"><div class="dhead"><button type="button" class="dtitle daytoggle" data-a="toggleday" data-d="${d.id}" aria-expanded="${open}"><span class="chev2">${open?'▾':'▸'}</span><span><b>${esc(d.day_name)}${dd ? ' · ' + shortD(dd) : ''}${dd===today()?' · Hoy':''}</b><span class="dsub">${esc(cleanTitle(d))}${effectiveCfg(d,d.workout_exercises) ? ` · ${effectiveCfg(d,d.workout_exercises).kind === 'movilidad' ? 'Movilidad' : 'HIIT'} · ${effectiveCfg(d,d.workout_exercises).rounds} rondas` : ''} · ${d.workout_exercises.length} ${d.workout_exercises.length===1?'ejercicio':'ejercicios'}</span></span></button><span class="dst ${dn ? 'ok' : ''}">${dn ? '✓ Completada' : 'Pendiente'}</span><details class="dmenu"><summary aria-label="Más acciones del día">⋯</summary><div class="dmenu-list">${i > 0 && days[i - 1].day_name === d.day_name ? `<button type="button" class="dmenubtn" data-a="dayup" data-d="${d.id}">↑ Subir día</button>` : ''}${i < days.length - 1 && days[i + 1].day_name === d.day_name ? `<button type="button" class="dmenubtn" data-a="daydn" data-d="${d.id}">↓ Bajar día</button>` : ''}${dn ? '<button type="button" class="dmenubtn" disabled>⇄ Mover de día (ya completada)</button>' : `<button type="button" class="dmenubtn" data-a="moveday" data-d="${d.id}">⇄ Mover de día</button>`}<button type="button" class="dmenubtn" data-a="edday" data-d="${d.id}">Editar día</button><button type="button" class="dmenubtn" data-a="dup" data-d="${d.id}">Duplicar día</button><button type="button" class="dmenubtn" data-a="tpl" data-d="${d.id}">Guardar como sesión base</button><button type="button" class="danger dmenubtn" data-a="delday" data-id="${d.id}">Eliminar día</button></div></details></div>
      <div class="daybody" ${open?'':'hidden'}>${d.workout_exercises.map((x, i) => exRow(d,x,i)).join('') || '<p class="muted">Sin ejercicios todavía.</p>'}
      <div class="progact"><button class="addex" data-a="addex" data-d="${d.id}">+ Ejercicio</button><button class="addex ghost" data-a="addexmany" data-d="${d.id}">+ Añadir varios</button></div>
      ${dn ? '' : `<div class="progact"><button type="button" class="addex ghost loadbasebtn" data-a="loadbase" data-d="${d.id}">⬇ Cargar desde una base</button></div>`}</div></div>`; }).join('') || '<p class="muted">Añade los días de entrenamiento.</p>'}
     <div id="batchbar" class="batchbar" hidden><b id="batchn"></b><button type="button" data-batch="dose">Dosis</button><button type="button" data-batch="dup">Duplicar</button><button type="button" data-batch="move">Mover a…</button><button type="button" data-batch="del" class="danger">Borrar</button><button type="button" data-batch="clear" class="ghost" aria-label="Quitar selección">✕</button></div>`);
    const find = did => days.find(d => d.id === did);
    /* v102 editor: selección, dosis inline, reordenar y deshacer sin recargar */
    const sel = new Set();
    const rowOf = xid => $app.querySelector(`[data-exrow="${CSS.escape(String(xid))}"]`);
    const exOf = (did,xid) => find(did)?.workout_exercises.find(x=>x.id===xid);
    const markSaved = t => { const el=document.getElementById('v102saved'); if(el) el.textContent=t; };
    const rerouteKeepScroll = async () => { const y=scrollY; await route(); scrollTo(0,y); };
    const renumber = did => { $app.querySelectorAll(`[data-daycard="${CSS.escape(String(did))}"] [data-num]`).forEach((el,i)=>el.textContent=i+1); };
    const paintBatch = () => { const bar=document.getElementById('batchbar'); if(!bar)return; bar.hidden=!sel.size;
      document.getElementById('batchn').textContent = sel.size?`${sel.size} elegido${sel.size>1?'s':''}`:'';
      $app.querySelectorAll('[data-exrow]').forEach(r=>r.classList.toggle('selrow',sel.has(r.dataset.exrow))); };
    const paintDose = x => { const box=$app.querySelector(`[data-dosefor="${CSS.escape(String(x.id))}"]`); if(!box)return;
      const set=(f,v)=>{const el=box.querySelector(`[data-dose="${f}"]`);if(el)el.textContent=v;};
      set('sets',x.sets); set('reps',`${x.reps_min}–${x.reps_max}`); set('rir',`${x.rir_min}–${x.rir_max}`); set('time',fmtTime(x.duration_target)); };
    const doseTimers={};
    const queueDoseSave=(d,x,prev)=>{ markSaved('Guardando…'); clearTimeout(doseTimers[x.id]);
      doseTimers[x.id]=setTimeout(async()=>{ try{ await ok(sb.from('workout_exercises').update({sets:x.sets,reps_min:x.reps_min,reps_max:x.reps_max,rir_min:x.rir_min,rir_max:x.rir_max,duration_target:x.duration_target}).eq('id',x.id)); markSaved('Guardado ✓'); }
        catch(er){ console.error(er); Object.assign(x,prev); paintDose(x); markSaved(''); toast('No se ha podido guardar la dosis.'); } },600); };
    const applyStep=(d,x,field,delta)=>{ const prev={sets:x.sets,reps_min:x.reps_min,reps_max:x.reps_max,rir_min:x.rir_min,rir_max:x.rir_max,duration_target:x.duration_target};
      if(field==='sets') x.sets=Math.min(12,Math.max(1,x.sets+delta));
      else if(field==='reps'){ if(delta<0&&x.reps_min<=1)return; if(delta>0&&x.reps_max>=100)return; x.reps_min+=delta; x.reps_max+=delta; }
      else if(field==='rir'){ if(delta<0&&x.rir_min<=0)return; if(delta>0&&x.rir_max>=10)return; x.rir_min+=delta; x.rir_max+=delta; }
      else if(field==='time') x.duration_target=Math.min(3600,Math.max(5,(x.duration_target||30)+delta*5));
      paintDose(x); queueDoseSave(d,x,prev); };
    /* v120 · Editor de rango por extremo: tocar 8–14 abre Mínimo/Máximo
       con su −/+ (10–14 en dos toques). Cambios en vivo: se guardan igual
       que los steppers (queueDoseSave) y cerrar tocando fuera no los pierde. */
    const openRangeEditor=(d,x,field)=>{
      const isReps=field==='reps', lo=isReps?'reps_min':'rir_min', hi=isReps?'reps_max':'rir_max';
      const bounds=isReps?[1,100]:[0,10], title=isReps?'Repeticiones':'RIR';
      const row=(lab,key)=>`<div class="rangeed-row"><span>${lab}</span><span class="rangeed-ctl"><button type="button" data-rng="${key}:-1" aria-label="Bajar ${lab.toLowerCase()}">−</button><b data-rngval="${key}">${x[key]}</b><button type="button" data-rng="${key}:1" aria-label="Subir ${lab.toLowerCase()}">+</button></span></div>`;
      const m=modal(`<div class="rangeed"><h3>${title}</h3><p class="muted">Ajusta cada extremo por separado. El rango queda en <b data-rngsum>${x[lo]}–${x[hi]}</b>.</p>${row('Mínimo',lo)}${row('Máximo',hi)}<button type="button" class="rangeed-done">Hecho</button></div>`);
      const paint=()=>{ m.querySelector(`[data-rngval="${lo}"]`).textContent=x[lo];
        m.querySelector(`[data-rngval="${hi}"]`).textContent=x[hi];
        m.querySelector('[data-rngsum]').textContent=`${x[lo]}–${x[hi]}`; paintDose(x); };
      m.addEventListener('click',e=>{
        if(e.target.closest('.rangeed-done')){ m.remove(); return; }
        const b=e.target.closest('[data-rng]'); if(!b) return;
        const [key,ds]=b.dataset.rng.split(':'), delta=+ds;
        const prev={sets:x.sets,reps_min:x.reps_min,reps_max:x.reps_max,rir_min:x.rir_min,rir_max:x.rir_max,duration_target:x.duration_target};
        let v=Math.min(bounds[1],Math.max(bounds[0],x[key]+delta));
        if(key===lo) v=Math.min(v,x[hi]); else v=Math.max(v,x[lo]);
        if(v===x[key]) return;
        x[key]=v; paint(); queueDoseSave(d,x,prev);
      });
    };
    const persistOrder=async d=>{ await Promise.all(d.workout_exercises.map((x,i)=>x.exercise_order===i+1?null:ok(sb.from('workout_exercises').update({exercise_order:i+1}).eq('id',x.id)))); d.workout_exercises.forEach((x,i)=>x.exercise_order=i+1); };
    const reorderLocal=(d,list)=>{ d.workout_exercises=list; const body=$app.querySelector(`[data-daycard="${CSS.escape(String(d.id))}"] .daybody`); const add=body?.querySelector('.progact');
      list.forEach(x=>{const r=rowOf(x.id); if(r&&body) body.insertBefore(r,add||null);}); renumber(d.id); };
    const reorderWithUndo=async(d,list)=>{ const prev=d.workout_exercises.slice(); reorderLocal(d,list); markSaved('Guardando…');
      try{ await persistOrder(d); markSaved('Guardado ✓');
        toast('Orden cambiado','Deshacer',async()=>{ reorderLocal(d,prev); try{await persistOrder(d);markSaved('Guardado ✓');}catch(e){toast('No se ha podido deshacer.');} }); }
      catch(er){ console.error(er); reorderLocal(d,prev); markSaved(''); toast('No se ha podido guardar el orden.'); } };
    const deleteExercises=async items=>{ /* items: [{d,x}] con deshacer 10 s */
      const snaps=items.map(({d,x})=>({did:d.id,row:exSnapshot(x)}));
      items.forEach(({d,x})=>{ d.workout_exercises=d.workout_exercises.filter(y=>y.id!==x.id); rowOf(x.id)?.remove(); sel.delete(x.id); });
      [...new Set(items.map(i=>i.d.id))].forEach(renumber); paintBatch(); markSaved('Guardando…');
      try{ for(const {x} of items) await ok(sb.from('workout_exercises').delete().eq('id',x.id)); markSaved('Guardado ✓'); }
      catch(er){ console.error(er); toast('No se ha podido borrar.'); rerouteKeepScroll(); return; }
      toast(items.length===1?'Ejercicio borrado':`${items.length} ejercicios borrados`,'Deshacer',async()=>{
        try{ for(const sn of snaps) await ok(sb.from('workout_exercises').insert({...sn.row,workout_day_id:sn.did})); toast('Restaurado'); rerouteKeepScroll(); }
        catch(e){ console.error(e); toast('No se ha podido deshacer.'); } }); };
    $app.onchange=e=>{ const c=e.target.closest('[data-sel]'); if(!c)return; c.checked?sel.add(c.dataset.sel):sel.delete(c.dataset.sel); paintBatch(); };
    let dragInfo=null;
    $app.ondragstart=e=>{ const h=e.target.closest('[data-drag]'); if(!h)return; dragInfo={xid:h.dataset.drag,did:h.dataset.d};
      e.dataTransfer.effectAllowed='move'; try{e.dataTransfer.setData('text/plain',dragInfo.xid)}catch(er){} rowOf(dragInfo.xid)?.classList.add('dragging'); };
    $app.ondragover=e=>{ if(!dragInfo)return; const r=e.target.closest('[data-exrow]'); if(!r||r.dataset.day!==dragInfo.did)return;
      e.preventDefault(); $app.querySelectorAll('.droptarget').forEach(x=>x.classList.remove('droptarget')); r.classList.add('droptarget'); };
    $app.ondrop=e=>{ if(!dragInfo)return; e.preventDefault(); const r=e.target.closest('[data-exrow]'); const info=dragInfo; dragInfo=null;
      $app.querySelectorAll('.droptarget,.dragging').forEach(x=>x.classList.remove('droptarget','dragging'));
      if(!r||r.dataset.day!==info.did||r.dataset.exrow===info.xid)return;
      const d=find(info.did), list=d.workout_exercises.slice(), from=list.findIndex(x=>x.id===info.xid), to=list.findIndex(x=>x.id===r.dataset.exrow);
      if(from<0||to<0)return; const [mv]=list.splice(from,1); list.splice(to,0,mv); reorderWithUndo(d,list); };
    $app.ondragend=()=>{ dragInfo=null; $app.querySelectorAll('.droptarget,.dragging').forEach(x=>x.classList.remove('droptarget','dragging')); };
    let touchDrag=null;
    $app.onpointerdown=e=>{ if(e.pointerType!=='touch')return; const h=e.target.closest('[data-drag]'); if(!h)return;
      touchDrag={xid:h.dataset.drag,did:h.dataset.d,target:null}; rowOf(touchDrag.xid)?.classList.add('dragging'); };
    $app.onpointermove=e=>{ if(!touchDrag)return; e.preventDefault(); const el=document.elementFromPoint(e.clientX,e.clientY);
      const r=el?.closest?.('[data-exrow]'); $app.querySelectorAll('.droptarget').forEach(x=>x.classList.remove('droptarget'));
      if(r&&r.dataset.day===touchDrag.did&&r.dataset.exrow!==touchDrag.xid){ r.classList.add('droptarget'); touchDrag.target=r.dataset.exrow; } else touchDrag.target=null; };
    $app.onpointerup=()=>{ if(!touchDrag)return; const info=touchDrag; touchDrag=null;
      $app.querySelectorAll('.droptarget,.dragging').forEach(x=>x.classList.remove('droptarget','dragging'));
      if(!info.target)return; const d=find(info.did), list=d.workout_exercises.slice(),
        from=list.findIndex(x=>x.id===info.xid), to=list.findIndex(x=>x.id===info.target);
      if(from<0||to<0)return; const [mv]=list.splice(from,1); list.splice(to,0,mv); reorderWithUndo(d,list); };
    $app.onpointercancel=()=>{ touchDrag=null; $app.querySelectorAll('.droptarget,.dragging').forEach(x=>x.classList.remove('droptarget','dragging')); };
    $app.onclick = async e => {
      const doseEdit = e.target.closest('[data-doseedit]');
      if (doseEdit) { const d=find(doseEdit.dataset.d), x=exOf(doseEdit.dataset.d, doseEdit.dataset.id);
        if (d && x) openRangeEditor(d, x, doseEdit.dataset.doseedit); return; }
      const stepBtn = e.target.closest('[data-step]');
      if (stepBtn) { const [field,delta]=stepBtn.dataset.step.split(':'); const d0=find(stepBtn.dataset.d), x0=exOf(stepBtn.dataset.d,stepBtn.dataset.id);
        if(d0&&x0) applyStep(d0,x0,field,+delta); return; }
      const batchBtn = e.target.closest('[data-batch]');
      if (batchBtn) { const act=batchBtn.dataset.batch;
        const items=[...sel].map(xid2=>{const d0=days.find(dd=>dd.workout_exercises.some(x=>x.id===xid2));return d0?{d:d0,x:d0.workout_exercises.find(x=>x.id===xid2)}:null}).filter(Boolean);
        try{
          if(act==='clear'){ sel.clear(); $app.querySelectorAll('[data-sel]').forEach(c=>c.checked=false); paintBatch(); return; }
          if(!items.length) return;
          if(act==='del'){ await deleteExercises(items); return; }
          if(act==='dup'){ const byDay={}; items.forEach(({d,x})=>{(byDay[d.id]=byDay[d.id]||{d,list:[]}).list.push(x)});
            for(const {d,list} of Object.values(byDay)){ const start=Math.max(0,...d.workout_exercises.map(y=>y.exercise_order));
              await ok(sb.from('workout_exercises').insert(list.map((x,i)=>({...exSnapshot(x),workout_day_id:d.id,exercise_order:start+i+1})))); }
            toast(`Duplicados ${items.length} ejercicios`); rerouteKeepScroll(); return; }
          if(act==='dose'){ const f0=items[0].x;
            const m=modal(`<form id="batchdose"><h3>Dosis para ${items.length} ejercicios</h3><div class="g"><label class="flab">Series<input name="sets" type="number" min="1" max="12" value="${f0.sets}"></label><label class="flab">Reps desde<input name="r1" type="number" min="1" max="100" value="${f0.reps_min}"></label><label class="flab">Reps hasta<input name="r2" type="number" min="1" max="100" value="${f0.reps_max}"></label><label class="flab">RIR desde<input name="i1" type="number" min="0" max="10" value="${f0.rir_min}"></label><label class="flab">RIR hasta<input name="i2" type="number" min="0" max="10" value="${f0.rir_max}"></label></div><p class="muted">Los de tiempo solo cambian las series.</p><button>Aplicar a los ${items.length}</button></form>`);
              enhanceRangeInputs(m);
            m.querySelector('#batchdose').onsubmit=async ev=>{ ev.preventDefault(); const f=new FormData(ev.target);
              const dose={sets:Math.min(12,Math.max(1,+f.get('sets')||3)),reps_min:+f.get('r1')||8,reps_max:Math.max(+f.get('r1')||8,+f.get('r2')||12),rir_min:+f.get('i1')||0,rir_max:Math.max(+f.get('i1')||0,+f.get('i2')||0)};
              try{ for(const {x} of items){ const upd=x.track_mode==='time'?{sets:dose.sets}:dose;
                  await ok(sb.from('workout_exercises').update(upd).eq('id',x.id)); Object.assign(x,upd); paintDose(x); }
                m.remove(); sel.clear(); $app.querySelectorAll('[data-sel]').forEach(c=>c.checked=false); paintBatch(); markSaved('Guardado ✓'); toast(`Dosis aplicada a ${items.length} ejercicios`); }
              catch(er){ console.error(er); unlockForm(ev.target); toast('No se ha podido aplicar la dosis.'); } };
            return; }
          if(act==='move'){ const others=days;
            const m=modal(`<form id="batchmove"><h3>Mover ${items.length} ejercicios a…</h3><label class="flab">Día destino<select name="dst">${others.map(d0=>`<option value="${d0.id}">${esc(d0.day_name)} · ${esc(cleanTitle(d0))}</option>`).join('')}</select></label><p class="muted">Se añaden al final del día destino. Podrás deshacerlo.</p><button>Mover</button></form>`);
            m.querySelector('#batchmove').onsubmit=async ev=>{ ev.preventDefault(); const dst=find(new FormData(ev.target).get('dst')); if(!dst)return;
              const prev=items.map(({d,x})=>({did:d.id,xid:x.id,order:x.exercise_order}));
              try{ let start=Math.max(0,...dst.workout_exercises.map(y=>y.exercise_order));
                for(const {x} of items) await ok(sb.from('workout_exercises').update({workout_day_id:dst.id,exercise_order:++start}).eq('id',x.id));
                m.remove(); sel.clear(); toast(`Movidos ${items.length} a ${dst.day_name}`,'Deshacer',async()=>{
                  try{ for(const pv2 of prev) await ok(sb.from('workout_exercises').update({workout_day_id:pv2.did,exercise_order:pv2.order}).eq('id',pv2.xid));
                    toast('Movimiento deshecho'); rerouteKeepScroll(); }catch(e2){ console.error(e2); toast('No se ha podido deshacer.'); } });
                rerouteKeepScroll(); }
              catch(er){ console.error(er); unlockForm(ev.target); toast('No se han podido mover.'); } };
            return; }
        }catch(er){ console.error(er); toast('No se ha podido completar la acción.'); }
        return; }
      const b = e.target.closest('[data-a]'); if (!b) return; b.closest('details.dmenu')?.removeAttribute('open'); const { a, id: xid, d: did } = b.dataset;
      try {
        if (a === 'pdfshare' || a === 'pdfdownload') { const old=b.textContent;b.disabled=true;b.setAttribute('aria-busy','true');b.textContent='Generando PDF…'; try{await exportWeekPdf({client:{id:w.client_id,nombre:w.profiles.nombre,apellidos:w.profiles.apellidos},weekId:id,mode:a==='pdfshare'?'share':'download'})}catch(e){console.error(e);toast('No se ha podido crear el PDF. Comprueba tu conexión e inténtalo otra vez.')}finally{b.disabled=false;b.removeAttribute('aria-busy');b.textContent=old} return; }
        if (a === 'fixmon') { await ok(sb.from('workout_weeks').update({ week_start: monday(w.week_start) }).eq('id', id)); toast('Semana movida al lunes.'); route(); return; }
        if (a === 'toggleday') { const card=b.closest('[data-daycard]'), body=card?.querySelector('.daybody'); if(body){ body.hidden=!body.hidden;
            b.setAttribute('aria-expanded',String(!body.hidden)); const ch=b.querySelector('.chev2'); if(ch)ch.textContent=body.hidden?'▸':'▾'; } return; }
        if (a === 'saveweekbase') { await saveClientWeekAsTemplate(days, `Semana de ${w.profiles.nombre} · ${shortD(w.week_start)}`); return; }
        if (a === 'savepattern') { v102LsSet(patternKey(w.client_id),patternFromDays(days));
            toast(`Patrón guardado: ${days.length} día(s), solo en este móvil`); return; }
        if (a === 'applypattern') { const pat=readPattern(w.client_id); if(!pat)return toast('No hay patrón guardado.');
            const r=await applyPatternToWeek(id,days,pat);
            toast(r.madeDays?`Patrón aplicado: ${r.madeDays} día(s), ${r.madeEx} ejercicios`:'El patrón ya estaba en esta semana'); route(); return; }
        if (a === 'moveday') { const d0 = find(did); if (d0) moveDayModal({ day: d0, days, doneSet: dnSet, weekStart: w.week_start, onDone: () => route() }); return; }
        if (a === 'edday') {
          const d0 = find(did), m = modal(`<form id="ed"><h3>Editar día</h3><select name="n">${['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map(x => `<option ${x === d0.day_name ? 'selected' : ''}>${x}</option>`).join('')}</select><input name="t" value="${esc(cleanTitle(d0))}" maxlength="80" required placeholder="Título (ej. Pierna + empuje)"><label>Tipo de sesión<select name="stype"><option value="gym">Gimnasio (series, peso y reps)</option><option value="circuit" ${dayCfg(d0) ? 'selected' : ''}>Circuito guiado HIIT / movilidad</option></select></label><div class="g"><label>Si es circuito: HIIT o movilidad<select name="ckind"><option value="hiit" ${dayCfg(d0)?.kind !== 'movilidad' ? 'selected' : ''}>HIIT</option><option value="movilidad" ${dayCfg(d0)?.kind === 'movilidad' ? 'selected' : ''}>Movilidad / estiramientos</option></select></label><label>Rondas<input name="rounds" type="number" inputmode="numeric" min="1" max="12" value="${dayCfg(d0)?.rounds || 3}"></label><label>Descanso entre rondas (s)<input name="roundRest" type="number" inputmode="numeric" min="0" max="600" value="${dayCfg(d0)?.roundRest ?? 60}"></label></div><button>Guardar</button></form>`);
          m.querySelector('#ed').onsubmit = async ev => { ev.preventDefault(); const f = new FormData(ev.target); try { await ok(sb.from('workout_days').update({ day_name: f.get('n'), title: withCfg(f.get('t').trim(), f.get('stype') === 'circuit' ? { type: 'circuit', kind: f.get('ckind'), rounds: +f.get('rounds') || 1, roundRest: +f.get('roundRest') || 0 } : null) }).eq('id', did)); m.remove(); route(); } catch (er) { console.error(er); unlockForm(ev.target); toast('No se ha podido guardar.'); } };
          return;
        }
        if (a === 'dup') {
          const src = find(did);
          const [allClients, org] = await Promise.all([
            ok(sb.from('profiles').select('id,nombre,apellidos').eq('trainer_id', me.id).order('nombre')),
            loadClientOrg()]);
          const clients = orgSortClients(orgActiveClients(allClients, org, w.client_id), org);
          const m2 = modal(`<h3>Duplicar "${esc(src.day_name)} — ${esc(cleanTitle(src))}"</h3><form id="dupf">
           <label class="flab">Cliente destino<select name="dst">${clients.map(c=>`<option value="${c.id}" ${c.id===w.client_id?'selected':''}>${esc(c.nombre+' '+c.apellidos)}${c.id===w.client_id?' (este cliente)':''}</option>`).join('')}</select></label>
           <label class="flab">Semana destino (lunes)<input name="start" type="date" required value="${String(w.week_start).slice(0,10)}"></label>
           <label class="flab">Día<select name="n">${['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'].map(x2=>`<option ${x2===src.day_name?'selected':''}>${x2}</option>`).join('')}</select></label>
           <p class="muted">Si esa semana no existe en el cliente destino, se crea. No se pisa ningún día existente.</p>
           <button>Duplicar día</button></form>`);
          m2.querySelector('#dupf').onsubmit = async ev => {
            ev.preventDefault(); const f=new FormData(ev.target), dst=f.get('dst'), start=monday(f.get('start')), dn2=f.get('n');
            try {
              let tw = (await ok(sb.from('workout_weeks').select('id,week_number,workout_days(id,day_name,day_order)').eq('client_id',dst))).find(x=>String(x.week_start||'').slice(0,10)===start);
              // week_start may not be in select above in some mocks; refetch full if needed
              if (!tw) { const all = await ok(sb.from('workout_weeks').select('id,week_number,week_start,workout_days(id,day_name,day_order)').eq('client_id',dst)); tw = all.find(x=>String(x.week_start).slice(0,10)===start);
                if (!tw) tw = await ok(sb.from('workout_weeks').insert({client_id:dst,week_number:Math.max(0,...all.map(x=>x.week_number))+1,week_start:start}).select().single()); }
              const existing = tw.workout_days||[];
              if (existing.some(x=>x.day_name===dn2) && !confirm('Ya hay un día de '+dn2+' en esa semana destino. ¿Crear otro igualmente?')) { unlockForm(ev.target); return; }
              const nd = await ok(sb.from('workout_days').insert({ week_id: tw.id, day_name: dn2, title: src.title, day_order: Math.max(0,...existing.map(x=>x.day_order||0))+1 }).select().single());
              if (src.workout_exercises.length) await ok(sb.from('workout_exercises').insert(src.workout_exercises.map(x2=>({workout_day_id:nd.id,exercise_id:x2.exercise_id,exercise_order:x2.exercise_order,sets:x2.sets,reps_min:x2.reps_min,reps_max:x2.reps_max,rir_min:x2.rir_min,rir_max:x2.rir_max,trainer_notes:x2.trainer_notes,track_mode:x2.track_mode,duration_target:x2.duration_target,variant:x2.variant,target_weight:x2.target_weight??null}))));
              m2.remove(); toast('Día duplicado'); if (tw.id===id) route(); else location.hash='#/w/'+tw.id;
            } catch(er){ console.error(er); unlockForm(ev.target); toast('No se ha podido duplicar el día.'); }
          };
          return;
        }
        if (a === 'tpl') { const nm = prompt('Nombre de la sesión base (ej. Pierna A)'); if (nm && nm.trim()) { await ok(sb.rpc('save_day_as_template', { p_day: did, p_name: withCfg(nm.trim(), effectiveCfg(find(did), find(did).workout_exercises)) })); toast('Sesión base guardada'); } return; }
        if (a === 'lv') {
          const names=['Lunes','Martes','Miércoles','Jueves','Viernes'];
          const m=modal(`<form id="lvf"><h3>Programar Lunes-Viernes</h3><p class="muted">Rellena solo los días que entrena. Si eliges una sesión base, se copia; si no, se crea el día con ese título. Los días que ya existen no se pisan.</p>${names.map((n,i)=>{const exd=days.find(d=>d.day_name===n);return `<div class="lvrow"><b>${n}</b>${exd?`<span class="muted">Ya creado: ${esc(cleanTitle(exd))}</span>`:`<input name="t${i}" maxlength="80" placeholder="Título, ej. Pierna"><select name="b${i}"><option value="">Sin base</option>${tpls.map(t=>`<option value="${t.id}">Base: ${esc(cleanTitle(t))}${tplCfg(t)||isHiitTitle(t.name)?' · Circuito':''}</option>`).join('')}</select>`}</div>`}).join('')}<button>Crear días</button></form>`);
          m.querySelector('#lvf').onsubmit=async ev=>{ev.preventDefault();const f=new FormData(ev.target);let made=0;try{for(let i=0;i<5;i++){if(days.some(d=>d.day_name===names[i]))continue;const base=f.get('b'+i),title=String(f.get('t'+i)||'').trim();if(!base&&!title)continue;if(base)await ok(sb.rpc('add_day_from_template',{p_week:id,p_template:base,p_day_name:names[i]}));else await ok(sb.from('workout_days').insert({week_id:id,day_name:names[i],title,day_order:Math.max(0,...days.map(x=>x.day_order))+made+1}));made++}m.remove();toast(made?`Creados ${made} día(s)`:'No había días nuevos que crear');route()}catch(er){console.error(er);unlockForm(ev.target);toast(made?`Se crearon ${made} día(s) y luego hubo un error. Revisa la semana.`:'No se han podido crear los días.')}};
          return;
        }
        if (a === 'loadbase') { const d0=find(did); if (!d0) return;
          if (dnSet.has(d0.id)) { toast('Esa sesión ya está completada: su día queda como historial y no se cambia.'); return; }
          return loadBaseIntoDayModal({ contextLabel: `${d0.day_name} · ${cleanTitle(d0)}`, currentCount: d0.workout_exercises.length,
            onLoad: (full, mode) => loadBaseIntoClientDay(d0, full, mode) }); }
        if (a === 'addexmany') { const d0=find(did);
          manyModal(lib,d0.workout_exercises.map(x=>x.exercise_id),`${d0.day_name} · ${cleanTitle(d0)}`,async(ids,dose)=>{
            const start=Math.max(0,...d0.workout_exercises.map(y=>y.exercise_order));
            await ok(sb.from('workout_exercises').insert(ids.map((eid,i)=>({workout_day_id:d0.id,exercise_id:eid,exercise_order:start+i+1,sets:dose.sets,track_mode:'reps',reps_min:dose.r1,reps_max:dose.r2,rir_min:dose.i1,rir_max:dose.i2,trainer_notes:' [[VM-REST:90]]'}))));});
          return; }
        if (a === 'addday') return dayForm();
        if (a === 'delday') { const msg = dnSet.has(xid) ? 'Este día tiene una sesión registrada por el cliente y se borrará con él para siempre. ¿Eliminar igualmente?' : '¿Eliminar este día y sus ejercicios?'; if (confirm(msg)) { await ok(sb.from('workout_days').delete().eq('id', xid)); route(); } return; }
        if (a === 'addex') { const d0 = find(did); return exModal(lib, null, r => ok(sb.from('workout_exercises').insert({ ...r, workout_day_id: d0.id, exercise_order: Math.max(0, ...d0.workout_exercises.map(y => y.exercise_order)) + 1 }))); }
        if (a === 'ed') { const xx = find(did).workout_exercises.find(x => x.id === xid); return exModal(lib, xx, r => ok(sb.from('workout_exercises').update(r).eq('id', xx.id))); }
        if (a === 'del') { const d0=find(did), x0=exOf(did,xid); if(d0&&x0) await deleteExercises([{d:d0,x:x0}]); return; }
        if (a === 'dayup' || a === 'daydn') {
          const i = days.findIndex(x => x.id === did), j = a === 'dayup' ? i - 1 : i + 1; if (j < 0 || j >= days.length) return;
          const o = days.slice(); [o[i], o[j]] = [o[j], o[i]];
          await Promise.all(o.map((x, k) => x.day_order === k + 1 ? null : ok(sb.from('workout_days').update({ day_order: k + 1 }).eq('id', x.id)))); route(); return;
        }
        if (a === 'up' || a === 'dn') { const d0=find(did), l=d0.workout_exercises.slice(),
            i=l.findIndex(x=>x.id===xid), j=a==='up'?i-1:i+1; if(j<0||j>=l.length)return;
          [l[i],l[j]]=[l[j],l[i]]; reorderLocal(d0,l); markSaved('Guardando…');
          try{ await persistOrder(d0); markSaved('Guardado ✓'); }
          catch(er){ console.error(er); toast('No se ha podido guardar el orden.'); rerouteKeepScroll(); } return; }
      } catch (er) { console.error(er); toast('No se ha podido completar la acción.'); }
    };
    function dayForm() {
      const m = modal(`<form id="df"><h3>Nuevo día</h3><select name="n">${['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map(x => `<option>${x}</option>`).join('')}</select><select name="tp"><option value="">Sesión vacía</option>${tpls.map(t => `<option value="${t.id}">Sesión base: ${esc(cleanTitle(t))}${tplCfg(t)||isHiitTitle(t.name)?' · Circuito guiado':''}</option>`).join('')}</select><input name="t" placeholder="Título (solo si es vacía)" maxlength="80"><label>Tipo de sesión<select name="stype"><option value="gym">Gimnasio (series, peso y reps)</option><option value="circuit" ${dayCfg(null) ? 'selected' : ''}>Circuito guiado HIIT / movilidad</option></select></label><div class="g"><label>Si es circuito: HIIT o movilidad<select name="ckind"><option value="hiit" ${dayCfg(null)?.kind !== 'movilidad' ? 'selected' : ''}>HIIT</option><option value="movilidad" ${dayCfg(null)?.kind === 'movilidad' ? 'selected' : ''}>Movilidad / estiramientos</option></select></label><label>Rondas<input name="rounds" type="number" inputmode="numeric" min="1" max="12" value="${dayCfg(null)?.rounds || 3}"></label><label>Descanso entre rondas (s)<input name="roundRest" type="number" inputmode="numeric" min="0" max="600" value="${dayCfg(null)?.roundRest ?? 60}"></label></div><button>Crear</button></form>`);
      m.querySelector('#df').onsubmit = async ev => {
        ev.preventDefault(); const f = new FormData(ev.target), tp = f.get('tp'), t = f.get('t').trim();
        if (!tp && !t) { unlockForm(ev.target); return toast('Escribe un título o elige una sesión base.'); } if (days.some(x => x.day_name === f.get('n')) && !confirm('Ya hay un día de ' + f.get('n') + ' en esta semana. ¿Crear otro igualmente?')) { unlockForm(ev.target); return; }
        try {
          if (tp) await ok(sb.rpc('add_day_from_template', { p_week: id, p_template: tp, p_day_name: f.get('n') }));
          else await ok(sb.from('workout_days').insert({ week_id: id, day_name: f.get('n'), title: withCfg(t, f.get('stype') === 'circuit' ? { type: 'circuit', kind: f.get('ckind'), rounds: +f.get('rounds') || 1, roundRest: +f.get('roundRest') || 0 } : null), day_order: Math.max(0, ...days.map(x => x.day_order)) + 1 }));
          m.remove(); route();
        } catch (er) { console.error(er); unlockForm(ev.target); toast('No se ha podido crear el día.'); }
      };
    }
  },
  async pagos(h) {
    const month=/^\d{4}-(0[1-9]|1[0-2])$/.test(h&&h[1]||'')?h[1]:today().slice(0,7), first=month+'-01';
    const [clAll,org]=await Promise.all([ok(sb.from('profiles').select('id,nombre,apellidos,client_color,client_emoji').eq('trainer_id',me.id).order('nombre')),loadClientOrg()]);
    const cl=orgSortClients(orgActiveClients(clAll,org),org), archivedCount=clAll.length-cl.length;
    const {fee,payRows:allPayRows,payServer:server}=await loadFeeState(clAll,org);
    const rows=allPayRows.filter(r=>feeMonthFirst(r.month)===first&&cl.some(c=>c.id===r.client_id));
    const byId=Object.fromEntries(rows.map(r=>[r.client_id,r])), eur=v=>(+v||0).toLocaleString('es-ES',{style:'currency',currency:'EUR'});
    const monthName=new Date(first+'T12:00:00').toLocaleDateString('es-ES',{month:'long',year:'numeric'});
    const payRows=cl.map(c=>{
      const cfg=feeConfigOf(fee,c.id), r=feeEffectiveRow(cfg,byId[c.id]||null,first)||{};
      const e=(+r.expected_cents||0)/100,pd=(+r.paid_cents||0)/100;
      const st=e?payStatus(e,pd,r.due_date,today()):'Sin importe';
      const sum=feePendingSummary(cfg,allPayRows.filter(x=>x.client_id===c.id),today(),false);
      const reported=!!(r.client_reported_at&&feePendingCents(r)>0);
      return{c,cfg,r,e,pd,st,sum,reported};
    }).sort((a,b)=>(b.reported-a.reported)||({'Vencido':0,'Parcial':1,'Pendiente':2,'Sin importe':3,'Pagado':4}[a.st]-{'Vencido':0,'Parcial':1,'Pendiente':2,'Sin importe':3,'Pagado':4}[b.st]));
    const exp=payRows.reduce((a,x)=>a+x.e,0), paid=payRows.reduce((a,x)=>a+x.pd,0);
    const nPaid=payRows.filter(x=>x.st==='Pagado').length,nPart=payRows.filter(x=>x.pd>0&&x.pd<x.e).length,nDue=payRows.filter(x=>x.pd===0&&['Vencido','Pendiente'].includes(x.st)).length,nReported=payRows.filter(x=>x.reported).length,pctPaid=exp?Math.min(100,Math.round(paid/exp*100)):0;
    const feeLine=x=>`<div class="payfee"><span>${esc(feeConfigSummary(x.cfg,today(),false,allPayRows.filter(r=>r.client_id===x.c.id)))}</span><button type="button" class="ghost sm" data-feeconfig="${x.c.id}">${x.cfg?'Configurar cuota':'+ Cuota mensual'}</button></div>`;
    html(`<h2>Pagos</h2><p class="muted">Solo lo ves tú. La cuota mensual se genera sola; cada cliente solo ve su aviso si lo activas.${archivedCount?` ${archivedCount} archivado${archivedCount===1?'':'s'} fuera de esta lista.`:''}</p>
     ${fee.server?'':'<div class="card queuewarn">La cuota se guarda solo en este móvil por ahora. El aviso todavía no llega al cliente hasta activar la actualización del servidor.</div>'}
     ${server?'':'<div class="card queuewarn">Por ahora, Pagos se guarda solo en este móvil.</div>'}
     <div class="paymonth"><button class="ghost" id="pmprev">‹ Anterior</button><b>${esc(monthName)}</b><button class="ghost" id="pmnext">Siguiente ›</button></div>
     ${secHead('Resumen del mes','Esperado, pagado y lo que falta.')}
     <div class="card paysummary"><div class="paytiles"><div><small>Esperado</small><b>${eur(exp)}</b></div><div><small>Pagado</small><b>${eur(paid)}</b></div><div><small>Falta</small><b>${eur(Math.max(0,exp-paid))}</b></div></div><div class="paybar" role="progressbar" aria-valuenow="${pctPaid}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pctPaid}%"></i></div><p class="muted">${pctPaid}% cobrado · ${nPaid} pagado${nPaid===1?'':'s'} · ${nPart} parcial${nPart===1?'':'es'} · ${nDue} por pagar${nReported?` · ${nReported} por confirmar`:''}</p></div>
     ${secHead('Por cliente','Primero quien dice que ha pagado o falta por pagar.')}
     <div class="paylist">${payRows.map(x=>{const{c,r,e,pd,st}=x;return `<div class="card paycard"><div class="payhead"><b>${esc(displayName(c))}</b><span class="tag ${x.reported?'pay-por-confirmar':'pay-'+st.toLowerCase().replace(' ','-')}">${x.reported?'Por confirmar':st}</span></div>${x.reported?`<p class="feereported">✓ Dice que ha pagado · pendiente de confirmar${r.client_reported_at?' · '+fd(r.client_reported_at):''}</p>`:''}${e?`<div class="payamounts"><span><small>Esperado</small><b>${eur(e)}</b></span><span><small>Pagado</small><b>${eur(pd)}</b></span><span><small>Falta</small><b>${eur(Math.max(0,e-pd))}</b></span></div><p class="muted paymeta">${r.due_date?'Vence '+fd(r.due_date+'T12:00:00'):''}${r.paid_at?' · Último pago '+fd(r.paid_at+'T12:00:00'):''}${r.method?' · '+esc(r.method):''}${r.note?'<br>'+esc(r.note):''}</p>`:'<p class="muted">Aún sin importe para este mes.</p>'}${x.sum&&feeMonthFirst(x.sum.oldest.month)!==first?`<p class="muted paymeta">Cuota más antigua pendiente: ${esc(feeMonthName(x.sum.oldest.month).toLowerCase())} · ${eur(feePendingCents(x.sum.oldest)/100)}${x.sum.count>1?` · ${x.sum.count} cuotas en total`:''}</p>`:''}${feeLine(x)}<div class="progact"><button data-pay="${c.id}">${x.reported?'Confirmar pago':'Registrar pago'}</button><button class="ghost" data-payedit="${c.id}">Importe / vencimiento</button></div></div>`}).join('')||'<div class="card empty"><b>Aún no tienes clientes</b>Cuando tengas clientes aparecerán aquí.</div>'}</div>`);
    const shift=n=>{const d=new Date(first+'T12:00:00');d.setMonth(d.getMonth()+n);location.hash='#/pagos/'+d.toLocaleDateString('sv-SE').slice(0,7)};
    document.getElementById('pmprev').onclick=()=>shift(-1);document.getElementById('pmnext').onclick=()=>shift(1);
    const saveRow=async row=>{
      const clean={...row};
      if(!fee.server){delete clean.fee_config_id;delete clean.client_reported_at;}
      if(server){
        const ex=byId[row.client_id];
        if(ex?.id)await ok(sb.from('trainer_payments').update(clean).eq('id',ex.id));
        else await ok(sb.from('trainer_payments').insert({trainer_id:me.id,month:first,...clean}));
      }else{
        let all=feeLocalPayments();
        const ex=all.find(r=>r.client_id===row.client_id&&feeMonthFirst(r.month)===first);
        all=all.filter(r=>!(r.client_id===row.client_id&&feeMonthFirst(r.month)===first));
        all.push({...(ex||{}),month:first,...row});
        writeFeeLocalPayments(all);
      }
    };
    $app.onclick=e=>{
      const feeBtn=e.target.closest('[data-feeconfig]');
      if(feeBtn){const c=cl.find(x=>x.id===feeBtn.dataset.feeconfig);if(c)feeConfigModal(fee,c,org,()=>route());return;}
      const b=e.target.closest('[data-pay],[data-payedit]');if(!b)return;
      const cid=b.dataset.pay||b.dataset.payedit,c=cl.find(x=>x.id===cid),x=payRows.find(v=>v.c.id===cid),r=x?.r||{},cfg=x?.cfg||null;
      if(b.dataset.pay){
        const rest=r.expected_cents&&r.expected_cents>(r.paid_cents||0)?(r.expected_cents-(r.paid_cents||0))/100:'';
        const m=modal(`<form id="payf"><h3>${r.client_reported_at?'Confirmar pago':'Registrar pago'}</h3><p class="muted">${esc(displayName(c))} · ${esc(monthName)}${r.client_reported_at?' · Dice que ha pagado, pendiente de tu confirmación.':''}</p><label class="flab">Importe pagado (€)<input name="amt" type="number" step="0.01" min="0.01" required value="${rest}" placeholder="${r.expected_cents&&r.expected_cents<=(r.paid_cents||0)?'Ya está pagado; escribe solo si es un extra':'Importe'}"></label><label class="flab">Fecha<input name="date" type="date" required value="${today()}"></label><label class="flab">Método<select name="method">${['Bizum','Transferencia','Efectivo','Tarjeta','Otro'].map(v=>`<option ${r.method===v?'selected':''}>${v}</option>`).join('')}</select></label><label class="flab">Nota privada (opcional)<input name="note" maxlength="120" value="${esc(r.note||'')}"></label><button>Guardar pago</button></form>`);
        m.querySelector('#payf').onsubmit=async ev=>{
          ev.preventDefault();const f=new FormData(ev.target),amt=Math.round(+f.get('amt')*100);
          try{
            await saveRow({client_id:cid,expected_cents:r.expected_cents||amt,paid_cents:(r.paid_cents||0)+amt,due_date:r.due_date||null,paid_at:f.get('date'),method:f.get('method'),note:f.get('note').trim()||null,fee_config_id:r.fee_config_id||null,client_reported_at:null});
            m.remove();
            const left=Math.max(0,(r.expected_cents||amt)-((r.paid_cents||0)+amt));
            toast(left?`Pago parcial registrado; quedan ${eur(left/100)}`:'Pago confirmado');
            route();
          }catch(er){console.error(er);unlockForm(ev.target);toast('No se ha podido guardar el pago.')}
        };
        return;
      }
      const m=modal(`<form id="payf"><h3>Importe del mes</h3><p class="muted">${esc(displayName(c))} · ${esc(monthName)}. Si lo cambias a mano, este mes ya no lo pisa la cuota mensual.</p><label class="flab">Importe esperado (€)<input name="exp" type="number" step="0.01" min="0" required value="${r.expected_cents?r.expected_cents/100:(cfg?cfg.amount_cents/100:'')}"></label><label class="flab">Fecha límite<input name="due" type="date" value="${r.due_date||first}"></label><label class="flab">Ya pagado (€)<input name="paid" type="number" step="0.01" min="0" value="${(r.paid_cents||0)/100}"></label><label class="flab">Nota privada (opcional)<input name="note" maxlength="120" value="${esc(r.note||'')}"></label><button>Guardar</button></form>`);
      m.querySelector('#payf').onsubmit=async ev=>{
        ev.preventDefault();const f=new FormData(ev.target);
        const expected=Math.round(+f.get('exp')*100),paidCents=Math.round((+f.get('paid')||0)*100);
        try{
          await saveRow({client_id:cid,expected_cents:expected,paid_cents:paidCents,due_date:f.get('due')||null,paid_at:r.paid_at||null,method:r.method||null,note:f.get('note').trim()||null,fee_config_id:null,client_reported_at:(paidCents!==(r.paid_cents||0)||paidCents>=expected)?null:(r.client_reported_at||null)});
          m.remove();toast('Guardado');route();
        }catch(er){console.error(er);unlockForm(ev.target);toast('No se ha podido guardar.')}
      };
    };
  },
  async seg(h) {
    const cid = h && h[1];
    const avatarOf = c => `<div class="av ${cid ? '' : 'sm'}" ${c.client_color ? `style="background:${CLIENT_TAGS[c.client_color] || '#cbd5e1'}"` : ''}>${c.client_emoji ? esc(c.client_emoji) : esc(((c.nombre[0] || '') + (c.apellidos[0] || '')).toUpperCase())}</div>`;
    if (!cid) {
      /* v103 · «Hoy» sustituye a Seguimiento en la barra (misma ruta #/seg):
         una pantalla accionable; el detalle por cliente sigue en #/seg/<id>. */
      const wkMon = monday(today()), wkEnd = dAdd(wkMon, 6), prevMon = dAdd(wkMon, -7), prevEnd = dAdd(wkMon, -1), nextMon = dAdd(wkMon, 7);
      const safe = async (p, d) => { try { return await p; } catch (e) { console.error(e); return d; } };
      const [clAll, ses, wsAll, logs, cks, org] = await Promise.all([
        ok(sb.from('profiles').select('id,nombre,apellidos,client_color,client_emoji,contact_phone').eq('trainer_id', me.id).order('nombre')),
        allRows(() => sb.from('workout_sessions').select('id,client_id,workout_day_id,completed_at,rpe,observations,workout_days(day_name,title)').eq('completed', true).order('completed_at', { ascending: false })),
        ok(sb.from('workout_weeks').select('id,client_id,week_number,week_start,workout_days(id,day_name,title,day_order)')),
        allRows(() => sb.from('set_logs').select('weight,reps,variant,workout_exercises(exercise_id,exercises(name)),workout_sessions!inner(client_id,completed,started_at)').eq('workout_sessions.completed', true)),
        fetchAllCheckins(), loadClientOrg()]);
      chronoWeeks(wsAll);
      const cl = orgActiveClients(clAll, org);
      const manualPhones = {};
      const tcp = await safe(ok(sb.from('trainer_client_profiles').select('client_id,phone_manual').eq('trainer_id', me.id)), null);
      if (tcp) tcp.forEach(r => { if (r.phone_manual) manualPhones[r.client_id] = r.phone_manual; });
      else cl.forEach(c => { const f = readClientFileLocal(c.id); if (f.phone_manual) manualPhones[c.id] = f.phone_manual; });
      const phoneOf = c => phoneIntl(c.contact_phone || manualPhones[c.id] || '');
      const waBtn = c => phoneOf(c) ? `<a class="btn sm hoywa" target="_blank" rel="noopener" href="https://wa.me/${phoneOf(c)}" aria-label="WhatsApp a ${esc(displayName(c))}">${WA_IC}WhatsApp</a>` : '';
      const { fee, payRows } = await loadFeeState(clAll, org);
      /* Comentarios sin responder: session_comments si existe; si no (o además,
         para comentarios antiguos), marcadores VM-CMT frente a VM-REPLY. */
      const sesById = Object.fromEntries(ses.map(x => [x.id, x]));
      const clientById = Object.fromEntries(cl.map(c => [c.id, c]));
      const unanswered = [];
      const cmtRows = await safe(ok(sb.from('session_comments').select('*').order('created_at', { ascending: false }).limit(300)), null);
      const trainerRepliedSes = new Set();
      if (cmtRows && cmtRows.length) {
        const bySes = {};
        cmtRows.forEach(r => { (bySes[r.session_id] ??= []).push(r); if (r.author_role === 'TRAINER') trainerRepliedSes.add(r.session_id); });
        Object.entries(bySes).forEach(([sid, list]) => {
          const lastClient = list.find(r => r.author_role === 'CLIENT');
          const lastTrainer = list.find(r => r.author_role === 'TRAINER');
          if (lastClient && (!lastTrainer || String(lastClient.created_at) > String(lastTrainer.created_at))) {
            const c = clientById[lastClient.client_id] || clientById[sesById[sid]?.client_id];
            if (c) unanswered.push({ c, sid, body: lastClient.body, when: lastClient.created_at });
          }
        });
      }
      const replyAnchors = {}; /* sid -> Set(anchor) */
      const addReplies = text => v74ParseReplies(text).forEach(r => { (replyAnchors[r.session_id] ??= new Set()).add(r.workout_exercise_id || '-'); });
      wsAll.forEach(w => (w.workout_days || []).forEach(d => addReplies(d.title)));
      const replyEx = await safe(ok(sb.from('workout_exercises').select('id,trainer_notes').like('trainer_notes', '%VM-REPLY%')), []);
      (replyEx || []).forEach(x => addReplies(x.trainer_notes));
      ses.forEach(x => {
        if (trainerRepliedSes.has(x.id) || unanswered.some(u => u.sid === x.id)) return;
        const pending = v74ParseComments(x.observations).filter(cm => !(replyAnchors[x.id] && replyAnchors[x.id].has(cm.workout_exercise_id || '-')));
        const c = clientById[x.client_id];
        if (pending.length && c) unanswered.push({ c, sid: x.id, body: pending[pending.length - 1].body, when: pending[pending.length - 1].created_at || x.completed_at });
      });
      unanswered.sort((a, b) => String(b.when) < String(a.when) ? -1 : 1);
      const MOLESTIA_RE = /molest|dolor|duele|pinch|lesi|tirante|inflam|contractur/i;
      const last = {}; ses.forEach(x => { last[x.client_id] ??= x.completed_at; });
      const hoyRows = [], perdidaRows = [], molestiaRows = [], pagoRows = [], semanaRows = [];
      const rows = cl.map(c => {
        const my = ses.filter(x => x.client_id === c.id);
        const cws = wsAll.filter(w => w.client_id === c.id);
        const wk = cws.find(w => String(w.week_start).slice(0, 10) <= today() && today() <= dAdd(String(w.week_start).slice(0, 10), 6));
        const cp = v74Compliance(wk, my, today());
        const myLogs = logs.filter(l => l.workout_sessions.client_id === c.id).map(l => ({ d: dOf(l.workout_sessions.started_at), w: +l.weight || 0, r: l.reps || 0, type: parseVariant(l.variant).type, exercise_id: l.workout_exercises.exercise_id, name: l.workout_exercises.exercises?.name || '' }));
        const vol = myLogs.filter(l => l.d >= wkMon && l.d <= wkEnd && l.type !== 'calentamiento').reduce((a, l) => a + l.w * l.r, 0);
        const prs = v74PrsInWeek(myLogs, wkMon);
        const ck = cks.find(x => x.client_id === c.id && x.week_start === wkMon);
        const molestias = [ck && ck.discomfort && ck.discomfort !== 'Sin molestias' ? `molestias: ${ck.discomfort}${ck.note ? ' · ' + ck.note : ''}` : '',
          ...my.filter(x => dOf(x.completed_at) >= wkMon && MOLESTIA_RE.test(v74StripComments(x.observations))).map(x => v74StripComments(x.observations))].filter(Boolean);
        /* Hoy: día programado para hoy en su semana actual */
        if (wk) {
          const dayToday = (wk.workout_days || []).find(d => v74DayDate(wk.week_start, d.day_name) === today());
          if (dayToday) {
            const doneSes = my.find(x => x.workout_day_id === dayToday.id);
            hoyRows.push({ c, wk, day: dayToday, doneSes });
          }
          const missedDays = (wk.workout_days || []).filter(d => v74DayDate(wk.week_start, d.day_name) < today() && !my.some(x => x.workout_day_id === d.id));
          if (missedDays.length) perdidaRows.push({ c, wk, days: missedDays });
        }
        if (ck && ck.discomfort && ck.discomfort !== 'Sin molestias') molestiaRows.push({ c, txt: ck.discomfort + (ck.note ? ' · ' + ck.note : ''), sub: 'Check-in de esta semana', href: '#/seg/' + c.id, act: 'Ver cliente' });
        my.filter(x => dOf(x.completed_at) >= wkMon && MOLESTIA_RE.test(v74StripComments(x.observations)))
          .forEach(x => molestiaRows.push({ c, txt: v74StripComments(x.observations), sub: 'Sesión del ' + fd(x.completed_at), href: '#/ver/' + x.id, act: 'Ver sesión' }));
        const feeSum = feePendingSummary(feeConfigOf(fee, c.id), payRows.filter(r => r.client_id === c.id), today(), false);
        if (feeSum) pagoRows.push({
          c, falta: feePendingCents(feeSum.oldest) / 100, due: feeSum.oldest.due_date,
          month: feeMonthFirst(feeSum.oldest.month), reported: feeSum.reported, count: feeSum.count
        });
        if (!wk) semanaRows.push({ c, kind: 'actual' });
        else if (!cws.some(w => String(w.week_start).slice(0, 10) === nextMon)) semanaRows.push({ c, kind: 'siguiente', wk });
        return { c, wk, cp, vol, prs, ck, molestias };
      });
      const inRange = (d, a, b) => d >= a && d <= b;
      const clientIds = new Set(cl.map(c => c.id));
      const sesRange = (a, b) => ses.filter(x => clientIds.has(x.client_id) && inRange(dOf(x.completed_at), a, b));
      const volRange = (a, b) => logs.filter(l => clientIds.has(l.workout_sessions.client_id) && inRange(dOf(l.workout_sessions.started_at), a, b) && parseVariant(l.variant).type !== 'calentamiento').reduce((s2, l) => s2 + (+l.weight || 0) * (+l.reps || 0), 0);
      const rpeRange = (a, b) => { const l = sesRange(a, b).map(x => x.rpe).filter(Boolean); return l.length ? Math.round(l.reduce((s2, v) => s2 + v, 0) / l.length * 10) / 10 : null; };
      const curSes = sesRange(wkMon, wkEnd).length, prevSes = sesRange(prevMon, prevEnd).length;
      const curVol = volRange(wkMon, wkEnd), prevVol = volRange(prevMon, prevEnd);
      const curRpe = rpeRange(wkMon, wkEnd), prevRpe = rpeRange(prevMon, prevEnd);
      const delta = (cur, prev, fmt) => prev === null || prev === undefined || !prev ? 'sin datos la anterior' : Math.abs(cur - prev) < 0.05 ? `igual que la anterior (${fmt(prev)})` : `${cur > prev ? '↑' : '↓'} ${fmt(Math.abs(cur - prev))} vs anterior (${fmt(prev)})`;
      const hoyPend = hoyRows.filter(r => !r.doneSes).length;
      const pendingTotal = hoyPend + perdidaRows.length + unanswered.length + molestiaRows.length + pagoRows.length + semanaRows.length;
      const hoyRow = (c, badge, main, sub, acts) => `<div class="card hoyrow"><div class="hoyrow-main">${avatarOf(c)}<div class="hoyrow-txt"><b>${esc(displayName(c))}</b>${badge ? `<span class="hoybadge ${badge.cls}">${esc(badge.t)}</span>` : ''}<small>${esc(main)}</small>${sub ? `<small class="hoysub">“${esc(sub)}”</small>` : ''}</div></div><div class="hoyacts">${acts}</div></div>`;
      const section = (title, sub, items) => items.length ? `${secHead(title, sub)}<div class="hoylist">${items.join('')}</div>` : '';
      const attn = r => (r.molestias.length ? 0 : r.cp.missed ? 1 : !r.wk ? 2 : !r.ck ? 3 : 4);
      rows.sort((a, b) => attn(a) - attn(b));
      html(`<h2>Hoy</h2><p class="muted hoydate">${esc(dn(today()).replace(/^./, ch => ch.toUpperCase()))} ${fd(today() + 'T12:00:00')} · Lo que necesita tu toque, en un vistazo.</p>
       ${pendingTotal === 0 ? `<div class="card hoyempty"><b>✅ Todo hecho por hoy</b><p class="muted">Sin sesiones pendientes, comentarios, molestias, pagos por confirmar o vencidos ni semanas por programar. Buen trabajo.</p></div>` : ''}
       ${secHead('Entrena hoy', hoyRows.length ? `${hoyRows.length - hoyPend} hecha${hoyRows.length - hoyPend === 1 ? '' : 's'} · ${hoyPend} pendiente${hoyPend === 1 ? '' : 's'}` : 'Nadie tiene sesión programada para hoy.')}
       ${hoyRows.length ? `<div class="hoylist">${hoyRows.map(r => hoyRow(r.c,
          r.doneSes ? { t: '✓ Hecha', cls: 'ok' } : { t: 'Pendiente', cls: 'pend' },
          `${r.day.day_name} · ${cleanTitle(r.day)}`, '',
          r.doneSes ? `<a class="btn sm ghost" href="#/ver/${r.doneSes.id}">Ver sesión</a>`
            : `<a class="btn sm" href="#/w/${r.wk.id}">Programar</a>${waBtn(r.c)}`)).join('')}</div>` : ''}
       ${section('💬 Comentarios sin responder', 'Responde desde la sesión; el cliente lo verá ahí.', unanswered.map(u => hoyRow(u.c, null,
          'Sesión del ' + fd(u.when || today()), u.body,
          `<a class="btn sm" href="#/ver/${u.sid}">Responder</a>${waBtn(u.c)}`)))}
       ${section('⚠ Molestias', 'De check-ins y observaciones de esta semana.', molestiaRows.map(r => hoyRow(r.c, null, r.sub, r.txt,
          `<a class="btn sm ghost" href="${r.href}">${esc(r.act)}</a>${waBtn(r.c)}`)))}
       ${section('Sesiones perdidas', 'Programadas esta semana y no hechas.', perdidaRows.map(r => hoyRow(r.c, { t: r.days.length + (r.days.length === 1 ? ' perdida' : ' perdidas'), cls: 'bad' },
          r.days.map(d => `${d.day_name} · ${cleanTitle(d)}`).join('  ·  '), '',
          `<a class="btn sm ghost" href="#/w/${r.wk.id}">Ver semana</a>${waBtn(r.c)}`)))}
       ${section('Pagos', 'Cuotas vencidas, que vencen hoy o pendientes de confirmar.', pagoRows.map(r => hoyRow(r.c,
          r.reported ? { t: 'Por confirmar', cls: 'pend' } : r.due < today() ? { t: 'Vencido', cls: 'bad' } : { t: 'Vence hoy', cls: 'pend' },
          r.reported ? `Dice que ha pagado · pendiente de confirmar (${eurFmt(r.falta)})`
            : `Faltan ${eurFmt(r.falta)}${r.count > 1 ? ` · ${r.count} cuotas` : ''}${r.due ? (r.due < today() ? ' · vencía el ' : ' · vence el ') + fd(r.due + 'T12:00:00') : ''}`, '',
          `<a class="btn sm" href="#/pagos/${r.month.slice(0,7)}">${r.reported ? 'Confirmar' : 'Ver pago'}</a>${waBtn(r.c)}`)))}
       ${section('Semanas que faltan', 'Para que nadie se quede sin entreno.', semanaRows.map(r => hoyRow(r.c,
          r.kind === 'actual' ? { t: 'Sin semana actual', cls: 'bad' } : { t: 'Sin semana que viene', cls: 'pend' },
          r.kind === 'actual' ? 'No tiene semana programada esta semana.' : 'La semana actual está; falta la del lunes que viene.', '',
          r.kind === 'actual' ? `<a class="btn sm" href="#/c/${r.c.id}/prog">Programar</a>`
            : `<button type="button" class="sm" data-copyweek="${r.wk.id}">Copiar al lunes</button><a class="btn sm ghost" href="#/c/${r.c.id}/prog">Programar</a>`)))}
       ${secHead('Resumen de la semana', fdMes(wkMon) + ' – ' + fdMes(wkEnd) + ', comparado con la anterior.')}
       <div class="segtiles hoytiles">
        <div class="tile"><small>Sesiones hechas</small><b>${curSes}</b><small>${esc(delta(curSes, prevSes, v => v))}</small></div>
        <div class="tile"><small>Volumen</small><b>${Math.round(curVol).toLocaleString('es-ES')} kg</b><small>${esc(delta(Math.round(curVol), Math.round(prevVol), v => v.toLocaleString('es-ES') + ' kg'))}</small></div>
        <div class="tile"><small>RPE medio</small><b>${curRpe === null ? '—' : String(curRpe).replace('.', ',')}</b><small>${curRpe === null ? 'sin sesiones aún' : esc(delta(curRpe, prevRpe, v => String(Math.round(v * 10) / 10).replace('.', ',')))}</small></div>
       </div>
       ${secHead('Por cliente', 'Primero quien necesita un toque: molestias o sesiones perdidas.')}
       <div class="seglist">${rows.map(r => `<a class="card segcard" href="#/seg/${r.c.id}"><span class="seghead">${avatarOf(r.c)}<span><b>${esc(displayName(r.c))}</b><small>${last[r.c.id] ? 'Última sesión ' + fd(last[r.c.id]) : 'Sin sesiones todavía'}</small></span><span class="segchev">›</span></span><span class="segmetrics"><span><small>Sesiones</small><b>${r.wk ? r.cp.done + '/' + r.cp.planned : 'Sin semana'}</b></span><span><small>Récords</small><b>${r.prs.length}</b></span><span><small>Volumen</small><b>${Math.round(r.vol).toLocaleString('es-ES')} kg</b></span></span>${r.cp.missed || r.molestias.length || r.prs.length ? `<span class="segnotes">${r.cp.missed ? `<em>Perdidas: ${r.cp.missed}</em>` : ''}${r.molestias.length ? `<em>⚠ ${esc(r.molestias.join(' · '))}</em>` : ''}${r.prs.length ? `<em>PR: ${esc(r.prs.map(x => x.name + ' ' + x.w + '×' + x.r).join(', '))}</em>` : ''}</span>` : ''}</a>`).join('') || '<div class="card empty"><b>Aún no tienes clientes</b>Cuando tengas clientes aparecerán aquí.</div>'}</div>`);
      $app.querySelectorAll('[data-copyweek]').forEach(b => b.onclick = async () => { if (b.disabled) return; b.disabled = true; b.textContent = 'Copiando…';
        try { const nid = await ok(sb.rpc('copy_week', { p_week: b.dataset.copyweek })); toast('Semana copiada al lunes que viene'); location.hash = '#/w/' + nid; }
        catch (e) { console.error(e); b.disabled = false; b.textContent = 'Copiar al lunes'; toast('No se ha podido copiar la semana.'); } });
      return;
    }
    const [p, s] = await Promise.all([
      ok(sb.from('profiles').select('nombre,apellidos,client_color,client_emoji').eq('id', cid).single()),
      ok(sb.from('workout_sessions').select('id,completed_at,rpe,observations,workout_days(day_name,title)').eq('client_id', cid).eq('completed', true).order('completed_at', { ascending: false }).limit(60))
    ]);
    const rc = v => `hsl(${130 - (v - 1) * 13} 55% 85%)`;
    let loadsHtml = '';
    try {
      const logs = await allRows(() => sb.from('set_logs').select('weight,reps,duration_seconds,variant,workout_exercises(exercise_id,exercises(name)),workout_sessions!inner(client_id,completed,started_at)').eq('workout_sessions.client_id', cid).eq('workout_sessions.completed', true));
      const byEx = {};
      logs.forEach(l => { const eid = l.workout_exercises?.exercise_id, nm = l.workout_exercises?.exercises?.name; if (!eid || !nm || parseVariant(l.variant).type === 'calentamiento') return; const d = l.workout_sessions.started_at, cur = byEx[eid]; const score = l.duration_seconds ? l.duration_seconds : (+l.weight || 0) * (1 + Math.min(+l.reps || 0, 12) / 30); if (!cur || d > cur.d || (d === cur.d && score > cur.score)) byEx[eid] = { nm, d, score, txt: l.duration_seconds ? fmtClock(l.duration_seconds) : `${fmtKg(+l.weight || 0)} kg × ${l.reps || 0}` }; });
      const loads = Object.values(byEx).sort((a, b) => a.d < b.d ? 1 : -1).slice(0, 8);
      if (loads.length) loadsHtml = `${secHead('Cargas recientes', 'Mejor serie de la última vez que hizo cada ejercicio.')}<div class="card loadcard">${loads.map(l => `<div class="loadrow"><span><b>${esc(l.nm)}</b><small>${fd(l.d)}</small></span><b>${esc(l.txt)}</b></div>`).join('')}</div>`;
    } catch (er) { console.error(er); }
    html(`<a class="backlink" href="#/seg">← Hoy</a><div class="hero pf">${avatarOf(p)}<div><h2 class="segName">${esc(p.nombre + ' ' + p.apellidos)}</h2><small>${s.length >= 60 ? 'Últimas 60 sesiones' : s.length + ' ' + (s.length === 1 ? 'sesión registrada' : 'sesiones registradas')}${s[0] ? ` · última ${fd(s[0].completed_at)}` : ''}</small></div></div><div class="clientactions"><a class="btn" href="#/c/${cid}/prog">Programar</a><a class="btn ghost clientprofile" href="#/c/${cid}/perfil">Ver perfil</a></div>
     ${loadsHtml}
     ${s.map(x => `<a class="card link" href="#/ver/${x.id}"><span class="rpe-dot" style="--rpebg:${rc(x.rpe)}">${x.rpe}</span><b>${fd(x.completed_at)}</b> · ${esc(x.workout_days.day_name + ' — ' + cleanTitle(x.workout_days))}${v74StripComments(x.observations) ? `<p class="quote">“${esc(stripMarkers(v74StripComments(x.observations)))}”</p>` : ''}</a>`).join('') || '<p class="muted">Aún no hay sesiones completadas.</p>'}`);
  },
  async ej(h) {
    const L = await ok(sb.from('exercises').select('*').order('muscle_group').order('name'));
    const cats = (x, def) => Object.entries(CATS).map(([k, [n]]) => `<option value="${k}" ${(x ? x.category === k : k === def) ? 'selected' : ''}>${n}</option>`).join('');
    const catLabel = x => CATS[x.category]?.[0] || 'Sin categoría';
    const favStar = x => { const on = favIds().includes(x.id); return `<button type="button" class="favbtn ${on ? 'on' : ''}" data-fav="${x.id}" aria-label="${on ? 'Quitar de favoritos' : 'Marcar favorito'}: ${esc(x.name)}" aria-pressed="${on}">${on ? '★' : '☆'}</button>`; };
    const exIcon = x => { const p = libPoseFor(x.name), src = p && (window.POSES || {})[p[0]]; return `<span class="exic" aria-hidden="true">${src ? `<img src="${src}" alt="">` : '🏋️'}</span>`; };
    const exMeta = x => { const bits = [x.muscle_group, catLabel(x), ...materialOf(x)].filter(Boolean); return bits.length ? `<span class="exmeta">${bits.map(b => `<span>◎ ${esc(b)}</span>`).join('')}</span>` : ''; };
    const row = x => `<div class="card row it excard2 exfull ${cc(x.category)}"><div class="exhead">${exIcon(x)}<div class="exm"><b>${esc(x.name)}</b>${exMeta(x)}</div><div class="acts">${favStar(x)}<button class="sm ghost" data-ed="${x.id}">Editar</button><button class="sm ghost" data-id="${x.id}" aria-label="Borrar ${esc(x.name)}">✕</button></div></div>${x.video_url ? `<div class="exvideo">${videoBtn(x.video_url)}</div>` : ''}${cleanDesc(x.description) ? `<div class="desc rich exdesc">${fmtRich(cleanDesc(x.description))}</div>` : ''}${altFromDesc(x.description).length ? `<div class="muted exalt"><small>Alternativas: ${esc(altFromDesc(x.description).map(a => a.name).join(' · '))}</small></div>` : ''}</div>`;
    const miniRow = x => `<div class="card minirow excard2">${exIcon(x)}<div class="minirow-txt"><b>${esc(x.name)}</b>${exMeta(x)}</div>${favStar(x)}<button class="sm ghost" data-ed="${x.id}">Editar</button></div>`;
    const vals = f => { const alt = (f.get('alt') || '').split(',').map(x => x.trim()).filter(Boolean).join('|'); const desc = (cleanDesc(f.get('d')) + (alt ? ` [[VM-ALT:${alt}]]` : '')).trim(); return { name: f.get('n').trim(), category: f.get('c'), muscle_group: f.get('g') || null, description: desc || null, video_url: f.get('v').trim() || null }; };
    const errMsg = e => e?.code === '23505' ? 'Ya tienes un ejercicio con ese nombre.' : e?.code === '23514' ? 'Esa categoría no es válida. Recarga la página e inténtalo de nuevo.' : 'No se ha podido guardar el ejercicio. Inténtalo de nuevo.';
    const edit = x => {
      const m = modal(`<form id="edf"><h3>Editar ejercicio</h3><input name="n" required maxlength="80" value="${esc(x.name)}"><select name="c">${cats(x)}</select><select name="g">${mgOpts(x.muscle_group)}</select>${FMTBAR}<textarea name="d" maxlength="1000" placeholder="Descripción">${esc(cleanDesc(x.description))}</textarea><label class="flab">Alternativas si falta material (separadas por comas)<input name="alt" maxlength="300" value="${esc(altFromDesc(x.description).map(a => a.name).join(', '))}"></label><input name="v" type="url" placeholder="URL de vídeo" value="${esc(x.video_url || '')}"><button>Guardar</button></form>`);
      m.querySelector('#edf').onsubmit = async ev => { ev.preventDefault(); try { await ok(sb.from('exercises').update(vals(new FormData(ev.target))).eq('id', x.id)); m.remove(); route(); } catch (er) { console.error(er); unlockForm(ev.target); toast(errMsg(er)); } };
    };
    const bindActs = () => { $app.onclick = async e => {
      const fav = e.target.closest('[data-fav]');
      if (fav) { const on = toggleFav(fav.dataset.fav);
        if (document.getElementById('exresults') && !document.getElementById('exresults').hidden) { fav.classList.toggle('on', on); fav.textContent = on ? '★' : '☆'; fav.setAttribute('aria-pressed', on); }
        else route();
        return; }
      const ed = e.target.closest('[data-ed]');
      if (ed) return edit(L.find(y => y.id === ed.dataset.ed));
      const del = e.target.closest('[data-id]'); const id = del?.dataset.id; if (!id || !confirm('¿Eliminar ejercicio?')) return;
      try { await ok(sb.from('exercises').delete().eq('id', id)); route(); } catch (er) { console.error(er); toast('No se puede eliminar: está en uso en alguna programación.'); }
    }; };
    const key = h && h[1];
    if (!key) {
      const otros = L.filter(x => !x.category).length;
      const byId = Object.fromEntries(L.map(x => [x.id, x]));
      const recents = recentIds().map(id => byId[id]).filter(Boolean).slice(0, 5);
      const favs = favIds().map(id => byId[id]).filter(Boolean).slice(0, 8);
      const muscles = [...new Set(L.map(x => x.muscle_group).filter(Boolean))];
      html(`<h2 class="exhero">Ejercicios</h2><p class="muted">Explora la biblioteca y encuentra el ejercicio ideal.</p>${L.length ? '' : '<button id="sd">Cargar ejercicios básicos</button>'}
       <div class="libsearch"><input id="exq" type="search" placeholder="🔎 Buscar ejercicio, músculo…" aria-label="Buscar ejercicio"></div>
       <div class="exfilters" role="group" aria-label="Filtrar por músculo"><button type="button" class="exfchip on" data-mgf="">Todos</button>${muscles.map(m => `<button type="button" class="exfchip" data-mgf="${esc(m)}">${esc(m)}</button>`).join('')}</div>
       <div class="exseg" role="group" aria-label="Ver ejercicios"><button type="button" class="on" data-exseg="todos">Todos</button><button type="button" data-exseg="fav">★ Favoritos</button><button type="button" data-exseg="rec"><svg class="segic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg> Recientes</button></div>
       <div id="exresults" hidden></div>
       <div id="exhome">
       ${favs.length ? `${secHead('★ Favoritos', 'Tus ejercicios marcados con estrella.')}<div class="minilist">${favs.map(miniRow).join('')}</div>` : ''}
       ${recents.length ? `${secHead('Recientes', 'Los últimos que has añadido a un entreno.')}<div class="minilist">${recents.map(miniRow).join('')}</div>` : ''}
       ${secHead('Categorías', 'Toca una para ver, crear o editar ejercicios.')}
       <div class="tiles cats">${Object.entries(CATS).map(([k, [n, c]]) => { const cnt = L.filter(x => x.category === k).length; return `<a class="tile catTile ${c}" href="#/ej/${k}"><b>${n}</b><small>${cnt} ejercicio${cnt === 1 ? '' : 's'}</small></a>`; }).join('')}${otros ? `<a class="tile catTile k-otro" href="#/ej/otros"><b>Sin categoría</b><small>${otros} ejercicios</small></a>` : ''}</div>
       </div>`);
      const sd = document.getElementById('sd'); if (sd) sd.onclick = async () => { try { await ok(sb.rpc('seed_default_exercises')); route(); } catch (e) { console.error(e); toast('No se han podido cargar.'); } };
      const q = document.getElementById('exq'), res = document.getElementById('exresults'), home = document.getElementById('exhome');
      let mgF = '', segF = 'todos';
      const applyEx = () => {
        const needle = normTxt(q.value.trim());
        if (!needle && !mgF && segF === 'todos') { res.hidden = true; res.innerHTML = ''; home.hidden = false; return; }
        let found = L.filter(x => (!needle || normTxt(`${x.name} ${x.muscle_group || ''} ${catLabel(x)} ${x.category || ''}`).includes(needle)) && (!mgF || x.muscle_group === mgF));
        if (segF === 'fav') found = favIds().map(id => found.find(x => x.id === id)).filter(Boolean);
        if (segF === 'rec') found = recentIds().map(id => found.find(x => x.id === id)).filter(Boolean);
        home.hidden = true; res.hidden = false;
        res.innerHTML = `${secHead('Resultados', `${found.length} ejercicio${found.length===1?'':'s'}`)}${found.length ? found.map(row).join('') : '<div class="card empty"><b>Sin resultados</b>Prueba con otro nombre o quita el filtro.</div>'}`;
      };
      q.oninput = applyEx;
      $app.querySelectorAll('[data-mgf]').forEach(b => b.onclick = () => { mgF = b.dataset.mgf; $app.querySelectorAll('[data-mgf]').forEach(x => x.classList.toggle('on', x === b)); applyEx(); });
      $app.querySelectorAll('[data-exseg]').forEach(b => b.onclick = () => { segF = b.dataset.exseg; $app.querySelectorAll('[data-exseg]').forEach(x => x.classList.toggle('on', x === b)); applyEx(); });
      bindActs();
      return;
    }
    const list = key === 'otros' ? L.filter(x => !x.category) : L.filter(x => x.category === key);
    const label = key === 'otros' ? 'Sin categoría' : CATS[key]?.[0];
    if (label === undefined) { location.hash = '#/ej'; return; }
    html(`<a class="backlink" href="#/ej">← Categorías</a><h2>${esc(label)}</h2>
     <details class="card newex"><summary>+ Crear ejercicio</summary><form id="ef"><input name="n" placeholder="Nombre" required maxlength="80"><select name="c">${cats(null, key === 'otros' ? Object.keys(CATS)[0] : key)}</select><select name="g">${mgOpts()}</select>${FMTBAR}<textarea name="d" placeholder="Descripción / instrucciones" maxlength="1000"></textarea><label class="flab">Alternativas si falta material (separadas por comas)<input name="alt" maxlength="300" placeholder="Ej. Press con mancuernas, Flexiones"></label><input name="v" type="url" placeholder="URL de vídeo (opcional)"><button>Crear ejercicio</button></form></details>
     ${list.map(row).join('') || '<p class="muted">Sin ejercicios en esta categoría todavía. Crea el primero con «+ Crear ejercicio».</p>'}`);
    document.getElementById('ef').onsubmit = async ev => { ev.preventDefault(); try { await ok(sb.from('exercises').insert({ trainer_id: me.id, ...vals(new FormData(ev.target)) })); route(); } catch (e) { console.error(e); toast(errMsg(e)); } };
    bindActs();
  },
  async bases() {
    const [L, weekState] = await Promise.all([
      ok(sb.from('session_templates').select('id,name,template_exercises(id)').order('name')),
      loadWeekTemplates()]);
    const byId = Object.fromEntries(L.map(t => [t.id, t]));
    const weekById = Object.fromEntries(weekState.templates.map(t => [String(t.id), t]));
    const favs = baseFavIds().map(id => byId[id]).filter(Boolean);
    const recents = baseRecentIds().map(id => byId[id]).filter(Boolean).slice(0, 5);
    const baseSub = t => `${tplCfg(t) ? `Circuito ${tplCfg(t).kind === 'movilidad' ? 'movilidad' : 'HIIT'} · ${tplCfg(t).rounds} rondas · ` : isHiitTitle(t.name) ? 'Circuito HIIT · ' : ''}${t.template_exercises.length} ejercicio${t.template_exercises.length === 1 ? '' : 's'}`;
    const favStar = t => { const on = baseFavIds().includes(t.id); return `<button type="button" class="favbtn ${on ? 'on' : ''}" data-basefav="${t.id}" aria-label="${on ? 'Quitar de favoritas' : 'Marcar favorita'}: ${esc(tplTitle(t))}" aria-pressed="${on}">${on ? '★' : '☆'}</button>`; };
    const card = t => `<div class="card basecard2"><div class="basecard2-head"><a class="basecard2-link" href="#/base/${t.id}"><b>${esc(tplTitle(t))}</b><small>${esc(baseSub(t))}</small></a>${favStar(t)}</div>
     <div class="baseacts"><button type="button" class="sm" data-usebase="${t.id}">Usar en un cliente</button><button type="button" class="sm ghost" data-dupbase="${t.id}">Duplicar</button><a class="btn sm ghost" href="#/base/${t.id}">Ver</a></div></div>`;
    const mini = t => `<div class="card minirow"><a class="minirow-txt basemini" href="#/base/${t.id}"><b>${esc(tplTitle(t))}</b><small>${esc(baseSub(t))}</small></a>${favStar(t)}<button type="button" class="sm" data-usebase="${t.id}">Usar</button></div>`;
    const weekCard = t => { const st = weekTplStats(t);
      return `<div class="card basecard2 weekbasecard"><div class="basecard2-head"><a class="basecard2-link" href="#/weekbase/${t.id}"><b>${esc(t.name)}</b><small>${st.training} entrenos · ${st.rest} descansos · ${st.exercises} ejercicios</small></a></div>
      <div class="weekdays" aria-label="Resumen de la semana">${t.days.map(d => `<span class="${d.title || d.exercises.length ? 'on' : ''}" title="${esc(d.day_name)}: ${esc(d.title || 'Descanso')}"><b>${esc(d.day_name.slice(0, 1))}</b><small>${esc(d.title || 'Descanso')}</small></span>`).join('')}</div>
      <div class="baseacts"><button type="button" class="sm" data-useweekbase="${t.id}">Usar en un cliente</button><button type="button" class="sm ghost" data-dupweekbase="${t.id}">Duplicar</button><a class="btn sm ghost" href="#/weekbase/${t.id}">Ver semana</a></div></div>`; };
    let tab = 'sesiones';
    try { tab = localStorage.getItem('vm_bases_tab_' + me.id) === 'semanas' ? 'semanas' : 'sesiones'; } catch (e) {}
    html(`<div class="row"><h2>Bases</h2><button id="nb">${tab === 'semanas' ? '+ Nueva semana' : '+ Nueva'}</button></div>
     <div class="segtab basestabs" role="group" aria-label="Tipo de base">
      <button type="button" class="segtabbtn ${tab === 'sesiones' ? 'on' : ''}" data-basetab="sesiones" aria-pressed="${tab === 'sesiones'}">Sesiones</button>
      <button type="button" class="segtabbtn ${tab === 'semanas' ? 'on' : ''}" data-basetab="semanas" aria-pressed="${tab === 'semanas'}">Semanas</button>
     </div>
     <section id="basessesiones" ${tab === 'semanas' ? 'hidden' : ''}>
      <p class="muted basesintro">Plantillas de un día para crear sesiones rápido. «Usar en un cliente» la copia en su semana sin tocar la base.</p>
      <div class="libsearch"><input id="baseq" type="search" placeholder="🔎 Buscar sesión base" aria-label="Buscar sesión base"></div>
      <div id="baseresults" hidden></div>
      <div id="basehome">
       ${favs.length ? `${secHead('★ Favoritas', 'Tus bases marcadas con estrella.')}<div class="minilist">${favs.map(mini).join('')}</div>` : ''}
       ${recents.length ? `${secHead('Recientes', 'Las últimas que has abierto o usado.')}<div class="minilist">${recents.map(mini).join('')}</div>` : ''}
       ${secHead('Tus sesiones base', 'Toca una para ver o cambiar sus ejercicios.')}
       ${L.length ? `<div class="baselist">${L.map(card).join('')}</div>` : '<p class="muted">Aún no tienes sesiones base. Crea una con “+ Nueva” o desde un día con “Guardar como sesión base”.</p>'}
      </div>
     </section>
     <section id="basessemanas" ${tab === 'sesiones' ? 'hidden' : ''}>
      <p class="muted basesintro">Semanas completas de lunes a domingo. Al usar una en un cliente se crea su semana de golpe, sin pisar una que ya tenga días.</p>
      ${weekState.server ? '' : '<p class="orgnote">Bases de semana guardadas solo en este móvil hasta activar la actualización del servidor. Se subirán solas cuando esté activa; no se finge sincronización.</p>'}
      <div class="libsearch"><input id="weekbaseq" type="search" placeholder="🔎 Buscar base de semana" aria-label="Buscar base de semana"></div>
      <div id="weekbaselist" class="baselist">${weekState.templates.length ? weekState.templates.map(weekCard).join('') : '<div class="card empty"><b>Sin bases de semana todavía</b>Crea la primera con «+ Nueva semana» o guarda una semana ya programada de un cliente.</div>'}</div>
     </section>`);
    const paintTab = next => {
      tab = next;
      try { localStorage.setItem('vm_bases_tab_' + me.id, tab); } catch (e) {}
      document.getElementById('basessesiones').hidden = tab !== 'sesiones';
      document.getElementById('basessemanas').hidden = tab !== 'semanas';
      document.getElementById('nb').textContent = tab === 'semanas' ? '+ Nueva semana' : '+ Nueva';
      $app.querySelectorAll('[data-basetab]').forEach(b => {
        const on = b.dataset.basetab === tab;
        b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
      });
    };
    document.getElementById('nb').onclick = async () => {
      if (tab === 'semanas') {
        weekTemplateNameModal({ title: 'Nueva base de semana', submit: 'Crear semana base',
          onSave: async raw => {
            const t = await createWeekTemplate(weekState, raw, []);
            toast('Base de semana creada'); location.hash = '#/weekbase/' + t.id;
          }});
        return;
      }
      const nm = prompt('Nombre de la sesión base (ej. Pierna A)'); if (!nm || !nm.trim()) return;
      try { const t = await ok(sb.from('session_templates').insert({ trainer_id: me.id, name: nm.trim() }).select().single()); location.hash = '#/base/' + t.id; } catch (e) { console.error(e); toast('No se ha podido crear (¿nombre repetido?).'); }
    };
    const q = document.getElementById('baseq'), res = document.getElementById('baseresults'), home = document.getElementById('basehome');
    q.oninput = () => {
      const needle = normTxt(q.value.trim());
      if (!needle) { res.hidden = true; res.innerHTML = ''; home.hidden = false; return; }
      const found = L.filter(t => normTxt(tplTitle(t)).includes(needle));
      home.hidden = true; res.hidden = false;
      res.innerHTML = `${secHead('Resultados', found.length ? `${found.length} base${found.length===1?'':'s'} para «${esc(q.value.trim())}»` : '')}${found.length ? `<div class="baselist">${found.map(card).join('')}</div>` : '<div class="card empty"><b>Sin resultados</b>Prueba con otro nombre, sin acentos también vale.</div>'}`;
    };
    const wq = document.getElementById('weekbaseq'), wlist = document.getElementById('weekbaselist');
    wq.oninput = () => {
      const needle = normTxt(wq.value.trim());
      const found = weekState.templates.filter(t => !needle || normTxt(t.name).includes(needle));
      wlist.innerHTML = found.length ? found.map(weekCard).join('')
        : '<div class="card empty"><b>Sin resultados</b>Prueba con otro nombre, sin acentos también vale.</div>';
    };
    $app.onclick = async e => {
      const tabBtn = e.target.closest('[data-basetab]');
      if (tabBtn) { paintTab(tabBtn.dataset.basetab); return; }
      const fav = e.target.closest('[data-basefav]');
      if (fav) { const on = toggleBaseFav(fav.dataset.basefav);
        if (document.getElementById('baseq')?.value.trim()) { fav.classList.toggle('on', on); fav.textContent = on ? '★' : '☆'; fav.setAttribute('aria-pressed', on); }
        else route();
        return; }
      const use = e.target.closest('[data-usebase]');
      if (use) { const t = byId[use.dataset.usebase]; if (t) useBaseModal(t); return; }
      const dup = e.target.closest('[data-dupbase]');
      if (dup) { const t = byId[dup.dataset.dupbase]; if (!t || dup.disabled) return; dup.disabled = true; dup.textContent = 'Duplicando…';
        try { const nt = await duplicateBase(t); toast('Base duplicada: ' + tplTitle(nt)); route(); }
        catch (er) { console.error(er); dup.disabled = false; dup.textContent = 'Duplicar'; toast('No se ha podido duplicar la base.'); }
        return; }
      const useWeek = e.target.closest('[data-useweekbase]');
      if (useWeek) { const t = weekById[String(useWeek.dataset.useweekbase)]; if (t) useWeekTemplateModal(weekState, t); return; }
      const dupWeek = e.target.closest('[data-dupweekbase]');
      if (dupWeek) { const t = weekById[String(dupWeek.dataset.dupweekbase)]; if (!t || dupWeek.disabled) return;
        dupWeek.disabled = true; dupWeek.textContent = 'Duplicando…';
        try { const nt = await duplicateWeekTemplate(weekState, t); toast('Base de semana duplicada: ' + nt.name); route(); }
        catch (er) { console.error(er); dupWeek.disabled = false; dupWeek.textContent = 'Duplicar'; toast(er.message || 'No se ha podido duplicar la base de semana.'); } }
    };
  },
  async weekbase(h) {
    const id = h[1];
    const [state, lib] = await Promise.all([
      loadWeekTemplates(),
      ok(sb.from('exercises').select('id,name,category,muscle_group').order('muscle_group').order('name'))]);
    const t = state.templates.find(x => String(x.id) === String(id));
    if (!t) { html('<a class="backlink" href="#/bases">← Bases</a><div class="card empty"><b>Base de semana no encontrada</b>Puede que esté guardada en otro móvil hasta activar la actualización del servidor.</div>'); return; }
    const stats = weekTplStats(t);
    const dose = x => x.track_mode === 'time'
      ? `${x.sets} series × ${fmtTime(x.duration_target)}`
      : `${x.sets} × ${x.reps_min}–${x.reps_max} · RIR ${x.rir_min}–${x.rir_max}`;
    const dayCard = d => {
      const training = !!(d.title || d.exercises.length);
      const cfg = d.session_type === 'circuit'
        ? ` · Circuito ${d.circuit_kind === 'movilidad' ? 'movilidad' : 'HIIT'} · ${d.circuit_rounds} rondas` : '';
      return `<section class="card weekbaseday ${training ? '' : 'rest'}" data-weekday="${esc(d.day_name)}">
       <div class="weekdayhead"><div><h3>${esc(d.day_name)}</h3><p>${training ? esc(d.title || 'Entreno') + cfg : 'Descanso'}</p></div>
       <button type="button" class="sm ghost" data-weekedit="${esc(d.day_name)}">Editar día</button></div>
       ${training ? `<div class="weekexlist">${d.exercises.map((x, i) => `<div class="ex ${cc(x.exercises?.category)}">
         <div><b>${i + 1}. ${esc(x.exercises?.name || x._name || 'Ejercicio')}</b><br><small>${dose(x)}${x.variant && VARIANTS[x.variant] ? ' · ' + esc(VARIANTS[x.variant]) : ''}${cleanNote(x) ? ' · ' + esc(cleanNote(x)) : ''}</small></div>
         <div class="acts"><button class="sm ghost" data-weekup="${esc(d.day_name)}" data-id="${x.id}" aria-label="Subir ${esc(x.exercises?.name || x._name || 'ejercicio')}">↑</button><button class="sm ghost" data-weekdn="${esc(d.day_name)}" data-id="${x.id}" aria-label="Bajar ${esc(x.exercises?.name || x._name || 'ejercicio')}">↓</button><button class="sm ghost" data-weeked="${esc(d.day_name)}" data-id="${x.id}">Editar</button><button class="sm ghost" data-weekdel="${esc(d.day_name)}" data-id="${x.id}" aria-label="Quitar ${esc(x.exercises?.name || x._name || 'ejercicio')}">✕</button></div></div>`).join('') || '<p class="muted">Sin ejercicios todavía.</p>'}</div>
       <div class="progact"><button data-weekadd="${esc(d.day_name)}">+ Ejercicio</button><button type="button" class="ghost" data-weekaddmany="${esc(d.day_name)}">+ Añadir varios</button></div>
       <div class="progact"><button type="button" class="ghost loadbasebtn" data-weekloadbase="${esc(d.day_name)}">⬇ Cargar desde una base</button></div>`
       : `<p class="muted">Sin entreno. Edita el día o carga una base de sesión para convertirlo en sesión.</p>
       <div class="progact"><button type="button" class="ghost loadbasebtn" data-weekloadbase="${esc(d.day_name)}">⬇ Cargar desde una base</button></div>`}
      </section>`;
    };
    html(`<a class="backlink" href="#/bases">← Bases</a>
     <div class="row basehead"><h2>${esc(t.name)}</h2></div>
     <p class="muted">${stats.training} entrenos · ${stats.rest} descansos · ${stats.exercises} ejercicios. Cambiar esta base no toca semanas ya asignadas.</p>
     ${state.server ? '' : '<p class="orgnote">Guardada solo en este móvil hasta activar la actualización del servidor. Se subirá sola cuando esté activa.</p>'}
     <div class="baseacts baseacts-top"><button type="button" data-weekuse>Usar en un cliente</button><button type="button" class="ghost" data-weekdup>Duplicar</button></div>
     <div class="baseacts"><button type="button" class="sm ghost" data-weekren>Renombrar</button><button type="button" class="sm ghost" data-weekdelbase>Eliminar</button></div>
     <div class="weekbasedays">${t.days.map(dayCard).join('')}</div>`);
    const dayOf = name => t.days.find(d => d.day_name === name);
    const exOf = (day, xid) => day.exercises.find(x => String(x.id) === String(xid));
    $app.onclick = async e => {
      try {
        if (e.target.closest('[data-weekuse]')) return useWeekTemplateModal(state, t);
        if (e.target.closest('[data-weekdup]')) {
          const nt = await duplicateWeekTemplate(state, t);
          toast('Base de semana duplicada: ' + nt.name); location.hash = '#/weekbase/' + nt.id; return;
        }
        if (e.target.closest('[data-weekren]')) {
          weekTemplateNameModal({ title: 'Renombrar base de semana', initial: t.name, submit: 'Guardar nombre',
            onSave: async raw => { await renameWeekTemplate(state, t, raw); toast('Nombre guardado'); route(); }});
          return;
        }
        if (e.target.closest('[data-weekdelbase]')) {
          if (confirm('¿Eliminar esta base de semana? Las semanas ya asignadas a clientes no se borran.')) {
            await deleteWeekTemplate(state, t); toast('Base de semana eliminada'); location.hash = '#/bases';
          }
          return;
        }
        const editDay = e.target.closest('[data-weekedit]');
        if (editDay) {
          const d = dayOf(editDay.dataset.weekedit), training = !!(d.title || d.exercises.length);
          const m = modal(`<form id="weekdayf"><h3>${esc(d.day_name)}</h3>
           <label class="flab">Día<select name="kind"><option value="rest" ${training ? '' : 'selected'}>Descanso</option><option value="training" ${training ? 'selected' : ''}>Entreno</option></select></label>
           <label class="flab">Título del entreno<input name="title" maxlength="80" value="${esc(d.title || '')}" placeholder="Ej. Tren superior A"></label>
           <label class="flab">Tipo de sesión<select name="stype"><option value="gym">Gimnasio (series, peso y reps)</option><option value="circuit" ${d.session_type === 'circuit' ? 'selected' : ''}>Circuito guiado HIIT / movilidad</option></select></label>
           <div class="g" id="weekcircuitfields"><label class="flab">Si es circuito: HIIT o movilidad<select name="ckind"><option value="hiit" ${d.circuit_kind !== 'movilidad' ? 'selected' : ''}>HIIT</option><option value="movilidad" ${d.circuit_kind === 'movilidad' ? 'selected' : ''}>Movilidad / estiramientos</option></select></label>
           <label class="flab">Rondas<input name="rounds" type="number" inputmode="numeric" min="1" max="12" value="${d.circuit_rounds || 3}"></label>
           <label class="flab">Descanso entre rondas (s)<input name="roundRest" type="number" inputmode="numeric" min="0" max="600" value="${d.circuit_round_rest ?? 60}"></label></div>
           <p class="muted">Si lo dejas en descanso, se quitarán también sus ejercicios de esta base.</p>
           <button>Guardar día</button><p class="err" id="weekdaye" role="alert"></p></form>`);
          const wf = m.querySelector('#weekdayf'), syncWeekDayFields = () => {
            const show = wf.kind.value === 'training' && wf.stype.value === 'circuit';
            wf.querySelector('#weekcircuitfields').hidden = !show;
          };
          wf.kind.onchange = syncWeekDayFields; wf.stype.onchange = syncWeekDayFields; syncWeekDayFields();
          wf.onsubmit = async ev => {
            ev.preventDefault(); const f = new FormData(ev.target);
            try {
              if (f.get('kind') === 'rest') {
                for (const x of [...d.exercises]) await deleteWeekTemplateExercise(state, t, d, x);
                await updateWeekTemplateDay(state, t, d, { title: '', session_type: 'gym', circuit_kind: null, circuit_rounds: null, circuit_round_rest: null });
              } else {
                const title = String(f.get('title') || '').trim();
                if (!title) { unlockForm(ev.target); m.querySelector('#weekdaye').textContent = 'Escribe un título para el entreno.'; return; }
                const circuit = f.get('stype') === 'circuit';
                await updateWeekTemplateDay(state, t, d, { title,
                  session_type: circuit ? 'circuit' : 'gym',
                  circuit_kind: circuit ? f.get('ckind') : null,
                  circuit_rounds: circuit ? Math.min(12, Math.max(1, +f.get('rounds') || 1)) : null,
                  circuit_round_rest: circuit ? Math.min(600, Math.max(0, +f.get('roundRest') || 0)) : null });
              }
              m.remove(); toast('Día guardado'); route();
            } catch (er) { console.error(er); unlockForm(ev.target); m.querySelector('#weekdaye').textContent = 'No se ha podido guardar el día.'; }
          };
          return;
        }
        const loadBase = e.target.closest('[data-weekloadbase]');
        if (loadBase) { const d = dayOf(loadBase.dataset.weekloadbase);
          return loadBaseIntoDayModal({ contextLabel: `${d.day_name} · ${t.name}`, currentCount: d.exercises.length,
            onLoad: (full, mode) => loadBaseIntoWeekDay(state, t, d, full, mode, lib) }); }
        const add = e.target.closest('[data-weekadd]');
        if (add) { const d = dayOf(add.dataset.weekadd);
          return exModal(lib, null, r => addWeekTemplateExercise(state, t, d, r, lib)); }
        const addMany = e.target.closest('[data-weekaddmany]');
        if (addMany) { const d = dayOf(addMany.dataset.weekaddmany);
          manyModal(lib, d.exercises.map(x => x.exercise_id), `${d.day_name} · ${d.title || t.name}`, async (ids, dose) => {
            for (const eid of ids) await addWeekTemplateExercise(state, t, d, {
              exercise_id: eid, sets: dose.sets, track_mode: 'reps', reps_min: dose.r1, reps_max: dose.r2,
              rir_min: dose.i1, rir_max: dose.i2, trainer_notes: ' [[VM-REST:90]]', variant: null }, lib);
          });
          return; }
        const ed = e.target.closest('[data-weeked]');
        if (ed) { const d = dayOf(ed.dataset.weeked), x = exOf(d, ed.dataset.id);
          return exModal(lib, x, r => updateWeekTemplateExercise(state, t, d, x, r, lib)); }
        const del = e.target.closest('[data-weekdel]');
        if (del) { const d = dayOf(del.dataset.weekdel), x = exOf(d, del.dataset.id);
          if (x && confirm('¿Quitar este ejercicio de la base de semana?')) {
            await deleteWeekTemplateExercise(state, t, d, x); toast('Ejercicio quitado'); route();
          }
          return; }
        const up = e.target.closest('[data-weekup]'), dn = e.target.closest('[data-weekdn]');
        if (up || dn) { const btn = up || dn, d = dayOf(btn.dataset.weekup || btn.dataset.weekdn), x = exOf(d, btn.dataset.id);
          if (x && await moveWeekTemplateExercise(state, t, d, x, up ? -1 : 1)) route();
          return; }
      } catch (er) { console.error(er); toast(er.message || 'No se ha podido completar la acción.'); }
    };
  },
  async base(h) {
    const id = h[1];
    const [t, lib] = await Promise.all([
      ok(sb.from('session_templates').select('*,template_exercises(*,exercises(name,category,description,video_url,muscle_group))').eq('id', id).single()),
      ok(sb.from('exercises').select('id,name,category,muscle_group').order('muscle_group').order('name'))]);
    pushBaseRecent(id);
    const ex = t.template_exercises.sort((a, b) => a.exercise_order - b.exercise_order);
    const bcfg = tplCfg(t) || (isHiitTitle(t.name) && ex.length && ex.every(x => x.track_mode === 'time') ? { type: 'circuit', kind: 'hiit', rounds: Math.max(1, ...ex.map(x => +x.sets || 1)), roundRest: 60 } : null);
    const favOn = baseFavIds().includes(id);
    html(`<a class="backlink" href="#/bases">← Sesiones base</a><div class="row basehead"><h2>${esc(tplTitle(t))}</h2><button type="button" class="favbtn ${favOn ? 'on' : ''}" data-a="favbase" aria-label="${favOn ? 'Quitar de favoritas' : 'Marcar favorita'}" aria-pressed="${favOn}">${favOn ? '★' : '☆'}</button></div>
     <div class="baseacts baseacts-top"><button type="button" data-a="usebase">Usar en un cliente</button><button type="button" class="ghost" data-a="dupbase">Duplicar</button></div>
     <div class="baseacts"><button type="button" class="sm ghost" data-a="ren">Renombrar</button><button type="button" class="sm ghost" data-a="delb">Eliminar</button></div>
     <details class="card tplcfgbox"><summary>Tipo de sesión: ${bcfg ? `Circuito ${bcfg.kind === 'movilidad' ? 'movilidad' : 'HIIT'} · ${bcfg.rounds} rondas` : 'Gimnasio'}</summary>
     <form id="tplcfg"><p class="muted">Si es circuito, al crear un día desde esta base se abrirá en el reproductor guiado a pantalla completa, ronda a ronda.</p><label>Tipo<select name="stype"><option value="gym">Gimnasio (series, peso y reps)</option><option value="circuit" ${bcfg ? 'selected' : ''}>Circuito guiado HIIT / movilidad</option></select></label><div class="g"><label>HIIT o movilidad<select name="ckind"><option value="hiit" ${bcfg?.kind !== 'movilidad' ? 'selected' : ''}>HIIT</option><option value="movilidad" ${bcfg?.kind === 'movilidad' ? 'selected' : ''}>Movilidad / estiramientos</option></select></label><label>Rondas<input name="rounds" type="number" inputmode="numeric" min="1" max="12" value="${bcfg?.rounds || 2}"></label><label>Descanso entre rondas (s)<input name="roundRest" type="number" inputmode="numeric" min="0" max="600" value="${bcfg?.roundRest ?? 60}"></label></div><button>Guardar tipo</button></form></details>
     ${bcfg ? `<button class="cbig cstart-top" data-a="preview">▶ EMPEZAR${bcfg.kind === 'hiit' ? ' EL HIIT' : ' LA VISTA PREVIA'}</button><p class="muted"><small>Vista previa del reproductor tal como lo verá el cliente. No se guarda ninguna sesión.</small></p>` : ''}<div class="card">${ex.map((x, i) => `<div class="ex ${cc(x.exercises.category)}"><div><b>${i + 1}. ${esc(x.exercises.name)}</b><br><small>${x.track_mode === 'time' ? `${x.sets} series × ${fmtTime(x.duration_target)}` : `${x.sets} × ${x.reps_min}–${x.reps_max} · RIR ${x.rir_min}–${x.rir_max}`}${x.variant && VARIANTS[x.variant] ? ' · ' + esc(VARIANTS[x.variant]) : ''}${cleanNote(x) ? ' · ' + esc(cleanNote(x)) : ''}</small></div><div class="acts"><button class="sm ghost" data-a="up" data-id="${x.id}">↑</button><button class="sm ghost" data-a="dn" data-id="${x.id}">↓</button><button class="sm ghost" data-a="ed" data-id="${x.id}">Editar</button><button class="sm ghost" data-a="del" data-id="${x.id}">✕</button></div></div>`).join('') || '<p class="muted">Sin ejercicios todavía.</p>'}<div class="progact"><button data-a="add">+ Ejercicio</button><button type="button" class="ghost" data-a="addmany">+ Añadir varios</button></div></div>
     <p class="muted"><small>Los cambios aquí solo afectan a los días que crees a partir de ahora, no a los ya creados.</small></p>`);
    document.getElementById('tplcfg').onsubmit = async ev => { ev.preventDefault(); const f = new FormData(ev.target); try { await ok(sb.from('session_templates').update({ name: withCfg(tplTitle(t), f.get('stype') === 'circuit' ? { type: 'circuit', kind: f.get('ckind'), rounds: +f.get('rounds') || 1, roundRest: +f.get('roundRest') || 0 } : null) }).eq('id', id)); toast('Tipo de sesión guardado'); route(); } catch (er) { console.error(er); unlockForm(ev.target); toast('No se ha podido guardar el tipo.'); } };
    $app.onclick = async e => {
      const b = e.target.closest('[data-a]'); if (!b) return; const { a, id: xid } = b.dataset;
      try {
        if (a === 'favbase') { toggleBaseFav(id); route(); return; }
        if (a === 'usebase') return useBaseModal(t);
        if (a === 'dupbase') { if (b.disabled) return; b.disabled = true; b.textContent = 'Duplicando…';
          try { const nt = await duplicateBase(t); toast('Base duplicada: ' + tplTitle(nt)); location.hash = '#/base/' + nt.id; }
          catch (er) { console.error(er); b.disabled = false; b.textContent = 'Duplicar'; toast('No se ha podido duplicar la base.'); } return; }
        if (a === 'preview') return circuitPlayer({ id, title: t.name, day_name: 'Sesión base' }, ex, null, bcfg, true);
        if (a === 'add') return exModal(lib, null, r => ok(sb.from('template_exercises').insert({ ...r, template_id: id, exercise_order: Math.max(0, ...ex.map(y => y.exercise_order)) + 1 })));
        if (a === 'addmany') { manyModal(lib, ex.map(x => x.exercise_id), tplTitle(t), async (ids, dose) => {
            const start = Math.max(0, ...ex.map(y => y.exercise_order));
            await ok(sb.from('template_exercises').insert(ids.map((eid, i) => ({ template_id: id, exercise_id: eid, exercise_order: start + i + 1, sets: dose.sets, track_mode: 'reps', reps_min: dose.r1, reps_max: dose.r2, rir_min: dose.i1, rir_max: dose.i2, trainer_notes: ' [[VM-REST:90]]' })))); });
          return; }
        if (a === 'ed') return exModal(lib, ex.find(x => x.id === xid), r => ok(sb.from('template_exercises').update(r).eq('id', xid)));
        if (a === 'del') { if (confirm('¿Quitar este ejercicio de la sesión base?')) { await ok(sb.from('template_exercises').delete().eq('id', xid)); route(); } return; }
        if (a === 'up' || a === 'dn') {
          const i = ex.findIndex(x => x.id === xid), j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= ex.length) return;
          await ok(sb.from('template_exercises').update({ exercise_order: ex[j].exercise_order }).eq('id', ex[i].id));
          await ok(sb.from('template_exercises').update({ exercise_order: ex[i].exercise_order }).eq('id', ex[j].id)); route(); return;
        }
        if (a === 'ren') { const nm = prompt('Nuevo nombre', tplTitle(t)); if (nm && nm.trim()) { await ok(sb.from('session_templates').update({ name: withCfg(nm.trim(), tplCfg(t)) }).eq('id', id)); route(); } return; }
        if (a === 'delb') { if (confirm('¿Eliminar esta sesión base? Los días ya creados con ella no se borran.')) { await ok(sb.from('session_templates').delete().eq('id', id)); location.hash = '#/bases'; } return; }
      } catch (er) { console.error(er); toast('No se ha podido completar la acción (¿nombre repetido?).'); }
    };
  }
};

// ---------- CLIENTE ----------
// ---------- INICIO: tira semanal, mensajes, carrusel ----------
const WDL = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const wdIdx = n => { const s = String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'].findIndex(x => s.startsWith(x)); };
const todayIdx = () => (new Date(new Date().toLocaleString('en-US', { timeZone: tz })).getDay() + 6) % 7;
const MOTIV = ['Hoy toca sumar. Una serie bien hecha ya es avance.', 'No hace falta que sea perfecto, hace falta que lo hagas.', 'Tu yo de dentro de un mes te lo agradecerá.', 'Calienta bien y disfruta del entreno.', 'Constancia por encima de intensidad. Hoy, a por ello.', 'Cada repetición cuenta. Empieza y el resto viene solo.', 'Hoy es un buen día para superarte, aunque sea por poco.', 'Escucha a tu cuerpo, técnica primero y los kilos después.', 'Lo difícil es empezar. Ya casi lo tienes.', 'Entrenar hoy es invertir en cómo te vas a sentir mañana.', 'Un paso más que ayer. Eso es progresar.', 'Respira, concéntrate y ve serie a serie.', 'Tu constancia es tu mejor herramienta.', 'Haz lo de hoy y deja que el tiempo haga el resto.', 'Hoy no compites con nadie, solo contigo.', 'Buen día para una buena sesión. Tú puedes.', 'La motivación te trae, el hábito te mantiene.', 'Hidrátate, calienta y a disfrutar.', 'Pequeños avances cada día se convierten en grandes cambios.', 'Si hoy cuesta, hoy cuenta aún más.', 'Tu entrenador cuenta contigo. ¡Vamos!', 'Concentración en cada serie. Calidad antes que cantidad.', 'Sal de la sesión con la sensación de haber dado lo mejor.', 'Un buen entreno empieza con un buen calentamiento.', 'No busques la sesión perfecta, busca la sesión hecha.', 'Hoy entrenas para ser más fuerte, más ágil y más sano.', 'Cuando termines te sentirás mejor que ahora.', 'Disfruta del proceso, los resultados llegan.', 'Una sesión más hecha es una excusa menos.', 'Con calma y con ganas. Hoy toca entrenar.'];
const motiv = () => { const k = Math.floor(Date.now() / 864e5) + (me?.id ? me.id.charCodeAt(0) + me.id.charCodeAt(3) : 0); return MOTIV[k % MOTIV.length]; };
const WDN = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'], WABB = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const QUOTES = ['Disciplina hoy, libertad mañana.', 'Poco a poco, pero sin parar.', 'La constancia le gana al talento.', 'Un día más, una serie más.', 'Hazlo con ganas y con cabeza.', 'El progreso se construye en silencio.', 'Cada sesión suma.', 'Entrena fuerte, descansa mejor.', 'Lo que haces hoy cuenta mañana.', 'Sin prisa, pero sin pausa.', 'Hoy, mejor que ayer.', 'Tu constancia es tu mejor herramienta.'];
const quote = () => QUOTES[(Math.floor(Date.now() / 864e5) + (me?.id ? me.id.charCodeAt(1) : 0)) % QUOTES.length];
const PAUSE_SVG = '<svg class="icop" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
const PLAY_SVG = '<svg class="icop" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
const CLOCK_SVG = '<svg class="icop line" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const ICON = { leaf: '<path d="M5 19c0-8 6-14 14-14 0 8-6 14-14 14zM5 19l7-7"/>', walk: '<circle cx="12" cy="5" r="2"/><path d="M12 8v6l-3 6M12 14l3 6M9 11l3-3 3 3"/>', stretch: '<circle cx="12" cy="5" r="2"/><path d="M12 8v6M5 9l7 2 7-2M12 14l-4 6M12 14l4 6"/>' };
const fdMes = s => new Date(s + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
// Descripciones con formato sencillo: **negrita**, _cursiva_, listas con "- " o "1. " y apartados con línea en blanco (siempre se escapa el HTML)
const fmtRich = t => {
  const inl = s => esc(s).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/(^|[\s(¿¡])_([^_\n]+)_(?=$|[\s.,;:!?)])/g, '$1<i>$2</i>');
  const out = []; let para = [], list = null;
  const flushP = () => { if (para.length) { out.push('<p>' + para.map(inl).join('<br>') + '</p>'); para = []; } };
  const flushL = () => { if (list) { out.push(`<${list.t}>` + list.i.map(x => '<li>' + inl(x) + '</li>').join('') + `</${list.t}>`); list = null; } };
  String(t || '').replace(/\r/g, '').split('\n').forEach(raw => {
    const l = raw.trimEnd(), ul = l.match(/^\s*[-•]\s+(.*)$/), ol = l.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ul || ol) { flushP(); const tp = ul ? 'ul' : 'ol'; if (list && list.t !== tp) flushL(); (list ??= { t: tp, i: [] }).i.push((ul || ol)[1]); }
    else if (!l.trim()) { flushP(); flushL(); }
    else { flushL(); para.push(l); }
  });
  flushP(); flushL(); return out.join('');
};
const FMTBAR = '<div class="fmtbar"><button type="button" data-fmt="b" aria-label="Negrita"><b>B</b></button><button type="button" data-fmt="i" aria-label="Cursiva"><i>I</i></button><button type="button" data-fmt="l">• Lista</button><small class="muted">Línea en blanco = nuevo apartado</small></div>';
document.addEventListener('click', e => {
  const b = e.target.closest('[data-fmt]'); if (!b) return;
  const ta = b.closest('form')?.querySelector('textarea[name="d"]'); if (!ta) return;
  e.preventDefault();
  const s = ta.selectionStart, en = ta.selectionEnd, v = ta.value, sel = v.slice(s, en), k = b.dataset.fmt;
  if (k === 'b' || k === 'i') { const m = k === 'b' ? '**' : '_', t = sel || 'texto'; ta.value = v.slice(0, s) + m + t + m + v.slice(en); ta.selectionStart = s + m.length; ta.selectionEnd = s + m.length + t.length; }
  else { const ls = v.lastIndexOf('\n', s - 1) + 1, nl = v.indexOf('\n', en), le = nl === -1 ? v.length : nl, blk = v.slice(ls, le).split('\n').map(l => l.startsWith('- ') ? l.slice(2) : '- ' + l).join('\n'); ta.value = v.slice(0, ls) + blk + v.slice(le); ta.selectionStart = ls; ta.selectionEnd = ls + blk.length; }
  ta.focus();
});
document.addEventListener('click', e => { document.querySelectorAll('details.dmenu[open]').forEach(d => { if (!d.contains(e.target)) d.removeAttribute('open'); }); });
const RACT = [['movilidad', 'Movilidad', '10–15 min', 'leaf'], ['caminar', 'Camina', '30–60 min', 'walk'], ['estiramientos', 'Estira', '10–15 min', 'stretch']];
const dAdd = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('sv-SE'); };
const restCard = (i, isToday, date, RC) => { const can = date <= today(); return `<div class="dc rest ${isToday ? 'today' : ''}" id="dc_r${i}"><div class="dct"><span>${WDN[i]}</span></div><h3>Descanso</h3><p class="rt">${isToday ? 'Hoy toca recuperar. Si te apetece, marca una actividad.' : 'Movilidad, caminar o estirar.' + (can ? ' Toca para marcarlo.' : '')}</p><div class="rtiles">${RACT.map(([key, lab, min, ic]) => { const dn = RC.has(date + '|' + key), tg = can ? 'button' : 'div'; return `<${tg} ${can ? `type="button" aria-pressed="${dn}" aria-label="${lab}, ${min}${dn ? ', hecho' : ''}"` : ''} class="rtl ${dn ? 'done' : ''}" ${can ? `data-rest="${key}" data-date="${date}"` : ''}><span class="ric"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[ic]}</svg></span><span class="rtx"><b>${lab}</b><small>${min}</small></span><span class="rck" aria-hidden="true">${dn ? '✓' : ''}</span></${tg}>`; }).join('')}</div></div>`; };
function dayCard(d, sidMap, isToday, pos) {
  const ex = [...(d.workout_exercises || [])].sort((a, b) => a.exercise_order - b.exercise_order), done = !!sidMap[d.id];
  const li = ex.slice(0, 3).map(x => `<li><span>${esc(x.exercises?.name || '')}</span><b>${x.sets}×${x.track_mode === 'time' ? fmtTime(x.duration_target) : x.reps_min + '–' + x.reps_max}</b></li>`).join('');
  return `<div class="dc ${done ? 'done' : ''} ${isToday ? 'today' : ''}" id="dc_${d.id}"><div class="dct"><span>${esc(d.day_name)}</span>${done ? '<em class="ok">✓ Hecha</em>' : ''}</div><h3>${esc(cleanTitle(d))}</h3><p class="dcs dmeta">${esc(sessionMeta(d).txt)}</p><ul>${li}</ul>${ex.length > 3 ? `<small>+${ex.length - 3} más</small>` : ''}${done ? `<a class="btn" href="#/ver/${sidMap[d.id]}">Ver sesión</a>` : `<a class="btn" href="#/sesion/${d.id}">Empezar sesión</a>`}</div>`;
}
// ---------- v113 · MOVER SESIÓN DENTRO DE LA SEMANA (desde v121 solo entrenador) ----------
// Solo cambia day_name/day_order de la fila workout_days: el id no cambia,
// así que ejercicios, sesión registrada y series quedan intactos. Una sesión
// completada no se mueve (su día es historial). Si el día destino tiene otra
// sesión pendiente, se intercambian; si la tiene completada, se bloquea.
const moveDayPlan = (days, doneSet, day, targetIdx) => {
  if (wdIdx(day.day_name) === targetIdx) return { kind: 'same' };
  const occ = (days || []).filter(x => x.id !== day.id && wdIdx(x.day_name) === targetIdx);
  if (occ.some(x => doneSet.has(x.id))) return { kind: 'blocked', occupant: occ.find(x => doneSet.has(x.id)) };
  if (occ.length) return { kind: 'swap', occupant: occ[0] };
  return { kind: 'move' };
};
async function moveDayInWeek(day, occupant, targetIdx) {
  const targetName = WDN[targetIdx], fromName = day.day_name, fromOrder = day.day_order;
  const r = await sb.rpc('move_day_in_week', { p_day: day.id, p_target: targetName });
  if (!r.error) return r.data;
  if (!(r.error.code === 'PGRST202' || /could not find.*move_day_in_week|schema cache/i.test(r.error.message || ''))) throw r.error;
  // RPC aún sin ejecutar en Supabase: el entrenador puede por RLS directa;
  // el cliente no (workout_days es solo lectura para él) y se le explica.
  if (me.role !== 'TRAINER') throw new Error('VM-MOVE-SQL');
  try {
    if (occupant) await ok(sb.from('workout_days').update({ day_name: fromName, day_order: fromOrder }).eq('id', occupant.id));
    await ok(sb.from('workout_days').update({ day_name: targetName, day_order: targetIdx + 1 }).eq('id', day.id));
  } catch (e) {
    if (occupant) { try { await ok(sb.from('workout_days').update({ day_name: targetName, day_order: occupant.day_order }).eq('id', occupant.id)); } catch (_) {} }
    throw e;
  }
  return occupant ? 'swapped' : 'moved';
}
function moveDayModal({ day, days, doneSet, weekStart, onDone }) {
  if (doneSet.has(day.id)) { toast('Esa sesión ya está completada: su día queda como historial y no se mueve.'); return; }
  const ws0 = String(weekStart || '').slice(0, 10), wsIdx = ws0 ? (new Date(ws0 + 'T12:00:00').getDay() + 6) % 7 : 0;
  const dateOf = k => ws0 ? dAdd(ws0, (k - wsIdx + 7) % 7) : '';
  const rows = WDN.map((nm, k) => {
    const plan = moveDayPlan(days, doneSet, day, k), dt = dateOf(k);
    const when = dt ? fdMes(dt) + (dt === today() ? ' · Hoy' : dt < today() ? ' · ya pasó' : '') : '';
    const st = plan.kind === 'same' ? 'Ya está aquí'
      : plan.kind === 'blocked' ? `Ocupado: ${cleanTitle(plan.occupant)} (completada)`
      : plan.kind === 'swap' ? `Intercambiar con ${cleanTitle(plan.occupant)}`
      : 'Libre · descanso';
    const dis = plan.kind === 'same' || plan.kind === 'blocked';
    return `<button type="button" class="mvday ${plan.kind}" data-mvk="${k}" ${dis ? 'disabled' : ''} aria-label="Mover al ${nm}${when ? ', ' + when : ''}. ${esc(st)}"><span class="mvd"><b>${nm}</b><small>${when}</small></span><span class="mvs">${esc(st)}</span></button>`;
  }).join('');
  const m = modal(`<h3>⇄ Mover sesión de día</h3>
   <p class="muted">«${esc(cleanTitle(day))}» está el <b>${esc(day.day_name)}</b>. Elige el nuevo día de esta semana. No se pierde nada: los ejercicios y tus registros se quedan igual, solo cambia el día.</p>
   <div class="mvlist">${rows}</div><p class="err" id="mverr" role="alert"></p>`);
  m.querySelectorAll('[data-mvk]').forEach(b => b.onclick = async () => {
    const k = +b.dataset.mvk, plan = moveDayPlan(days, doneSet, day, k);
    m.querySelectorAll('[data-mvk]').forEach(x => x.disabled = true);
    b.querySelector('.mvs').textContent = 'Moviendo…';
    try {
      const res = await moveDayInWeek(day, plan.occupant || null, k);
      m.remove();
      toast(res === 'swapped' ? `Intercambiado: «${cleanTitle(day)}» pasa al ${WDN[k].toLowerCase()}` : `«${cleanTitle(day)}» pasa al ${WDN[k].toLowerCase()} ✓`);
      if (onDone) onDone();
    } catch (e) {
      console.error(e);
      m.querySelectorAll('[data-mvk]').forEach(x => { const p = moveDayPlan(days, doneSet, day, +x.dataset.mvk); x.disabled = p.kind === 'same' || p.kind === 'blocked'; });
      m.querySelector('#mverr').textContent = e.message === 'VM-MOVE-SQL'
        ? 'Falta activar el cambio de día en el servidor. Avísale a Víctor y lo deja listo; tu sesión no se ha movido.'
        : 'No se ha podido mover. Comprueba tu conexión e inténtalo de nuevo; tu sesión sigue donde estaba.';
    }
  });
}
// ---------- CIERRE DE SESIÓN: animación y récords ----------
async function finishScreen(rows, ex, sid, opts = {}) {
  const byEx = Object.fromEntries(ex.map(x => [x.id, x])), vol = rows.reduce((t, r) => t + (r.weight && r.reps ? r.weight * r.reps : 0), 0);
  let recs = [];
  try {
    const ids = [...new Set(ex.map(x => x.exercise_id))];
    const H = await allRows(() => sb.from('set_logs').select('weight,reps,variant,workout_exercises!inner(exercise_id),workout_sessions!inner(client_id,completed)').in('workout_exercises.exercise_id', ids).eq('workout_sessions.client_id', me.id).eq('workout_sessions.completed', true).neq('session_id', sid));
    const best = {}; H.forEach(l => { if (!l.weight || !l.reps || parseVariant(l.variant).type === 'calentamiento') return; const e = l.workout_exercises.exercise_id, v = l.weight * (1 + Math.min(l.reps, 12) / 30); if (!(best[e] >= v)) best[e] = v; });
    const cur = {}; rows.forEach(r => { if (!r.weight || !r.reps || r.set_type === 'calentamiento' || parseVariant(r.variant).type === 'calentamiento') return; const x = byEx[r.workout_exercise_id], v = r.weight * (1 + Math.min(r.reps, 12) / 30); if (!cur[x.exercise_id] || v > cur[x.exercise_id].v) cur[x.exercise_id] = { v, w: r.weight, r: r.reps, name: x.exercises.name }; });
    recs = Object.entries(cur).filter(([e, c]) => best[e] && c.v > best[e] + 0.01).map(([e, c]) => `${c.name}: ${c.w} kg × ${c.r} · nuevo récord personal`).slice(0, 5);
  } catch (er) { console.error(er); }
  const perEx = ex.map(x => { const rs = rows.filter(r => r.workout_exercise_id === x.id); if (!rs.length) return null;
    const reps = rs.reduce((n, r) => n + (+r.reps || 0), 0), secs = rs.reduce((n, r) => n + (+r.duration_seconds || 0), 0), top = Math.max(0, ...rs.map(r => +r.weight || 0));
    return { name: x.exercises.name, detail: `${rs.length} serie${rs.length === 1 ? '' : 's'}${reps ? ' · ' + reps + ' reps' : ''}${secs ? ' · ' + fmtClock(secs) : ''}${top ? ' · máx. ' + fmtKg(top) + ' kg' : ''}` }; }).filter(Boolean);
  let nextHtml = '';
  try {
    const [weeks, doneSes] = await Promise.all([
      ok(sb.from('workout_weeks').select('week_start,workout_days(id,day_name,title)').eq('client_id', me.id)),
      allRows(() => sb.from('workout_sessions').select('workout_day_id').eq('client_id', me.id).eq('completed', true))]);
    const doneIds = new Set(doneSes.map(s => s.workout_day_id)); if (opts.dayId) doneIds.add(opts.dayId);
    const dated = weeks.flatMap(w => (w.workout_days || []).map(d => { const k = wdIdx(d.day_name), wsIdx = (new Date(String(w.week_start).slice(0, 10) + 'T12:00:00').getDay() + 6) % 7;
      return { ...d, date: k < 0 ? String(w.week_start).slice(0, 10) : dAdd(String(w.week_start).slice(0, 10), (k - wsIdx + 7) % 7) }; })).sort((x, y) => x.date.localeCompare(y.date));
    const tomorrow = dAdd(today(), 1), tmDay = dated.find(d => d.date === tomorrow), next = dated.find(d => d.date > today() && !doneIds.has(d.id));
    const when = d => d.date === tomorrow ? 'Mañana' : WDN[wdIdx(d.day_name)] || 'Próxima sesión';
    nextHtml = `<div class="finnext"><b>${tmDay ? 'Mañana toca: ' + esc(cleanTitle(tmDay)) : 'Mañana toca descanso'}</b><span>${next ? (next.date === tomorrow ? 'La tienes programada en Inicio al abrir la app.' : 'Siguiente sesión: ' + esc(when(next)) + ' · ' + esc(cleanTitle(next)) + '.') : 'Tu entrenador programará la siguiente semana.'}</span></div>`;
  } catch (er) { console.error(er); nextHtml = '<div class="finnext"><b>Descansa y come bien</b><span>Tu próxima sesión aparecerá en Inicio.</span></div>'; }
  let celebHtml='';
  try{
    const [ses,wks,logs]=await Promise.all([
      allRows(()=>sb.from('workout_sessions').select('id,workout_day_id,completed_at,started_at').eq('client_id',me.id).eq('completed',true)),
      allRows(()=>sb.from('workout_weeks').select('id,week_start,workout_days(id,title)').eq('client_id',me.id)),
      allRows(()=>sb.from('set_logs').select('session_id,weight,reps,duration_seconds,variant,workout_exercises(exercise_id,exercises(name,category)),workout_sessions!inner(client_id,completed,started_at,completed_at,workout_day_id)').eq('workout_sessions.client_id',me.id).eq('workout_sessions.completed',true)).catch(()=>[])]);
    const after=v105Progress(ses,wks,logs);
    const before=v105Progress(ses.filter(x=>x.id!==sid),wks,logs.filter(l=>l.session_id!==sid));
    let seen=[];try{seen=JSON.parse(localStorage.getItem('vm_celebrated_'+me.id)||'[]')}catch(e){}
    const cel=v106Celebration(before,after,seen);
    if(cel.keys.length){try{localStorage.setItem('vm_celebrated_'+me.id,JSON.stringify([...new Set([...seen,...cel.keys])]))}catch(e){}}
    celebHtml=v106CelebHtml(cel,after);
  }catch(er){console.error(er)}
  return new Promise(res => {
    const o = document.createElement('div'); o.className = 'fin';
    o.innerHTML = `<div class="fc"><div class="chk">✓</div><h2>¡Sesión completada!</h2>${opts.title ? `<p class="fintitle">${esc(opts.title)}${opts.rpe ? ' · esfuerzo ' + opts.rpe + '/10' : ''}</p>` : ''}<div class="fst"><div><b>${rows.length}</b><small>series</small></div><div><b>${perEx.length}</b><small>ejercicios</small></div>${vol ? `<div><b>${Math.round(vol)}</b><small>kg de volumen</small></div>` : ''}</div>${celebHtml}<div class="finsum"><b>Lo que has hecho</b>${perEx.map(x => `<div class="finrow"><span>${esc(x.name)}</span><small>${esc(x.detail)}</small></div>`).join('')}</div>${recs.length ? `<div class="rec"><b>Nuevo récord personal</b>${recs.map(t => `<p>${esc(t)}</p>`).join('')}</div>` : ''}${nextHtml}<button type="button">CONTINUAR</button></div>`;
    document.body.appendChild(o);
    o.querySelector('button').onclick = () => { o.remove(); location.hash = '#/hist'; res(); };
  });
}

// ---------- REPRODUCTOR DE CIRCUITO ----------
function circuitPlayer(d, ex, s, cfg, preview) {
  const steps = circuitSteps(ex, cfg), totalWork = steps.filter(x => x.kind === 'work').length;
  const key = `circuit:${me.id}:${d.id}`, startKey = `vm_start:${me.id}:${d.id}`;
  let st = { i: -1, rows: [] };
  try { const raw = JSON.parse(localStorage.getItem(key) || 'null'); if (raw && Date.now() - raw.ts < 864e5) st = raw; } catch (e) {}
  if (!localStorage.getItem(startKey)) try { localStorage.setItem(startKey, new Date().toISOString()); } catch (e) {}
  let timer = null, endAt = 0, left = 0, paused = false, poseT = 0;
  const saveDraft = () => { try { localStorage.setItem(key, JSON.stringify({ ...st, ts: Date.now() })); } catch (e) {} };
  const beep = soft => { try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const ac = new AC(), o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = soft ? 520 : 880; g.gain.value = soft ? .05 : .12; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + (soft ? .18 : .35)); } catch (e) {} try { navigator.vibrate?.(soft ? 60 : [200, 100, 200]); } catch (e) {} };
  const stop = () => { if (timer) clearInterval(timer); timer = null; };
  const poseHtml = (name, cls) => { const p = poseFor(name) || libPoseFor(name); return p ? `<img class="cpose ${cls || ''}" data-poses="${p.join(',')}" src="${(window.POSES||{})[p[0]]||''}" alt="Avatar haciendo ${esc(name)}">` : ''; };
  const nextWork = from => steps.slice(from + 1).find(x => x.kind === 'work');
  function shell(inner) {
    window.scrollTo(0, 0); /* v91: cada paso empieza arriba, título entero */
    html(`<div class="circuit ${cfg.kind}"><a class="backlink" href="${preview?'#/base/'+d.id:'#/'}">← ${preview?'Volver a la base':'Inicio'}</a><div class="chead"><small>${cfg.kind === 'movilidad' ? 'Movilidad guiada' : 'Circuito HIIT'} · ${esc(d.day_name)}</small><h2>${esc(cleanTitle(d))}</h2><div class="sesprog"><i style="width:${totalWork ? st.rows.length / totalWork * 100 : 0}%"></i></div><small>${st.rows.length} de ${totalWork} ejercicios · ${cfg.rounds} ronda${cfg.rounds === 1 ? '' : 's'}</small></div>${inner}</div>`);
    /* v109: la vista previa no cambia el hash (sigues en #/base/<id>), así que
       pulsar «Volver a la base» no dispara hashchange y no pasaba nada.
       Se intercepta y se re-ejecuta route() a mano. */
    document.querySelectorAll('.circuit a[href^="#/base/"]').forEach(a=>a.onclick=e=>{e.preventDefault();stop();const target=a.getAttribute('href');if(location.hash===target)route();else location.hash=target;});
  }
  function intro() {
    stop();
    const mats = [...new Set(ex.flatMap(materialOf))], est = circuitEstimate(ex, cfg);
    shell(`<div class="card ccard"><h3>${preview?'Vista previa · ':''}${st.i >= 0 && !preview ? 'Sigue donde ibas' : '¿Empezamos?'}</h3>
     <p class="muted">${ex.length} ejercicios · ${cfg.rounds} ronda${cfg.rounds === 1 ? '' : 's'} · <b>unos ${fmtTime(est)}</b> en total. <b>Material:</b> ${mats.length ? esc(mats.join(' · ')) : 'sin material, solo tu cuerpo'}.</p>
     <button class="cbig cstart-top" id="cstart">▶ ${st.i >= 0 && !preview ? 'SEGUIR' : 'EMPEZAR'}${cfg.kind==='hiit'?' EL HIIT':''}</button>
     <ol class="clist">${ex.map(x => { const [easy, hard] = easyHard(x); return `<li><b>${esc(x.exercises.name)}</b><span>${x.track_mode === 'time' ? fmtTime(x.duration_target) : (x.reps_min === x.reps_max ? x.reps_max : x.reps_min + '–' + x.reps_max) + ' reps'} · descanso ${exRest(x)}s</span><small class="eh"><b>Más fácil:</b> ${esc(easy)}<br><b>Más exigente:</b> ${esc(hard)}</small></li>`; }).join('')}</ol>
     <p class="muted">Elige la versión que te vaya hoy: la app te guía paso a paso, trabaja, descansa y sigue.${preview?' Esto es solo una vista previa: no se guarda ninguna sesión.':''}</p></div>`);
    document.getElementById('cstart').onclick = () => go(st.i >= 0 && !preview ? st.i : 0);
  }
  function record(step, actual) {
    const x = step.x;
    const row = x.track_mode === 'time'
      ? { workout_exercise_id: x.id, set_number: step.round, duration_seconds: Math.max(1, Math.round(actual ?? x.duration_target)), variant: x.variant || null }
      : { workout_exercise_id: x.id, set_number: step.round, weight: 0, reps: Math.max(1,Math.round(actual ?? x.reps_max)), variant: x.variant || null };
    st.rows = st.rows.filter(r => !(r.workout_exercise_id === row.workout_exercise_id && r.set_number === row.set_number));
    st.rows.push(row);
  }
  function go(i) {
    stop(); paused = false; st.i = i; saveDraft();
    if (i >= steps.length) return endScreen();
    const step = steps[i], nw = nextWork(i);
    if (step.kind === 'rest') {
      const rpose=poseHtml(step.next.exercises.name);shell(`<div class="card ccard crest"><p class="ckick">Descanso · respira · ronda ${step.nextRound} de ${cfg.rounds}</p><h3 class="cname">Siguiente: ${esc(step.next.exercises.name)}</h3><div class="cstage${rpose?'':' nopose'}">${rpose||'<div class="cnopose" aria-hidden="true">🧘</div>'}</div><div class="ctimebar" role="progressbar" aria-label="Tiempo de descanso"><i id="ctimefill"></i></div><p class="ctimelab"><b id="ctime">${fmtClock(step.rest)}</b> de descanso</p><div class="cbtns chelp"><button type="button" class="ghost" ${infoAttrs(step.next.exercises.name, step.next.exercises.description, step.next.exercises.video_url, step.next.exercises.muscle_group)}>ⓘ Información</button>${videoBtn(step.next.exercises.video_url)}</div><div class="cbtns">${i > 0 ? '<button class="ghost" id="cback">← Anterior</button>' : ''}<button class="ghost" id="cpause">Pausa</button><button id="cskip">Empezar ya</button></div><button class="ghost cend" id="cfinish">Terminar aquí</button></div>`);
      startCount(step.rest, () => { beep(cfg.kind === 'movilidad'); go(i + 1); });
    } else {
      const x = step.x, isTime = x.track_mode === 'time', wpose = poseHtml(x.exercises.name);
      shell(`<div class="card ccard"><p class="ckick">Ronda ${step.round} de ${cfg.rounds} · Ejercicio ${step.idx + 1} de ${ex.length}</p><h3 class="cname">${esc(x.exercises.name)}</h3><div class="cstage${wpose?'':' nopose'}">${wpose||'<div class="cnopose" aria-hidden="true">🏋️</div>'}</div>${isTime ? `<div class="ctimebar" role="progressbar" aria-label="Tiempo del ejercicio"><i id="ctimefill"></i></div><p class="ctimelab"><b id="ctime">${fmtClock(x.duration_target)}</b> · sigue el movimiento</p>` : `<p class="ctimelab crepslab"><b>${x.reps_min === x.reps_max ? x.reps_max : x.reps_min + '–' + x.reps_max}</b> repeticiones</p>`}${cleanNote(x) ? `<p class="quote">${esc(cleanNote(x))}</p>` : ''}${isTime ? '' : `<div class="creps"><span>Hechas:</span><button type="button" class="ghost" id="crepminus" aria-label="Una menos">−</button><b id="crepval">${x.reps_max}</b><button type="button" class="ghost" id="crepplus" aria-label="Una más">+</button></div>${cfg.kind === 'movilidad' ? '<p class="muted">Mantén la postura · respira despacio</p>' : ''}`}<p class="cnext">${nw ? `Siguiente: <b>${esc(nw.x.exercises.name)}</b>` : 'Último ejercicio 💪'}</p><div class="cbtns">${isTime ? '<button class="ghost" id="cpause">Pausa</button>' : ''}<button id="cdone">${isTime ? 'Hecha' : '✓ Hecha'}</button><button class="ghost" id="cskip">Saltar</button></div><div class="cbtns chelp"><button type="button" class="ghost" ${infoAttrs(x.exercises.name, x.exercises.description, x.exercises.video_url, x.exercises.muscle_group)}>ⓘ Información</button>${videoBtn(x.exercises.video_url)}${i > 0 ? '<button class="ghost" id="cback">← Anterior</button>' : ''}<button class="ghost cend" id="cfinish">Terminar aquí</button></div></div>`);
      poseT = Date.now();
      if (isTime) startCount(x.duration_target, () => { record(step); beep(cfg.kind === 'movilidad'); go(i + 1); });
      else startPose();
      let actualReps=x.reps_max; const rv=document.getElementById('crepval'); if(rv){document.getElementById('crepminus').onclick=()=>{actualReps=Math.max(1,actualReps-1);rv.textContent=actualReps};document.getElementById('crepplus').onclick=()=>{actualReps=Math.min(200,actualReps+1);rv.textContent=actualReps}}
      document.getElementById('cdone').onclick = () => { const actual = isTime ? Math.max(1, x.duration_target - left) : actualReps; record(step, actual); beep(cfg.kind === 'movilidad'); go(i + 1); };
    }
    const sk = document.getElementById('cskip'); if (sk) sk.onclick = () => { if (step.kind === 'work') { st.rows = st.rows.filter(r => !(r.workout_exercise_id === step.x.id && r.set_number === step.round)); saveDraft(); } go(i + 1); };
    const bk = document.getElementById('cback'); if (bk) bk.onclick = () => go(i - 1);
    const fn = document.getElementById('cfinish'); if (fn) fn.onclick = () => { if (confirm('¿Terminar el circuito aquí y guardar lo hecho?')) endScreen(); };
    const pb = document.getElementById('cpause');
    if (pb) pb.onclick = () => { paused = !paused; pb.textContent = paused ? 'Seguir' : 'Pausa'; if (!paused) endAt = Date.now() + left * 1000; };
  }
  function flipPose() { if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const img = document.querySelector('.cpose[data-poses]'); if (!img) return;
    const p = img.dataset.poses.split(','); if (p.length < 2) return;
    if (Date.now() - poseT >= 1200) { poseT = Date.now(); const cur = img.dataset.cur === p[1] ? p[0] : p[1]; img.dataset.cur = cur; img.src = (window.POSES||{})[cur] || ''; }
  }
  function startPose() { stop(); poseT = Date.now(); timer = setInterval(flipPose, 200); }
  function startCount(sec, done) {
    stop(); left = sec; endAt = Date.now() + sec * 1000; poseT = Date.now();
    timer = setInterval(() => {
      if (!document.querySelector('.circuit')) { stop(); return; }
      flipPose(); if (paused) return;
      left = Math.ceil((endAt - Date.now()) / 1000);
      const el = document.getElementById('ctime'); if (el) el.textContent = fmtClock(Math.max(0, left)); const fill=document.getElementById('ctimefill'); if(fill) fill.style.width=Math.max(0,Math.min(100,left/sec*100))+'%';
      if (left <= 0) { stop(); done(); }
    }, 200);
  }
  function endScreen() {
    stop();
    if(preview){shell(`<div class="card ccard"><img class="cpose" src="${(window.POSES||{})['pulgar-arriba-v']||''}" alt="Avatar de Víctor con el pulgar arriba"><h3>Fin de la vista previa</h3><p class="muted">Has hecho ${st.rows.length} de ${totalWork} ejercicios. No se ha guardado nada.</p><a class="btn cbig cstart-top" href="#/base/${d.id}">← Volver a la base</a></div>`);return;}
    shell(`<div class="card ccard"><img class="cpose" src="${(window.POSES||{})['pulgar-arriba-v']||''}" alt="Avatar de Víctor con el pulgar arriba"><h3>¡Circuito terminado!</h3><button type="button" class="ghost" id="cbackend">← Volver al circuito</button><p class="muted">Has hecho ${st.rows.length} de ${totalWork} ejercicios.</p><form id="cform"><b>¿Cómo te has sentido? <span class="opt">(opcional)</span></b><div class="rpe">${Array.from({ length: 10 }, (_, i) => `<label><input type="radio" name="rpe" value="${i + 1}"><span style="--h:${130 - i * 13}">${RPE[i][0]}<small>${i + 1}</small></span></label>`).join('')}</div><p class="rl muted">Puedes finalizar sin marcarlo.</p>${obsChipsHtml()}<textarea name="obs" maxlength="2000" placeholder="¿Cómo ha ido? (opcional)"></textarea><p class="err" id="cerr" role="alert"></p><button class="cbig">FINALIZAR SESIÓN</button></form></div>`);
    const cbe = document.getElementById('cbackend'); if (cbe) cbe.onclick = () => go(Math.max(0, steps.length - 1));
    bindObsChips(document.getElementById('cform'));
    document.getElementById('cform').onsubmit = async ev => {
      ev.preventDefault(); const f = new FormData(ev.target), rpe = +f.get('rpe') || null, E = document.getElementById('cerr');
      if (!st.rows.length) { E.textContent = 'No hay ejercicios hechos que guardar.'; return; }
      const btn = ev.target.querySelector('button'); btn.disabled = true; btn.textContent = 'Guardando...';
      const payload = { client_id: me.id, workout_day_id: d.id, started_at: s?.started_at || localStorage.getItem(startKey) || new Date().toISOString(), completed_at: new Date().toISOString(), rpe, observations: f.get('obs').trim() || null, rows: st.rows, gone_ids: (s?.set_logs || []).filter(l => !st.rows.some(r => r.workout_exercise_id === l.workout_exercise_id && r.set_number === l.set_number)).map(l => l.id), queued_at: new Date().toISOString() };
      try {
        const sid = await saveSession(payload);
        try { localStorage.removeItem(key); localStorage.removeItem(startKey); } catch (e) {}
        await finishScreen(st.rows, ex, sid, { dayId: d.id, rpe, title: cleanTitle(d) });
      } catch (er) {
        console.error(er);
        if (isNetErr(er)) { const q = readQueue().filter(p => p.workout_day_id !== d.id); q.push(payload); writeQueue(q); try { localStorage.removeItem(key); localStorage.removeItem(startKey); } catch (e) {} toast('Sin cobertura: sesión guardada en tu móvil. Se enviará sola al recuperar conexión.'); location.hash = '#/'; return; }
        E.textContent = 'No se ha podido guardar. Comprueba tu conexión e inténtalo de nuevo.'; btn.disabled = false; btn.textContent = 'FINALIZAR SESIÓN';
      }
    };
  }
  intro();
}

const C = {
  async home(h) {
    const hr = +new Date().toLocaleString('es-ES', { timeZone: tz, hour: 'numeric', hour12: false }), sal = hr < 13 ? 'Buenos días' : hr < 21 ? 'Buenas tardes' : 'Buenas noches';
    if (!me.trainer_id) { html(`<div class="hero"><small>${sal}</small><h2>${esc(me.nombre)}</h2><p>Aún no tienes entrenador asignado. Abre el enlace de invitación que te ha enviado Víctor o pégalo aquí.</p><form id="invf"><label class="flab">Enlace o código de invitación<input name="code" required placeholder="Pega aquí tu enlace"></label><button>Vincular mi cuenta</button><p class="err" id="inve"></p></form></div>`);
      document.getElementById('invf').onsubmit=async ev=>{ev.preventDefault();const code=inviteCode(new FormData(ev.target).get('code'));const r=await sb.rpc('accept_invitation',{p_code:code});if(r.error){document.getElementById('inve').textContent='Esa invitación no es válida o ha caducado. Pide un enlace nuevo a Víctor.';return}me=null;boot()}; return; }
    const feeNoticePromise = loadMyFeeNotice();
    let ws,ses,vol,rc,cks,offline=false; try{ [ws, ses, vol, rc, cks] = await Promise.all([
      ok(sb.from('workout_weeks').select('*,workout_days(id,day_name,title,day_order,workout_exercises(exercise_order,sets,reps_min,reps_max,track_mode,duration_target,variant,trainer_notes,exercises(name)))').eq('client_id', me.id)),
      allRows(() => sb.from('workout_sessions').select('id,workout_day_id,completed_at,rpe').eq('client_id', me.id).eq('completed', true).order('completed_at', { ascending: false })),
      allRows(() => sb.from('set_logs').select('weight,reps,duration_seconds,variant,workout_exercises(exercises(category,muscle_group)),workout_sessions!inner(client_id,completed,started_at,workout_day_id)').eq('workout_sessions.client_id', me.id).eq('workout_sessions.completed', true)),
      ok(sb.from('rest_checks').select('check_date,activity').eq('client_id', me.id)).catch(() => []),
      fetchCheckins(me.id)]); try{localStorage.setItem('vm_home_'+me.id,JSON.stringify({ts:Date.now(),ws,ses,rc,cks}))}catch(e){}
    }catch(e){ const cached=(()=>{try{return JSON.parse(localStorage.getItem('vm_home_'+me.id)||'null')}catch(er){return null}})(); if(!cached)throw e; offline=true;ws=cached.ws;ses=cached.ses;vol=[];rc=cached.rc;cks=cached.cks; }
    chronoWeeks(ws);
    const RC = new Set((rc || []).map(r => r.check_date + '|' + r.activity));
    const dOnly = v => String(v || '').slice(0, 10), cw = weekContaining(ws), wn = h && h[0] === 'sem' ? +h[1] : 0, sorted = [...ws].sort((a, b) => a.week_number - b.week_number), ad = adherence(ws, ses);
    /* v120 · Inicio: semana con % -> carrusel de días -> próximas sesiones -> volumen.
       Inicio abre en la semana calendario actual. Si el lunes de hoy
       no tiene semana, estado «semana nueva sin programar»: la anterior solo
       se ve navegando con ‹, nunca como actual. Sin escribir datos. */
    const selWk = wn ? (ws.find(x => x.week_number === wn) || cw) : cw;
    const st = stat(ws, ses, selWk), sid = Object.fromEntries(ses.map(s => [s.workout_day_id, s.id]));
    const curMon = monday(today()), byStart = [...ws].sort((a, b) => dOnly(a.week_start) < dOnly(b.week_start) ? -1 : 1);
    const prevWk = [...byStart].reverse().find(x => dOnly(x.week_start) < curMon) || null;
    const futWk = byStart.find(x => dOnly(x.week_start) > today()) || null;
    const i = sorted.findIndex(x => x.id === st.w?.id), pv = sorted[i - 1], nx = sorted[i + 1], pct = st.days?.length ? Math.round(st.done / st.days.length * 100) : 0;
    const isCur = st.w?.id === cw?.id, ws0 = dOnly(st.w?.week_start), sIdx = st.w ? (new Date(ws0 + 'T12:00:00').getDay() + 6) % 7 : 0, order = Array.from({ length: 7 }, (_, n) => (sIdx + n) % 7), tdate = today();
    /* HOY: por fecha exacta si la semana la contiene; si es la semana por defecto
       (la que la app presenta como vigente aunque week_start venga desfasado o
       con hora), por día de semana. Navegando a otra semana no se marca. */
    const wdate = k => dAdd(ws0, (k - sIdx + 7) % 7), tdi = st.w ? (order.find(k => wdate(k) === tdate) ?? -1) : -1;
    const tdDay = st.days?.find(d => { const k = wdIdx(d.day_name); return k >= 0 && k === tdi; });
    const first = String(me.nombre || '').split(' ')[0];
    const sub = !st.w ? '' : (!isCur || tdi < 0) ? `Revisando la semana ${st.w.week_number}.` : !tdDay ? 'Descansar también es parte del plan.' : st.doneSet.has(tdDay.id) ? 'Hoy ya has cumplido. Ahora toca recuperar.' : motiv();
    const items = [];
    if (st.w) {
      for (const k of order) { const ds = st.days.filter(x => wdIdx(x.day_name) === k); if (ds.length) ds.forEach(d => items.push({ wd: k, key: d.id, html: dayCard(d, sid, tdi === k, st.days.findIndex(x => x.id === d.id)), done: st.doneSet.has(d.id) })); else items.push({ wd: k, key: 'r' + k, html: restCard(k, tdi === k, wdate(k), RC), rest: true }); }
      st.days.filter(x => wdIdx(x.day_name) < 0).forEach(d => items.push({ wd: -1, key: d.id, html: dayCard(d, sid, false), done: st.doneSet.has(d.id) }));
    }
    const bar = !st.w ? '' : `<div class="wbar"><div class="wrow"><a class="wnav ${pv ? '' : 'off'}" href="#/sem/${(pv || st.w).week_number}" aria-label="Semana anterior">‹</a><div class="wdays">${order.map(k => { const l = WDL[k], it = items.find(x => x.wd === k), est = it.rest ? 'descanso' : it.done ? 'entreno completado' : 'entreno pendiente'; return `<button type="button" class="wdi ${it.rest ? 'rest' : it.done ? 'dn' : 'has'} ${tdi === k ? 'td' : ''}" data-wd="${k}" data-goto="${it.key}" aria-label="${WDN[k]}: ${est}${tdi === k ? ', hoy' : ''}"><span class="wc" aria-hidden="true">${l}</span><small>${WABB[k]}</small></button>`; }).join('')}</div><a class="wnav ${nx ? '' : 'off'}" href="#/sem/${(nx || st.w).week_number}" aria-label="Semana siguiente">›</a></div><div class="wleg" aria-hidden="true"><span><i class="lg-has"></i>Entreno</span><span><i class="lg-dn"></i>Hecho</span><span><i class="lg-rest"></i>Descanso</span></div></div>`;
    const wk3 = !st.w ? '' : `<section class="wkline wkprem" aria-label="Progreso de la semana"><div class="wkprem-top"><div><b>${isCur ? 'Esta semana' : 'Semana ' + st.w.week_number}</b><small>${st.done} de ${st.days.length} sesiones${ad.streak >= 2 ? ` · 🔥 racha ${ad.streak} días` : ''}</small></div><span class="wkpct">${pct}%</span></div><div class="wkprog" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${pct}% de la semana"><i style="width:${pct}%"></i></div><div class="wkdots" aria-hidden="true">${st.days.map(d=>`<i class="${st.doneSet.has(d.id)?'on':''}"></i>`).join('')}</div></section>`;
    const pend = (st.days || []).filter(d => !st.doneSet.has(d.id)).sort((x, y) => { const p = wdIdx(x.day_name), q = wdIdx(y.day_name); return (p < 0 ? 9 : p) - (q < 0 ? 9 : q); });
    const rng = arr => arr.length ? (Math.min(...arr) === Math.max(...arr) ? `${Math.min(...arr)}` : `${Math.min(...arr)}–${Math.max(...arr)}`) : '';
    const ps = pend.map(d => `<div class="psrow"><a class="ps" href="#/sesion/${d.id}"><span class="pd">${esc((d.day_name || '').slice(0, 3))}</span><div><b>${esc(cleanTitle(d))}</b><small>${esc(sessionMeta(d).txt)}</small></div></a></div>`).join('');
    const qn = readQueue().length, feeNotice = offline ? null : await feeNoticePromise;
    const rangeTxt = fdMes(curMon) + ' – ' + fdMes(dAdd(curMon, 6));
    const newWeekHtml = `<section class="wkline wkprem" aria-label="Progreso de la semana"><div class="wkprem-top"><div><b>Esta semana</b><small>Sin sesiones programadas</small></div><span class="wkpct">0%</span></div><div class="wkprog" role="progressbar" aria-valuenow="0" aria-valuemin="0" aria-valuemax="100" aria-label="0% de la semana"><i style="width:0%"></i></div></section>
     <div class="wbar"><div class="wrow"><a class="wnav ${prevWk ? '' : 'off'}" href="#/sem/${(prevWk || {}).week_number || ''}" aria-label="Ver semana anterior">‹</a><div class="wdays">${[0,1,2,3,4,5,6].map(k => `<div class="wdi rest ${k === todayIdx() ? 'td' : ''}" aria-label="${WDN[k]}: sin programar${k === todayIdx() ? ', hoy' : ''}"><span class="wc" aria-hidden="true">${WDL[k]}</span><small>${WABB[k]}</small></div>`).join('')}</div><a class="wnav ${futWk ? '' : 'off'}" href="#/sem/${(futWk || {}).week_number || ''}" aria-label="Ver semana siguiente">›</a></div></div>
     <div class="card empty newweek"><b>Semana nueva, aún sin programar</b><p class="muted">Del ${rangeTxt} tu entrenador todavía no ha programado entrenos. No has terminado la semana: es que esta aún no está creada.</p>${futWk ? `<p class="muted">Tu próxima semana programada empieza el ${fdMes(dOnly(futWk.week_start))}.</p>` : ''}<div class="progact">${prevWk ? `<a class="btn ghost" href="#/sem/${prevWk.week_number}">‹ Ver la semana ${prevWk.week_number}</a>` : ''}${futWk ? `<a class="btn ghost" href="#/sem/${futWk.week_number}">Ver la semana ${futWk.week_number} ›</a>` : ''}</div></div>`;
    const volHtml = st.w ? volumeCard(vol, st.w, ws) : `<div class="card vol"><div class="vh"><b>Volumen esta semana</b></div><div class="vb"><div class="vl"><span class="big">0<small> kg</small></span></div><div class="vr"><small class="muted">Sin series registradas en esta semana.</small></div></div></div>`;
    html(`${offline?'<div class="card queuewarn">Sin conexión: estás viendo tu última semana guardada en el móvil.</div>':''}${qn ? `<div class="card queuewarn">Tienes ${qn} sesión${qn === 1 ? '' : 'es'} guardada${qn === 1 ? '' : 's'} en el móvil pendiente${qn === 1 ? '' : 'es'} de enviar. Se sincronizará sola al recuperar conexión.</div>` : ''}<div class="homefacil"><div class="greet"><div><p class="gsal">${sal},</p><h2>${esc(first)}</h2></div>${st.w ? `<span class="gwk">Semana ${st.w.week_number}</span>` : '<span class="gwk">Semana nueva</span>'}</div>${secHead('Tu semana', st.w ? 'Toca un día para ver su sesión o su descanso.' : 'Semana del ' + rangeTxt + '.')}
     ${st.w ? `${wk3}${bar}<div class="car" id="car">${items.map(x => x.html).join('')}</div><div class="dots" id="dots">${items.map((_, k) => `<i class="${k === 0 ? 'on' : ''}"></i>`).join('')}</div>` : newWeekHtml}</div>
     ${feeNoticeHtml(feeNotice)}
     ${reminderCardHtml(ses[0]?.completed_at)}
     ${secHead('Tus próximas sesiones', st.w ? (isCur ? 'Lo que te queda por hacer esta semana.' : 'Lo que quedó pendiente en la semana ' + st.w.week_number + '.') : 'Cuando tu entrenador programe la semana, aparecerán aquí.')}<div class="row pendhead"><h3>Sesiones pendientes</h3><a href="#/hist">Ver historial ›</a></div>${st.w ? (ps || `<p class="muted">${isCur ? 'No tienes sesiones pendientes esta semana. ¡Buen trabajo!' : 'No quedaron sesiones pendientes en la semana ' + st.w.week_number + '.'}</p>`) : '<p class="muted">Sin sesiones pendientes: esta semana aún no está programada.</p>'}
     ${secHead('Tu volumen','El trabajo total de la semana, de un vistazo.')}${volHtml}`);
    const car = document.getElementById('car'), dots = document.getElementById('dots');
    if (car) {
      const cs = [...car.children], bt = [...document.querySelectorAll('.wdi')], tk = (items.find(x => x.wd === tdi) || items.find(x => !x.done && !x.rest) || items[0])?.key, target = document.getElementById('dc_' + tk) || cs[0];
      /* v68 · centros en coordenadas de pantalla (getBoundingClientRect):
         offsetLeft es coordenada de página (incluye el margen que centra
         main en ventanas anchas) y mezclarlo con scrollLeft desplazaba el
         marco de día seleccionado respecto a la tarjeta centrada. */
      const carMid = () => { const r = car.getBoundingClientRect(); return r.left + r.width / 2; };
      if (target) { const r = target.getBoundingClientRect(); car.scrollLeft += (r.left + r.width / 2) - carMid(); }
      const mark = () => { let b = 0, bd = 1e9; const mid = carMid(); cs.forEach((c, k) => { const r = c.getBoundingClientRect(), dd = Math.abs(r.left + r.width / 2 - mid); if (dd < bd) { bd = dd; b = k; } }); [...dots.children].forEach((o, k) => o.classList.toggle('on', k === b)); bt.forEach(x => x.classList.toggle('sel', items[b] && +x.dataset.wd === items[b].wd)); };
      car.addEventListener('scroll', mark, { passive: true }); mark();
    }
    bindFeeNotice(feeNotice); bindReminder(); onboardingIfNew(ses.length);
    $app.onclick = async e => {
      const rb = e.target.closest('[data-rest]');
      if (rb) {
        if (rb.disabled) return; rb.disabled = true;
        const on = !rb.classList.contains('done'), date = rb.dataset.date, act = rb.dataset.rest; rb.classList.toggle('done', on); rb.setAttribute('aria-pressed', on); const ck = rb.querySelector('.rck'); if (ck) ck.textContent = on ? '✓' : '';
        try { if (on) await ok(sb.from('rest_checks').insert({ client_id: me.id, check_date: date, activity: act })); else await ok(sb.from('rest_checks').delete().eq('client_id', me.id).eq('check_date', date).eq('activity', act)); }
        catch (er) { console.error(er); rb.classList.toggle('done', !on); rb.setAttribute('aria-pressed', !on); if (ck) ck.textContent = !on ? '✓' : ''; toast('No se ha podido guardar. ¿Está ejecutada la migración de descansos?'); } finally { rb.disabled = false; }
        return;
      }
      const b = e.target.closest('[data-goto]'); if (b) document.getElementById('dc_' + b.dataset.goto)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    };
  },
  sem(h) { return C.home(h); },
  async hist() {
    const s = await allRows(() => sb.from('workout_sessions').select('id,workout_day_id,completed_at,rpe,workout_days(day_name,title,workout_weeks(id,week_number,week_start))').eq('client_id', me.id).eq('completed', true).order('completed_at', { ascending: false }));
    let statsHtml=''; const histWkNum = {};
    try{
      const [wks,logs]=await Promise.all([
        allRows(()=>sb.from('workout_weeks').select('id,week_number,week_start,workout_days(id,day_name,day_order,title)').eq('client_id',me.id)).catch(()=>[]),
        allRows(()=>sb.from('set_logs').select('weight,reps,duration_seconds,variant,workout_exercises(exercise_id,exercises(name,category)),workout_sessions!inner(client_id,completed,started_at,completed_at,workout_day_id)').eq('workout_sessions.client_id',me.id).eq('workout_sessions.completed',true)).catch(()=>[])]);
      chronoWeeks(wks); wks.forEach(w=>{histWkNum[w.id]=w.week_number});
      const ad=adherence(wks,s), prog=v105Progress(s,wks,logs);
      const now=new Date(), mes=s.filter(x=>{const d=new Date(x.completed_at);return d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth()}).length;
      const vol=prog.volume>=1000?((prog.volume/1000).toLocaleString('es-ES',{maximumFractionDigits:1})+' t'):(prog.volume.toLocaleString('es-ES')+' kg');
      const monOf=v=>{const d=new Date(v);if(isNaN(d))return null;d.setHours(12,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return d};
      const byWk={}; s.forEach(x=>{const m=monOf(x.completed_at);if(m)byWk[m.getTime()]=(byWk[m.getTime()]||0)+1});
      const wkKeys=Object.keys(byWk).map(Number).sort((a,b)=>a-b).slice(-8), maxW=Math.max(1,...wkKeys.map(n=>byWk[n]));
      const wkLab=k=>{const d=new Date(k);return d.getDate()+'/'+(d.getMonth()+1)};
      const chart=wkKeys.length?`<div class="card prem histchart"><div class="premhead"><h3>Sesiones por semana</h3><span>Últimas ${wkKeys.length} ${wkKeys.length===1?'semana':'semanas'}</span></div><div class="bars" role="img" aria-label="${wkKeys.map(n=>'Semana del '+wkLab(n)+': '+byWk[n]+' sesiones').join(', ')}">${wkKeys.map(n=>`<div class="barcol"><b>${byWk[n]}</b><i style="height:${Math.max(8,Math.round(byWk[n]/maxW*100))}%"></i><small>${wkLab(n)}</small></div>`).join('')}</div></div>`:'';
      const best={};
      logs.forEach(l=>{if(String(l.variant||'').split('|').includes('calentamiento'))return;const w=+l.weight||0,r=+l.reps||0,name=l.workout_exercises?.exercises?.name;if(!name||w<=0||r<=0)return;if(!best[name]||w>best[name].w||(w===best[name].w&&r>best[name].r))best[name]={w,r}});
      const marks=Object.entries(best).sort((a,b)=>b[1].w-a[1].w).slice(0,3);
      const marksHtml=marks.length?`<div class="card prem"><div class="premhead"><h3>🏆 Mejores marcas</h3></div>${marks.map(([name,m])=>`<div class="markrow"><div><b>${esc(name)}</b><small>${m.w.toLocaleString('es-ES')} kg × ${m.r} reps</small></div><span class="markup" aria-hidden="true">↑</span></div>`).join('')}</div>`:'';
      const volWk={}; logs.forEach(l=>{if(String(l.variant||'').split('|').includes('calentamiento'))return;const w=+l.weight||0,r=+l.reps||0;if(w<=0||r<=0)return;const m=monOf(l.workout_sessions?.completed_at||l.workout_sessions?.started_at);if(m)volWk[m.getTime()]=(volWk[m.getTime()]||0)+w*r});
      const volKeys=Object.keys(volWk).map(Number).sort((a,b)=>a-b).slice(-8);
      const volLab=v=>v>=1000?((v/1000).toLocaleString('es-ES',{maximumFractionDigits:1})+' t'):(Math.round(v).toLocaleString('es-ES')+' kg');
      let volChart='';
      if(volKeys.length>=2){const mx=Math.max(...volKeys.map(k=>volWk[k])),W=320,H=110,px=i=>18+i*(W-36)/(volKeys.length-1),py=k=>H-22-(volWk[k]/mx)*(H-44);
       const pts=volKeys.map((k,i)=>px(i).toFixed(1)+','+py(k).toFixed(1)).join(' ');
       volChart=`<div class="card prem histvol"><div class="premhead"><h3>Volumen por semana</h3><span>${volLab(volWk[volKeys[volKeys.length-1]])} esta semana</span></div><svg class="voline" viewBox="0 0 ${W} ${H}" role="img" aria-label="${volKeys.map(k=>'Semana del '+wkLab(k)+': '+volLab(volWk[k])).join(', ')}"><polygon class="volarea" points="18,${H-22} ${pts} ${W-18},${H-22}"/><polyline class="volstroke" points="${pts}"/>${volKeys.map((k,i)=>`<circle class="voldot" cx="${px(i).toFixed(1)}" cy="${py(k).toFixed(1)}" r="4"/><text class="voltx" x="${px(i).toFixed(1)}" y="${H-6}" text-anchor="middle">${wkLab(k)}</text>`).join('')}</svg></div>`;}
      statsHtml=`<div class="card prem histstats" aria-label="Tu progreso"><div class="statgrid">
        <div><span aria-hidden="true">◎</span><small>Adherencia</small><b>${ad.pct==null?'—':ad.pct+'%'}</b></div>
        <div><span aria-hidden="true">🏋️</span><small>Sesiones este mes</small><b>${mes}</b></div>
        <div><span aria-hidden="true">🔥</span><small>Racha</small><b>${ad.streak} días</b></div>
        <div><span aria-hidden="true">▦</span><small>Volumen total</small><b>${vol}</b></div></div></div>${chart}${volChart}${marksHtml}`;
    }catch(e){console.error(e)}
    const rc = v => `hsl(${130 - (v - 1) * 13} 55% 85%)`, g = {};
    s.forEach(x => { if (!x.workout_days) return; const wn = histWkNum[x.workout_days.workout_weeks?.id] ?? x.workout_days.workout_weeks?.week_number ?? '—'; (g[wn] ??= []).push(x); });
    const weeks = Object.keys(g).sort((a, b) => b - a);
    html(`<h2 class="histtitle">Tu progreso</h2><p class="muted histsub">Resumen de tu entrenamiento. Tus sesiones, por semanas: toca una para verla.</p>${statsHtml}<div class="card v74card histexport"><h3>Exportar mi historial</h3>${exportBtnsHtml}</div>${weeks.map(wn => `<section class="histgroup"><h3 class="histweek">${wn==='—'?'Sin semana asignada':'Semana '+wn}<span>${g[wn].length} sesión${g[wn].length === 1 ? '' : 'es'}</span></h3><div class="histlist">${g[wn].map(x => `<a class="card link histcard" href="#/ver/${x.id}"><span class="rpe-dot" style="--rpebg:${rc(x.rpe ?? 5)}" aria-label="Esfuerzo ${x.rpe ?? 'sin apuntar'} de 10">${x.rpe ?? '–'}</span><span class="histmain"><b>${esc(cleanTitle(x.workout_days) || x.workout_days.day_name)}</b><small>${esc(x.workout_days.day_name)} · ${fd(x.completed_at)}</small></span><span class="histchev" aria-hidden="true">›</span></a>`).join('')}</div></section>`).join('') || '<div class="card empty histempty"><b>Aún no has completado sesiones</b><span>Cuando finalices la primera, aparecerá aquí.</span></div>'}`);
    bindExport(me.id, me.nombre + ' ' + me.apellidos);
  },
  async ej() { return exView(me.id); },
  async sesion(h) {
    const d = await ok(sb.from('workout_days').select('*,workout_exercises(*,exercises(name,description,video_url,muscle_group))').eq('id', h[1]).single());
    const s = await ok(sb.from('workout_sessions').select('*,set_logs(*)').eq('workout_day_id', d.id).eq('client_id', me.id).maybeSingle());
    if (s?.completed && Date.now() - new Date(s.completed_at) > 3 * 864e5) { location.hash = '#/ver/' + s.id; return; }
    const ex = d.workout_exercises.sort((a, b) => a.exercise_order - b.exercise_order);
    keepAwake(); const cfg = effectiveCfg(d, ex); if (cfg) return circuitPlayer(d, ex, s, cfg);
    let lib = []; try { lib = await ok(sb.from('exercises').select('id,name,muscle_group,description,video_url')); } catch (er) { console.error(er); }
    const prev = {}; /* última vez por ejercicio y nº de serie (sesión completada más reciente, sin contar este día) */
    try {
      const ids = [...new Set(ex.map(x => x.exercise_id))];
      const H = await allRows(() => sb.from('set_logs').select('weight,reps,duration_seconds,set_number,variant,workout_exercises!inner(exercise_id),workout_sessions!inner(client_id,completed,completed_at,workout_day_id)').in('workout_exercises.exercise_id', ids).eq('workout_sessions.client_id', me.id).eq('workout_sessions.completed', true).neq('workout_sessions.workout_day_id', d.id));
      H.sort((a, b) => new Date(b.workout_sessions.completed_at) - new Date(a.workout_sessions.completed_at))
        .forEach(l => { if (parseVariant(l.variant).type === 'calentamiento') return; const k = l.workout_exercises.exercise_id + '_' + l.set_number; if (!(k in prev)) prev[k] = l; });
    } catch (er) { console.error(er); }
    const prevTxt = (x, n) => { const l = prev[x.exercise_id + '_' + n]; if (!l) return ''; return x.track_mode === 'time' ? (l.duration_seconds ? 'Última: ' + fmtClock(l.duration_seconds) : '') : (l.weight != null && l.reps != null ? `Última: ${+l.weight} kg × ${l.reps}` : ''); };
    /* v113 facilitadora: serie propuesta editable (objetivo o última vez).
       Es solo propuesta: no se guarda ni se envía hasta pulsar Hecha o
       editarla; así finalizar con lo hecho no inventa series. */
    const prevFor=(x,n)=>prev[x.exercise_id+'_'+n]||Object.keys(prev).filter(k=>k.startsWith(x.exercise_id+'_')).sort((a,b)=>+a.split('_').pop()-+b.split('_').pop()).map(k=>prev[k]).pop();
    const proposalFor=(x,n)=>{const l=prevFor(x,n),tw=loadOf(x);const w=tw!=null?+tw:(l&&l.weight!=null?+l.weight:null);const r=l&&l.reps!=null?l.reps:(x.reps_max||null);return{w,r,src:tw!=null?'objetivo':l?'última vez':'plan'}};
    const lg = (x, n) => s?.set_logs.find(l => l.workout_exercise_id === x.id && l.set_number === n);
    const lgT = (x, n) => lg(x, n)?.duration_seconds;
    const lgV = x2 => parseVariant(s?.set_logs.find(l => l.workout_exercise_id === x2.id)?.variant).base;
    const lgType = (x2, n) => parseVariant(lg(x2, n)?.variant).type;
    const lgSub = x2 => { const pv = parseVariant(s?.set_logs.find(l => l.workout_exercise_id === x2.id)?.variant); return pv; };
    const nr = x => Math.max(x.sets, ...(s?.set_logs || []).filter(l => l.workout_exercise_id === x.id).map(l => l.set_number));
    const step = (name, val, ph, delta, lab, proposed) => `<div class="step"><span class="steplab">${ph === 'kg' ? 'KG' : 'REPS'}</span><div class="stepin"><button type="button" class="stepb" data-step="${-delta}" data-for="${name}" aria-label="Quitar ${lab}">−</button><input name="${name}" class="${proposed ? 'proposed' : ''}" ${proposed ? 'data-proposed="1" data-auto="1"' : ''} inputmode="${delta === 1 ? 'numeric' : 'decimal'}" placeholder="${ph}" value="${val}" aria-label="${lab}${proposed ? ' (propuesta, cámbiala si hoy es distinto)' : ''}" enterkeyhint="done" onfocus="this.select()"><button type="button" class="stepb" data-step="${delta}" data-for="${name}" aria-label="Añadir ${lab}">+</button></div></div>`;
    const helpHtml = (name, desc, video, exId, muscle) => `<button type="button" class="actbtn act-info" ${infoAttrs(name, desc, video, muscle)}><span aria-hidden="true">ⓘ</span> Información</button>${videoBtn(video, 'act-video')}<button type="button" class="actbtn act-last" data-last="${esc(exId)}" data-sid="${esc(s?.id || '')}"><span aria-hidden="true">↺</span> Última serie</button>`;
    const exActions = x => `<div class="setactions exhelp" data-exhelp="${x.id}"><button type="button" class="actbtn act-info" ${infoAttrs(x.exercises.name, x.exercises.description, x.exercises.video_url, x.exercises.muscle_group)}><span aria-hidden="true">ⓘ</span> Información</button>${videoBtn(x.exercises.video_url, 'act-video')}<button type="button" class="actbtn act-last" data-last="${esc(x.exercise_id)}" data-sid="${esc(s?.id || '')}"><span aria-hidden="true">↺</span> Última serie</button></div>`;
    const sumBtn = (n, dn, val) => `<button type="button" class="setsummary" data-expand aria-expanded="false" aria-label="Serie ${n}${dn ? ', hecha' : ''}. Pulsa para desplegar"><span class="sumstate" aria-hidden="true">${dn ? '✓' : '○'}</span><span class="sumname">Serie ${n}</span><span class="sumbadge" aria-hidden="true">✓ Hecha</span><span class="sumval">${val}</span><span class="sumchev" aria-hidden="true">▾</span></button>`;
    /* v86: sin selector visible de tipo; el valor guardado (calentamiento/fallo) viaja intacto en el campo oculto */
    const typePicker = (x, n) => `<input type="hidden" name="ty_${x.id}_${n}" value="${lgType(x, n)}">`;
    const repRow = (x, n) => { const l0 = lg(x, n), dn = !!(l0 && l0.weight != null && l0.reps != null), pr = dn ? null : proposalFor(x, n), wv = dn ? l0.weight : (pr.w ?? ''), rv = dn ? l0.reps : (pr.r ?? ''); return `<div data-setn="${n}" class="setrow${dn ? ' done' : ''}">${sumBtn(n, dn, `${wv === '' ? '—' : wv} kg × ${rv === '' ? '—' : rv}`)}<div class="setedit"><div class="setlab">${dn ? (prevTxt(x, n) ? `<small class="prev">${prevTxt(x, n)}</small>` : '') : `<small class="prev propon">Propuesta (${pr.src}) · se guarda con Hecha</small>`}</div>${step(`w_${x.id}_${n}`, wv, 'kg', 2.5, 'peso', !dn && pr.w != null)}${step(`r_${x.id}_${n}`, rv, 'reps', 1, 'repeticiones', !dn && pr.r != null)}${typePicker(x, n)}<button type="button" class="doneb${dn ? ' on' : ''}" data-doneset="${x.id}_${n}" aria-pressed="${dn}" aria-label="${dn ? 'Serie hecha; pulsa para desmarcar' : 'Serie pendiente; pulsa para completarla y empezar descanso'}">${dn ? '✓ Hecha' : '○ Hecha'}</button></div></div>`; };
    const timeRow = (x, n) => { const key = `${x.id}_${n}`, done = lgT(x, n); return `<div data-setn="${n}" class="timerow${done ? ' done' : ''}">${sumBtn(n, !!done, fmtClock(done || x.duration_target))}<div class="setedit timeedit"><div class="setlab">${prevTxt(x, n) ? `<small class="prev">${prevTxt(x, n)}</small>` : '<small class="prev prevnone">Sin registro anterior</small>'}</div><span class="tcount" id="tc_${key}">${done ? fmtClock(done) + ' ✓' : fmtClock(x.duration_target)}</span><button type="button" class="sm ${done ? 'redo' : 'start'}" data-start="${key}" data-target="${x.duration_target}" aria-label="${done ? 'Repetir serie por tiempo' : 'Empezar serie por tiempo'}">${done ? '↺ Repetir' : '▶ Empezar'}</button>${typePicker(x, n)}<input type="hidden" name="t_${key}" value="${done ?? ''}"></div></div>`; };
    const setBtns = x => `<div class="setbtns"><button type="button" class="ghost sm" data-addset="${x.id}">+ Serie</button><button type="button" class="ghost sm" data-rmset="${x.id}">− Serie</button></div>`;
    const vPicker = x2 => { const cur = lgV(x2) || x2.variant || '', sub = lgSub(x2); return `<div class="matwrap"><button type="button" class="vtoggle" data-vtoggle="${x2.id}" aria-expanded="false">Material · <b>${cur && VARIANTS[cur] ? VARIANTS[cur] : 'Sin especificar'}</b><span aria-hidden="true">▾</span></button><button type="button" class="vtoggle" data-sub="${x2.id}">¿Material ocupado? Cambiar</button><div class="vpick" hidden>${Object.entries(VARIANTS).map(([k, l]) => `<button type="button" class="vbtn ${cur === k ? 'on' : ''}" data-vset="${x2.id}" data-v="${k}">${l}</button>`).join('')}</div><input type="hidden" name="v_${x2.id}" value="${cur || ''}"><input type="hidden" name="sub_${x2.id}" value="${esc(sub.sub || '')}"><input type="hidden" name="subname_${x2.id}" value="${esc(sub.subName || '')}"><p class="subnote" data-subnote="${x2.id}" ${sub.sub || sub.subName ? '' : 'hidden'}>Sustituido por <b>${esc(sub.subName || lib.find(e => e.id === sub.sub)?.name || 'otro ejercicio')}</b> · <button type="button" class="linkbtn" data-unsub="${x2.id}">Deshacer</button></p></div>`; };
    const totSets = ex.reduce((a, x) => a + nr(x), 0);
    const sesPose = x => { const p = libPoseFor(x.exercises.name), src = p && (window.POSES || {})[p[0]]; return src ? `<span class="expose"><img src="${src}" alt="Avatar haciendo ${esc(x.exercises.name)}"></span>` : ''; };
    html(`<div class="seswrap list"><a class="backlink" href="#/">← Inicio</a><div class="seshead"><small>${esc(d.day_name)}</small><h2>${esc(cleanTitle(d))}</h2><div class="sesprogrow"><b id="sesprogpct">0%</b><span id="sesprogtext">0/${totSets} series</span><span>${ex.length} ejercicios</span>${s?.completed ? '<span>Editando sesión hecha</span>' : ''}</div><div class="sesprog" role="progressbar" aria-label="Series hechas" aria-valuemin="0" aria-valuemax="${totSets}" aria-valuenow="0" id="sesprogbar"><i id="sesprogfill"></i></div></div><div id="restbar" class="restbar" hidden role="timer" aria-label="Temporizador de descanso"><div class="resttop"><span class="restlab">${CLOCK_SVG} Descanso</span><b id="resttime">1:30</b><button type="button" class="restpause" data-restpause aria-label="Pausar descanso">${PAUSE_SVG}</button><button type="button" class="restx" data-restcancel aria-label="Saltar descanso">Saltar</button></div><div class="restprog"><i id="restprog"></i></div><div class="restchips">${[60, 90, 120, 180].map(s2 => `<button type="button" data-restsec="${s2}">${fmtClock(s2)}</button>`).join('')}<button type="button" data-restminus aria-label="Quitar 30 segundos">−30s</button><button type="button" data-restplus aria-label="Añadir 30 segundos">+30s</button></div></div>${s?.completed ? '<div class="card editnote">✏️ Estás editando una sesión ya completada (se puede hasta 3 días después).</div>' : ''}<form id="sf">
     ${ex.map((x, xi) => x.track_mode === 'time' ? `<div class="card excard" data-excard="${xi}"><div class="exhead"><span class="exnum">${xi + 1}</span>${sesPose(x)}<span class="exstatus" data-exstatus></span><div class="extitle"><b data-exname="${x.id}">${esc(x.exercises.name)}</b><small>${x.sets} × ${fmtTime(x.duration_target)}${x.exercises.muscle_group ? ' · ' + esc(x.exercises.muscle_group) : ''}</small></div></div>${exActions(x)}
      ${cleanNote(x) ? `<p class="quote">${esc(cleanNote(x))}</p>` : ''}${vPicker(x)}
      <div class="sets" data-x="${x.id}">${Array.from({ length: nr(x) }, (_, i) => timeRow(x, i + 1)).join('')}</div>${setBtns(x)}</div>`
       : `<div class="card excard" data-excard="${xi}"><div class="exhead"><span class="exnum">${xi + 1}</span>${sesPose(x)}<span class="exstatus" data-exstatus></span><div class="extitle"><b data-exname="${x.id}">${esc(x.exercises.name)}</b><small>${x.sets} × ${x.reps_min}–${x.reps_max} reps · RIR ${x.rir_min}–${x.rir_max}${loadOf(x) ? ' · Objetivo ' + fmtKg(loadOf(x)) + ' kg' : ''}${x.exercises.muscle_group ? ' · ' + esc(x.exercises.muscle_group) : ''}</small></div></div>${exActions(x)}
      ${cleanNote(x) ? `<p class="quote">${esc(cleanNote(x))}</p>` : ''}${vPicker(x)}
      <div class="sets" data-x="${x.id}">${Array.from({ length: nr(x) }, (_, i) => repRow(x, i + 1)).join('')}</div>${setBtns(x)}</div>`).join('')}
     <div class="card endcard"><b>¿Cómo te has sentido? <span class="opt">(opcional)</span></b><div class="rpe">${Array.from({ length: 10 }, (_, i) => `<label><input type="radio" name="rpe" value="${i + 1}" ${s?.rpe === i + 1 ? 'checked' : ''}><span style="--h:${130 - i * 13}">${RPE[i][0]}<small>${i + 1}</small></span></label>`).join('')}</div><p id="rl" class="rl muted">${s?.rpe ? RPE[s.rpe - 1].join(' ') + ' (' + s.rpe + '/10)' : 'Si quieres, toca cómo ha sido de duro. Puedes finalizar sin marcarlo.'}</p></div>
     <div class="card endcard"><b>Observaciones <span class="opt">(opcional)</span></b>${obsChipsHtml()}<textarea name="obs" maxlength="2000" placeholder="¿Cómo ha ido?">${esc(s?.observations || '')}</textarea></div>
     <p class="err" id="se" role="alert"></p><div class="finishbar"><span id="finishcount"></span><button>FINALIZAR SESIÓN</button></div></form></div>`);
    const sf = document.getElementById('sf');
    const updateSesProgress = () => { const total = sf.querySelectorAll('.setrow,.timerow').length, done = sf.querySelectorAll('.setrow.done,.timerow.done').length, fill = document.getElementById('sesprogfill'), txt = document.getElementById('sesprogtext'), bar = document.getElementById('sesprogbar'), fc = document.getElementById('finishcount'); if (fill) fill.style.width = (total ? done / total * 100 : 0) + '%'; if (txt) txt.textContent = `${done}/${total} series`; const pctEl = document.getElementById('sesprogpct'); if (pctEl) pctEl.textContent = (total ? Math.round(done / total * 100) : 0) + '%'; if (bar) { bar.setAttribute('aria-valuemax', total); bar.setAttribute('aria-valuenow', done); } if (fc) fc.textContent = done === total && total ? 'Todas las series hechas ✓' : done ? `${done} de ${total} series · puedes finalizar con lo hecho` : 'Marca una serie para finalizar'; };
    updateSesProgress();

    /* v55 · lista completa primero; tocar una serie la despliega inline (formulario intacto en el DOM) */
    let curEx = -1, curSet = 0;
    const cards = () => [...sf.querySelectorAll('[data-excard]')];
    const rowsIn = xi => [...(cards()[xi]?.querySelectorAll('.setrow,.timerow') || [])];
    function syncSummaries() {
      ex.forEach((x, xi) => rowsIn(xi).forEach(r => {
        const n = r.dataset.setn, dn = r.classList.contains('done'), sv = r.querySelector('.sumval'), ss = r.querySelector('.sumstate'), sb2 = r.querySelector('[data-expand]');
        if (ss) ss.textContent = dn ? '✓' : '○';
        if (sv) sv.textContent = x.track_mode === 'time'
          ? fmtClock(+(sf.elements[`t_${x.id}_${n}`]?.value || x.duration_target))
          : `${sf.elements[`w_${x.id}_${n}`]?.value || '—'} kg × ${sf.elements[`r_${x.id}_${n}`]?.value || '—'}`;
        const ty = sf.elements[`ty_${x.id}_${n}`]?.value, sn = r.querySelector('.sumname');
        if (sn) sn.textContent = 'Serie ' + n + (ty && ty !== 'normal' ? ' · ' + SET_TYPES[ty] : '');
        if (sb2) sb2.setAttribute('aria-label', `Serie ${n}${ty && ty !== 'normal' ? ', ' + SET_TYPES[ty] : ''}${dn ? ', hecha' : ''}. Pulsa para ${r.classList.contains('open') ? 'plegar' : 'desplegar'}`);
      }));
    }
    function paintList() {
      let nextFound = false;
      const states = cards().map((c, xi) => {
        const rows = rowsIn(xi), allDone = rows.length && rows.every(r => r.classList.contains('done'));
        const hasNext = rows.some(r => !r.classList.contains('done'));
        return { allDone, hasNext };
      });
      const curIdx = curEx >= 0 ? curEx : states.findIndex(x => x.hasNext);
      const nextIdx = states.findIndex((x, i) => i > curIdx && x.hasNext);
      cards().forEach((c, xi) => {
        let cardOpen = false;
        rowsIn(xi).forEach(r => {
          const open = xi === curEx && +r.dataset.setn === curSet;
          r.classList.toggle('open', open); if (open) cardOpen = true;
          r.querySelector('[data-expand]')?.setAttribute('aria-expanded', open);
          const isNext = !nextFound && !r.classList.contains('done');
          r.classList.toggle('nextset', isNext); if (isNext) nextFound = true;
        });
        c.classList.toggle('open', cardOpen);
        const st = states[xi].allDone ? 'done' : xi === curIdx ? 'current' : xi === nextIdx ? 'next' : 'todo';
        c.classList.toggle('ex-done', st === 'done'); c.classList.toggle('ex-current', st === 'current');
        c.classList.toggle('ex-next', st === 'next'); c.classList.toggle('ex-todo', st === 'todo');
        const pill = c.querySelector('[data-exstatus]');
        if (pill) pill.textContent = st === 'done' ? '✓ Hecho' : st === 'current' ? '● Ahora' : st === 'next' ? 'Siguiente' : 'Pendiente';
      });
      syncSummaries();
    }
    /* v120 · el ejercicio activo entero y centrado en el espacio útil
       (entre el borde superior y nav/finalizar/descanso), no solo la fila
       de la serie. Si la tarjeta es más alta que el espacio útil se alinea
       arriba de ese espacio para no cortar el botón Hecha por abajo.
       No recentra mientras se escribe en kg/reps (teclado abierto). */
    let centerRaf = 0;
    function centerCard(xi, smooth = true) {
      const card = cards()[xi]; if (!card) return;
      const ae = document.activeElement;
      if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && card.contains(ae)) return;
      cancelAnimationFrame(centerRaf);
      centerRaf = requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!document.body.contains(card)) return;
        const ae2 = document.activeElement;
        if (ae2 && /^(INPUT|TEXTAREA|SELECT)$/.test(ae2.tagName) && card.contains(ae2)) return;
        let bottom = innerHeight - 8;
        [document.getElementById('nav'), sf.querySelector('.finishbar'), restBar()].forEach(el => {
          if (!el || el.hidden) return;
          const q = el.getBoundingClientRect();
          if (q.height && q.top > innerHeight / 2) bottom = Math.min(bottom, q.top - 8);
        });
        const top = 8, usable = Math.max(120, bottom - top), r = card.getBoundingClientRect();
        const targetTop = r.height <= usable ? top + (usable - r.height) / 2 : top;
        const dy = r.top - targetTop;
        if (Math.abs(dy) > 2) window.scrollBy({ top: dy, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
      }));
    }
    function expandSet(xi, n, scroll) {
      curEx = xi; curSet = n; paintList();
      if (scroll !== false) centerCard(xi);
    }
    function collapseSet() { curEx = -1; curSet = 0; paintList(); }
    function advance() {
      const all = ex.flatMap((x, xi) => rowsIn(xi).map(r => ({ xi, n: +r.dataset.setn, dn: r.classList.contains('done') })));
      const idx = all.findIndex(a => a.xi === curEx && a.n === curSet);
      const nxt = all.slice(idx + 1).find(a => !a.dn) || all.find(a => !a.dn);
      if (nxt) { expandSet(nxt.xi, nxt.n, true); return; }
      collapseSet();
      document.querySelector('.endcard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    sf.addEventListener('click', e => {
      const sm = e.target.closest('[data-expand]'); if (!sm) return;
      const row = sm.closest('.setrow,.timerow'), card = sm.closest('[data-excard]');
      const xi = cards().indexOf(card), n = +row.dataset.setn;
      if (xi === curEx && n === curSet) collapseSet(); else expandSet(xi, n, true);
    });
    const initList = () => { const all=ex.flatMap((x,xi)=>rowsIn(xi).map(r=>({xi,n:+r.dataset.setn,dn:r.classList.contains('done')}))); const nxt=all.find(a=>!a.dn); if(nxt){curEx=nxt.xi;curSet=nxt.n}else{curEx=-1;curSet=0} paintList(); };
    sf.addEventListener('input', e => {
      const t = e.target, m = t.name && t.name.match(/^([wr])_([^_]+)_(\d+)$/); if (!m) return; t.dataset.auto = '0'; t.dataset.proposed = '0'; t.classList.remove('proposed');
      for (let n = +m[3] + 1; n <= 20; n++) { const o = sf.elements[`${m[1]}_${m[2]}_${n}`]; if (!o) break; if (o.value === '' || o.dataset.auto === '1') { o.value = t.value; o.dataset.auto = '1'; } }
      syncSummaries();
    });
    sf.addEventListener('change', e => { if (e.target.name === 'rpe') document.getElementById('rl').textContent = RPE[e.target.value - 1].join(' ') + ' (' + e.target.value + '/10)'; });
    const startKey = `vm_start:${me.id}:${d.id}`; if (!s?.completed) { const prev0 = localStorage.getItem(startKey); if (!prev0 || dOf(prev0) !== today()) { try { localStorage.setItem(startKey, new Date().toISOString()); } catch (er) { } } }
    const key = `draft:${me.id}:${d.id}`, save = () => { try { const o = {}; new FormData(sf).forEach((v, k) => { if (v !== '') o[k] = v; }); const done=[...sf.querySelectorAll('.doneb.on')].map(b=>b.dataset.doneset); const proposed=[...sf.querySelectorAll('input[data-proposed="1"]')].map(i=>i.name); localStorage.setItem(key, JSON.stringify({ _ts: Date.now(), f: o, done, proposed })); } catch (er) { console.error(er); } };
    const timers = {};
    const beep = () => { try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const ac = new AC(), o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; g.gain.value = .12; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + .35); } catch (er) { } };
    let restInt = null, restEnd = 0, restDur = 90, restLeft = 0, restPaused = false, restHideT = null;
    const restBar = () => document.getElementById('restbar');
    function stopRest() { if (restInt) clearInterval(restInt); if (restHideT) clearTimeout(restHideT); restInt = null; restHideT = null; restPaused = false; const bar = restBar(); if (bar) { bar.hidden = true; bar.classList.remove('restdone', 'paused'); } sf.closest('.seswrap')?.classList.remove('resting'); }
    function paintRest(left) {
      const bar = restBar(), tEl = document.getElementById('resttime'), pr = document.getElementById('restprog'); if (!bar || !tEl) return;
      tEl.textContent = fmtClock(Math.max(0, left));
      if (pr) pr.style.width = Math.max(0, Math.min(100, left / restDur * 100)) + '%';
    }
    function restTick() {
      const bar = restBar(); if (!bar || !document.body.contains(bar)) { stopRest(); return; }
      if (restPaused) return;
      const left = Math.ceil((restEnd - Date.now()) / 1000); restLeft = left; paintRest(left);
      if (left <= 0) {
        if (restInt) clearInterval(restInt); restInt = null;
        bar.classList.add('restdone'); const tEl = document.getElementById('resttime'); if (tEl) tEl.textContent = '¡Siguiente serie!';
        const pr = document.getElementById('restprog'); if (pr) pr.style.width = '100%';
        try { navigator.vibrate?.([200, 100, 200]); } catch (er) { } beep();
        if (restHideT) clearTimeout(restHideT); restHideT = setTimeout(stopRest, 10000);
      }
    }
    function startRest(sec) {
      const bar = restBar(); if (!bar) return;
      const dur = sec || +(localStorage.getItem('vm_rest') || 90);
      restDur = dur; restLeft = dur; restPaused = false; restEnd = Date.now() + dur * 1000;
      try { localStorage.setItem('vm_rest', dur); } catch (er) { }
      if (restHideT) { clearTimeout(restHideT); restHideT = null; }
      bar.hidden = false; bar.classList.remove('restdone', 'paused'); sf.closest('.seswrap')?.classList.add('resting');
      const pb = bar.querySelector('[data-restpause]'); if (pb) { pb.innerHTML = PAUSE_SVG; pb.setAttribute('aria-label', 'Pausar descanso'); }
      bar.querySelectorAll('[data-restsec]').forEach(b => b.classList.toggle('on', +b.dataset.restsec === dur));
      if (restInt) clearInterval(restInt);
      paintRest(dur); restInt = setInterval(restTick, 250);
    }
    const rb0 = restBar();
    if (rb0) rb0.addEventListener('click', e => {
      if (e.target.closest('[data-restcancel]')) { stopRest(); return; }
      const rs = e.target.closest('[data-restsec]'); if (rs) { startRest(+rs.dataset.restsec); return; }
      if (e.target.closest('[data-restminus]')) { restDur=Math.max(5,restDur-30); if(restPaused){restLeft=Math.max(0,restLeft-30);paintRest(restLeft)}else{restEnd-=30000;restTick()} return; }
      if (e.target.closest('[data-restplus]')) { restDur += 30; if (restPaused) { restLeft += 30; paintRest(restLeft); } else { restEnd += 30000; restTick(); } return; }
      const pb = e.target.closest('[data-restpause]');
      if (pb) {
        if (rb0.classList.contains('restdone')) { stopRest(); return; }
        restPaused = !restPaused; rb0.classList.toggle('paused', restPaused);
        if (restPaused) { restLeft = Math.max(0, Math.ceil((restEnd - Date.now()) / 1000)); pb.innerHTML = PLAY_SVG; pb.setAttribute('aria-label', 'Seguir descanso'); }
        else { restEnd = Date.now() + restLeft * 1000; pb.innerHTML = PAUSE_SVG; pb.setAttribute('aria-label', 'Pausar descanso'); }
      }
    });
    function finishTimer(tkey, secs, btn) {
      const inp = sf.elements['t_' + tkey]; if (inp) inp.value = secs;
      const tc = document.getElementById('tc_' + tkey); if (tc) tc.textContent = fmtClock(secs) + ' ✓';
      btn.textContent = '↺ Repetir'; btn.disabled = false; btn.classList.remove('start'); btn.classList.add('redo'); btn.setAttribute('aria-label', 'Repetir serie por tiempo');
      btn.closest('.timerow')?.classList.add('done');
      updateSesProgress(); paintList(); save(); startRest(exRest(ex.find(q=>q.id===tkey.split('_')[0])||{})); setTimeout(advance, 450);
    }
    const rowsOf = x => sf.querySelector(`.sets[data-x="${x.id}"]`).children.length;
    function addRow(x, n) {
      const box = sf.querySelector(`.sets[data-x="${x.id}"]`); box.insertAdjacentHTML('beforeend', x.track_mode === 'time' ? timeRow(x, n) : repRow(x, n));
      if (x.track_mode !== 'time' && n > 1) ['w', 'r'].forEach(k => { const p = sf.elements[`${k}_${x.id}_${n - 1}`], o = sf.elements[`${k}_${x.id}_${n}`]; if (p && o && p.value && o.dataset.proposed === '1') { o.value = p.value; o.dataset.auto = '1'; } });
    }
    sf.addEventListener('click', e => {
      const st = e.target.closest('[data-step]');
      if (st) { const inp = sf.elements[st.dataset.for]; if (inp) { if (!inp.value && +st.dataset.step < 0) return; const cur = parseFloat(String(inp.value).replace(',', '.')); const v = Math.max(0, Math.round(((Number.isFinite(cur) ? cur : 0) + (+st.dataset.step)) * 100) / 100); inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); } return; }
      const dn = e.target.closest('[data-doneset]');
      if (dn) { const [xid, nn] = dn.dataset.doneset.split('_'), w = sf.elements[`w_${xid}_${nn}`], r = sf.elements[`r_${xid}_${nn}`]; if (!dn.classList.contains('on') && (w?.value==='' || r?.value==='')) { toast('Anota peso y repeticiones. Si es peso corporal, deja 0 kg.'); return; } const setDone = on2 => { if (on2) [w, r].forEach(i => { if (i) { i.dataset.proposed = '0'; i.classList.remove('proposed'); } }); dn.classList.toggle('on', on2); dn.setAttribute('aria-pressed', on2); dn.textContent = on2 ? '✓ Hecha' : '○ Hecha'; dn.setAttribute('aria-label', on2 ? 'Serie hecha; pulsa para desmarcar' : 'Serie pendiente; pulsa para completarla y empezar descanso'); dn.closest('.setrow')?.classList.toggle('done', on2); updateSesProgress(); paintList(); save(); }; const on2 = !dn.classList.contains('on'); setDone(on2); if (on2) { startRest(exRest(ex.find(q=>q.id===xid)||{})); const adv = setTimeout(advance, 450); toast('Serie ' + nn + ' hecha', 'Deshacer', () => { clearTimeout(adv); stopRest(); setDone(false); expandSet(ex.findIndex(q => q.id === xid), +nn, true); }); } else stopRest(); return; }
      const as = e.target.closest('[data-addset]'), rm = e.target.closest('[data-rmset]');
      if (as || rm) {
        const xid = (as || rm).dataset.addset || (as || rm).dataset.rmset, x = ex.find(q => q.id === xid), cnt = rowsOf(x);
        if (as) { if (cnt >= 12) { toast('Máximo 12 series'); return; } addRow(x, cnt + 1); expandSet(ex.indexOf(x), cnt + 1, true); }
        else {
          if (cnt <= 1) return;
          const last = sf.querySelector(`.sets[data-x="${xid}"]`).lastElementChild, filled = [...last.querySelectorAll('input')].some(i => i.value);
          if (filled && !confirm('Se borrará esa serie. ¿Seguro?')) return;
          const tk = `${xid}_${cnt}`; if (timers[tk]) { clearInterval(timers[tk].int); delete timers[tk]; }
          last.remove(); if (curEx === ex.indexOf(x) && curSet > cnt - 1) collapseSet();
        }
        updateSesProgress(); paintList(); save(); return;
      }
      const vt = e.target.closest('[data-vtoggle]');
      if (vt) { const pick = vt.parentElement.querySelector('.vpick'), open = pick.hidden; pick.hidden = !open; vt.setAttribute('aria-expanded', open); const xi2 = cards().indexOf(vt.closest('[data-excard]')); if (xi2 === curEx) centerCard(xi2); return; }
      const vb = e.target.closest('[data-vset]');
      if (vb) { const exid = vb.dataset.vset, vv = vb.dataset.v; sf.querySelectorAll(`[data-vset="${exid}"]`).forEach(o => o.classList.toggle('on', o === vb)); const inp = sf.elements['v_' + exid]; if (inp) inp.value = vv; const wrap = vb.closest('.matwrap'), tg = wrap?.querySelector('[data-vtoggle]'); if (tg) { tg.innerHTML = `Material · <b>${VARIANTS[vv]}</b><span aria-hidden="true">▾</span>`; tg.setAttribute('aria-expanded', 'false'); } const pick = wrap?.querySelector('.vpick'); if (pick) pick.hidden = true; sf.querySelectorAll(`[data-discos^="${exid}_"]`).forEach(dbtn => dbtn.hidden = vv !== 'barra'); save(); return; }
      const tp = e.target.closest('[data-settype]');
      if (tp) { const inp = sf.elements['ty_' + tp.dataset.settype]; if (inp) inp.value = tp.dataset.t; tp.parentElement.querySelectorAll('[data-settype]').forEach(o => { o.classList.toggle('on', o === tp); o.setAttribute('aria-pressed', o === tp); }); paintList(); save(); return; }
      const dc2 = e.target.closest('[data-discos]');
      if (dc2) {
        const [xid, nn] = dc2.dataset.discos.split('_'), wInp = sf.elements[`w_${xid}_${nn}`];
        const m = modal(`<h3>Discos por lado</h3><p class="muted">Peso total con la barra incluida.</p>
         <label class="flab">Peso total (kg)<input id="dtot" inputmode="decimal" value="${esc(wInp?.value || '')}" placeholder="Ej. 60"></label>
         <label class="flab">Barra<select id="dbar"><option value="20">20 kg · barra larga</option><option value="15">15 kg · barra corta</option><option value="10">10 kg · barra pequeña</option></select></label>
         <div id="dres" class="discres" role="status"></div><button type="button" id="dapply">Usar este peso</button>`);
        const paint = () => {
          const tot = parseFloat(m.querySelector('#dtot').value.replace(',', '.')), bar = +m.querySelector('#dbar').value, r = plateCalc(tot, bar), box = m.querySelector('#dres');
          box.innerHTML = !r ? '<p class="muted">Escribe un peso mayor que la barra.</p>'
            : `<p><b>Por lado:</b> ${r.plates.length ? r.plates.map(x => x + ' kg').join(' + ') : 'solo la barra'}</p>${r.exact ? '' : `<p class="muted">Faltan ${r.rest} kg para llegar exacto con discos de 1,25 kg.</p>`}`;
        };
        m.querySelector('#dtot').addEventListener('input', paint); m.querySelector('#dbar').addEventListener('change', paint); paint();
        m.querySelector('#dapply').onclick = () => { const v = m.querySelector('#dtot').value.replace(',', '.'); if (wInp && +v > 0) { wInp.value = v; wInp.dispatchEvent(new Event('input', { bubbles: true })); save(); } m.remove(); };
        return;
      }
      const un = e.target.closest('[data-unsub]');
      if (un) { const x = ex.find(q => q.id === un.dataset.unsub); sf.elements['sub_' + x.id].value = ''; sf.elements['subname_' + x.id].value = ''; const note = sf.querySelector(`[data-subnote="${x.id}"]`); if (note) note.hidden = true; const t = sf.querySelector(`[data-exname="${x.id}"]`); if (t) t.textContent = x.exercises.name; const hp = sf.querySelector(`[data-exhelp="${x.id}"]`); if (hp) hp.innerHTML = helpHtml(x.exercises.name, x.exercises.description, x.exercises.video_url, x.exercise_id); save(); return; }
      const sb2 = e.target.closest('[data-sub]');
      if (sb2) {
        const x = ex.find(q => q.id === sb2.dataset.sub);
        const defined = altFromDesc(x.exercises.description);
        const sameMuscle = lib.filter(e2 => e2.id !== x.exercise_id && x.exercises.muscle_group && e2.muscle_group === x.exercises.muscle_group)
          .slice(0, 3).map(e2 => ({ id: e2.id, name: e2.name, variant: '' }));
        const opts = [...defined.map(a => { const hit = lib.find(e2 => e2.name.toLowerCase() === a.name.toLowerCase()); return { id: hit?.id || '', name: a.name, variant: a.variant, tag: 'Alternativa de tu entrenador' }; }),
          ...altDefined(x.exercises.name).map(a => { const hit = lib.find(e2 => e2.name.toLowerCase() === a.name.toLowerCase()); return { id: hit?.id || '', name: a.name, variant: a.variant, tag: a.variant ? VARIANTS[a.variant] : '' }; }),
          ...sameMuscle.map(a => ({ ...a, tag: 'Mismo músculo' }))]
          .filter((a, i, arr) => a.name.toLowerCase() !== x.exercises.name.toLowerCase() && arr.findIndex(b => b.name.toLowerCase() === a.name.toLowerCase()) === i).slice(0, 5);
        const m = modal(`<h3>Cambiar ejercicio</h3><p class="muted">Si el material está ocupado o no está, haz una alternativa. Se guardará cuál has hecho, con las mismas series.</p>
         ${opts.map((a, i) => `<button type="button" class="ghost altbtn" data-alt="${i}"><b>${esc(a.name)}</b>${a.tag ? `<small>${esc(a.tag)}</small>` : ''}</button>`).join('')}`);
        m.addEventListener('click', ev => {
          const b2 = ev.target.closest('[data-alt]'); if (!b2) return;
          const a = opts[+b2.dataset.alt];
          sf.elements['sub_' + x.id].value = a.id || ''; sf.elements['subname_' + x.id].value = a.id ? '' : a.name;
          if (a.variant && VARIANTS[a.variant]) { sf.elements['v_' + x.id].value = a.variant; const tg = sf.querySelector(`[data-vtoggle="${x.id}"]`); if (tg) tg.innerHTML = `Material · <b>${VARIANTS[a.variant]}</b><span aria-hidden="true">▾</span>`; sf.querySelectorAll(`[data-vset="${x.id}"]`).forEach(o => o.classList.toggle('on', o.dataset.v === a.variant)); }
          const note = sf.querySelector(`[data-subnote="${x.id}"]`); if (note) { note.hidden = false; note.querySelector('b').textContent = a.name; }
          const t = sf.querySelector(`[data-exname="${x.id}"]`); if (t) t.textContent = a.name;
          const hit = lib.find(e2 => e2.id === a.id), hp = sf.querySelector(`[data-exhelp="${x.id}"]`); if (hp) hp.innerHTML = helpHtml(a.name, hit?.description || '', hit?.video_url || '', a.id || x.exercise_id);
          sf.querySelectorAll(`[data-discos^="${x.id}_"]`).forEach(dbtn => dbtn.hidden = sf.elements['v_' + x.id].value !== 'barra');
          save(); m.remove(); toast('Ejercicio cambiado por ' + a.name);
        });
        return;
      }
      const b = e.target.closest('[data-start]'); if (!b) return; e.preventDefault();
      const tkey = b.dataset.start, target = +b.dataset.target, inp = sf.elements['t_' + tkey], tc = document.getElementById('tc_' + tkey);
      if (timers[tkey]) { /* parar antes: se guarda el tiempo real */
        const left = Math.max(0, Math.ceil((timers[tkey].end - Date.now()) / 1000));
        clearInterval(timers[tkey].int); delete timers[tkey];
        finishTimer(tkey, Math.max(1, target - left), b); return;
      }
      if (inp?.value) { /* ya hecha: repetir la pone a cero, sin guardar hasta terminarla */
        inp.value = ''; if (tc) tc.textContent = fmtClock(target);
        b.closest('.timerow')?.classList.remove('done'); updateSesProgress(); save(); toast('Serie puesta a cero: pulsa Empezar cuando quieras');
        b.textContent = '▶ Empezar'; b.classList.remove('redo'); b.classList.add('start'); return;
      }
      const end = Date.now() + target * 1000;
      b.innerHTML = PAUSE_SVG + ' ' + fmtClock(target); b.classList.add('running');
      const int = setInterval(() => {
        const left = Math.ceil((end - Date.now()) / 1000);
        if (left <= 0) { clearInterval(int); delete timers[tkey]; b.classList.remove('running'); try { navigator.vibrate?.(200); } catch (er) { } finishTimer(tkey, target, b); return; }
        b.innerHTML = PAUSE_SVG + ' ' + fmtClock(left); if (tc) tc.textContent = fmtClock(left);
      }, 250);
      timers[tkey] = { int, end }; (window.__vmTimers ??= []).push(timers[tkey]);
    });
    try {
      const raw = JSON.parse(localStorage.getItem(key) || 'null');
      const dr = raw?.f || raw, drTs = raw?._ts || 0;
      if (dr && ((s?.completed && drTs && drTs < new Date(s.completed_at).getTime()) || (drTs && Date.now() - drTs > 864e5))) { localStorage.removeItem(key); }
      else if (dr) {
        Object.keys(dr).forEach(k => { const m = k.match(/^[wrt]_([^_]+)_(\d+)$/), x = m && ex.find(q => q.id === m[1]); if (!x) return; while (rowsOf(x) < +m[2] && rowsOf(x) < 12) addRow(x, rowsOf(x) + 1); });
        Object.entries(dr).forEach(([k, v]) => {
          const el = sf.elements[k]; if (el) el.value = v;
          const tm = k.match(/^t_(.+)$/);
          if (tm) { const tc = document.getElementById('tc_' + tm[1]); if (tc) tc.textContent = fmtClock(+v) + ' ✓'; const bt = sf.querySelector(`[data-start="${tm[1]}"]`); if (bt) { bt.textContent = '↺ Repetir'; bt.classList.remove('start'); bt.classList.add('redo'); bt.closest('.timerow')?.classList.add('done'); } }
        });
        Object.entries(dr).forEach(([k, v]) => { const m = k.match(/^([wr])_([^_]+)_(\d+)$/); if (m && +m[3] > 1 && dr[`${m[1]}_${m[2]}_1`] === v) { const el = sf.elements[k]; if (el) el.dataset.auto = '1'; } });
        /* propuestas sin confirmar siguen siendo propuesta tras recuperar borrador */
        if (Array.isArray(raw?.proposed)) sf.querySelectorAll('input[name^="w_"],input[name^="r_"]').forEach(el => { const on = raw.proposed.includes(el.name); el.dataset.proposed = on ? '1' : '0'; el.classList.toggle('proposed', on); });
        if (dr.rpe) document.getElementById('rl').textContent = RPE[dr.rpe - 1].join(' ') + ' (' + dr.rpe + '/10)';
        ex.forEach(x => { const inp = sf.elements['v_' + x.id], vv = inp?.value; if (!vv || !VARIANTS[vv]) return; sf.querySelectorAll(`[data-vset="${x.id}"]`).forEach(o => o.classList.toggle('on', o.dataset.v === vv)); const tg = sf.querySelector(`[data-vtoggle="${x.id}"]`); if (tg) tg.innerHTML = `Material · <b>${VARIANTS[vv]}</b><span aria-hidden="true">▾</span>`; });
        ex.forEach(x => {
          sf.querySelectorAll(`[data-settype^="${x.id}_"]`).forEach(o => { const on = sf.elements['ty_' + o.dataset.settype]?.value === o.dataset.t; o.classList.toggle('on', on); o.setAttribute('aria-pressed', on); });
          const sn = sf.elements['subname_' + x.id]?.value, si = sf.elements['sub_' + x.id]?.value;
          if (sn || si) { const nm = sn || lib.find(e2 => e2.id === si)?.name; const note = sf.querySelector(`[data-subnote="${x.id}"]`); if (note && nm) { note.hidden = false; note.querySelector('b').textContent = nm; } const t = sf.querySelector(`[data-exname="${x.id}"]`); if (t && nm) t.textContent = nm; const hit = lib.find(e2 => e2.id === si), hp = sf.querySelector(`[data-exhelp="${x.id}"]`); if (hp && nm) hp.innerHTML = helpHtml(nm, hit?.description || '', hit?.video_url || '', si || x.exercise_id, hit?.muscle_group); }
          sf.querySelectorAll(`[data-discos^="${x.id}_"]`).forEach(dbtn => dbtn.hidden = sf.elements['v_' + x.id]?.value !== 'barra');
        });
        (raw?.done||[]).forEach(id=>{const b=sf.querySelector(`[data-doneset="${id}"]`);if(b){b.classList.add('on');b.textContent='✓ Hecha';b.setAttribute('aria-pressed','true');b.closest('.setrow')?.classList.add('done')}});
        updateSesProgress(); paintList();
        toast('Hemos recuperado lo que habías escrito y las series hechas');
      }
    } catch (er) { console.error(er); }
    initList(); bindObsChips(sf); if (curEx >= 0) setTimeout(() => centerCard(curEx, false), 60);
    sf.addEventListener('input', save); sf.addEventListener('change', save);
    document.getElementById('sf').onsubmit = async ev => {
      ev.preventDefault(); const f = new FormData(ev.target), rows = [], E = document.getElementById('se'); let bad = '';
      ex.forEach(x => {
        const baseVar = f.get(`v_${x.id}`) || '', subId = f.get(`sub_${x.id}`) || '', subName = f.get(`subname_${x.id}`) || '';
        if (x.track_mode === 'time') {
          for (let n = 1; n <= rowsOf(x); n++) {
            const t = f.get(`t_${x.id}_${n}`); if (!t) continue;
            const secs = +t; if (!Number.isFinite(secs) || secs <= 0 || secs > 3600) bad = 'Hay un tiempo no válido en ' + x.exercises.name + '.';
            const ty = f.get(`ty_${x.id}_${n}`) || 'normal'; rows.push({ workout_exercise_id: x.id, set_number: n, duration_seconds: secs, variant: encodeVariant(baseVar, ty, subId, subName), set_type: ty, exercise_id: subId || x.exercise_id });
          }
        } else {
          for (let n = 1; n <= rowsOf(x); n++) {
            const wEl = sf.elements[`w_${x.id}_${n}`], rEl = sf.elements[`r_${x.id}_${n}`];
            if ((!wEl?.value || wEl.dataset.proposed === '1') && (!rEl?.value || rEl.dataset.proposed === '1')) continue; /* propuesta sin confirmar: no es un registro */
            const w = f.get(`w_${x.id}_${n}`).trim().replace(',', '.'), r = f.get(`r_${x.id}_${n}`).trim(); if (!w && !r) continue;
            if ((!w || +w === 0) && (!r || +r === 0)) continue; /* 0 kg y 0 reps: serie no hecha */
            if (/^\d+$/.test(r) && +r === 0) continue; /* 0 repeticiones: serie no hecha */
            if (!w || !r || !/^\d+([.,]\d{1,2})?$/.test(w) || +w > 1000 || !/^\d+$/.test(r) || +r > 200) bad = 'Revisa peso y repeticiones: usa números y rellena ambos campos en cada serie.';
            const ty = f.get(`ty_${x.id}_${n}`) || 'normal'; rows.push({ workout_exercise_id: x.id, set_number: n, weight: +w, reps: +r, variant: encodeVariant(baseVar, ty, subId, subName), set_type: ty, exercise_id: subId || x.exercise_id });
          }
        }
      });
      const rpe = +f.get('rpe') || null; if (!rows.length) bad = 'Registra al menos una serie.';
      if (bad) { E.textContent = bad; E.scrollIntoView({behavior:'smooth',block:'center'}); return; } E.textContent = '';
      const btn = ev.target.querySelector('.finishbar button'); btn.disabled = true; btn.textContent = 'Guardando...';
      const payload = { client_id: me.id, workout_day_id: d.id, started_at: s?.started_at || localStorage.getItem(startKey) || new Date().toISOString(), completed_at: s?.completed_at || new Date().toISOString(), rpe, observations: f.get('obs').trim() || null, rows, gone_ids: (s?.set_logs || []).filter(l => !rows.some(r => r.workout_exercise_id === l.workout_exercise_id && r.set_number === l.set_number)).map(l => l.id), queued_at: new Date().toISOString() };
      try {
        const sid = await saveSession(payload);
        try { localStorage.removeItem(key); localStorage.removeItem(startKey); } catch (er) { console.error(er); }
        if (!s?.completed) await finishScreen(rows, ex, sid, { dayId: d.id, rpe, title: cleanTitle(d) }); else { toast('Sesión guardada'); location.hash = '#/hist'; }
      } catch (er) {
        console.error(er);
        if (isNetErr(er)) { /* sin cobertura: queda en cola en el móvil y se sincroniza al volver la red */
          const q = readQueue().filter(p => p.workout_day_id !== d.id); q.push(payload); writeQueue(q);
          try { localStorage.removeItem(key); localStorage.removeItem(startKey); } catch (e2) { console.error(e2); }
          toast('Sin cobertura: sesión guardada en tu móvil. Se enviará sola al recuperar conexión.');
          location.hash = '#/'; return;
        }
        E.textContent = 'No se ha podido guardar la sesión. Comprueba tu conexión e inténtalo de nuevo.'; btn.disabled = false; btn.textContent = 'FINALIZAR SESIÓN';
      }
    };
  }
};

// Registro/actualización del service worker: ver bootstrap en index.html (v69).
