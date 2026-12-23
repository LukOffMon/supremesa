/* Supremesa — arranque en la PC del restaurante.
   Se instala una vez y vive fuera de las versiones. Hace tres cosas:
     1. Mantiene encendido el servidor (server.js de la versión activa) y lo levanta si se cae.
     2. Busca versiones nuevas, las descarga, comprueba su huella SHA-256 y las aplica cuando nadie está usando el sistema.
     3. Si una versión nueva no arranca, regresa sola a la anterior.
   Los datos del restaurante (carpeta datos/) nunca se tocan al actualizar; antes se guarda una copia.

   Uso:  node arranque.js            queda en segundo plano como servidor
         node arranque.js --abrir    lo enciende si hace falta y abre la ventana de Supremesa
         node arranque.js --detener  lo apaga guardando todo (lo usan el instalador y el desinstalador) */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const zlib = require('zlib');
const { spawn, fork } = require('child_process');

const BASE = process.env.SUPREMESA_BASE || path.join(__dirname);
const CANAL = (process.env.SUPREMESA_CANAL || 'https://lukoffmon.github.io/supremesa/canal').replace(/\/+$/, '');
const DATOS = path.join(BASE, 'datos');
const VERSIONES = path.join(BASE, 'versiones');
const ACTUAL = path.join(BASE, 'actual.json');
const LOCAL = path.join(DATOS, 'arranque.json');
const BITACORA = path.join(DATOS, 'arranque.log');
const seg = (nombre, def) => Number(process.env[nombre] || def) * 1000;
const T = {
  primera: seg('SUPREMESA_T_PRIMERA', 20),        // primera búsqueda después de encender
  cada: seg('SUPREMESA_T_CADA', 4 * 3600),        // luego cada 4 horas
  quieto: seg('SUPREMESA_T_QUIETO', 15 * 60),     // sin movimientos para poder aplicar
  mirar: seg('SUPREMESA_T_MIRAR', 60),
  listo: seg('SUPREMESA_T_LISTO', 25),            // lo que se le espera a una versión para arrancar
};

fs.mkdirSync(DATOS, { recursive: true });
const leer = (f, def) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return def; } };
const escribir = (f, o) => { fs.writeFileSync(f + '.tmp', JSON.stringify(o, null, 1)); fs.renameSync(f + '.tmp', f); };
const local = () => leer(LOCAL, {});
function log(t) {
  const l = `${new Date().toISOString()} ${t}\n`;
  try { if (fs.existsSync(BITACORA) && fs.statSync(BITACORA).size > 500000) fs.renameSync(BITACORA, BITACORA + '.1'); fs.appendFileSync(BITACORA, l); } catch { /* disco lleno: seguir */ }
  if (process.stdout.isTTY || process.env.SUPREMESA_LOG) process.stdout.write(l);
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

function pedir(puerto, ruta, { method = 'GET', headers = {}, ms = 1500 } = {}) {
  return new Promise((res) => {
    const q = http.request({ host: '127.0.0.1', port: puerto, path: ruta, method, headers, timeout: ms }, (r) => {
      let t = ''; r.setEncoding('utf8'); r.on('data', (c) => { t += c; }); r.on('end', () => { try { res(JSON.parse(t)); } catch { res(null); } });
    });
    q.on('timeout', () => q.destroy()); q.on('error', () => res(null)); q.end();
  });
}
const vivo = async () => { const p = local().puerto; const i = p && await pedir(p, '/api/info'); return i?.supremesa ? p : 0; };

/* ---------- Abrir la ventana ---------- */
function abrirVentana(url) {
  const suelta = (cmd, args) => { const c = spawn(cmd, args, { detached: true, stdio: 'ignore' }); c.on('error', () => {}); c.unref(); };
  if (process.env.SUPREMESA_SIN_VENTANA) return;
  if (process.platform === 'win32') {
    const e = process.env, dirs = [e['ProgramFiles(x86)'], e.ProgramFiles, e.LOCALAPPDATA].filter(Boolean);
    const nav = [['Microsoft', 'Edge', 'Application', 'msedge.exe'], ['Google', 'Chrome', 'Application', 'chrome.exe']]
      .flatMap((r) => dirs.map((d) => path.join(d, ...r))).find((f) => fs.existsSync(f));
    if (nav) return suelta(nav, ['--app=' + url]);
    return suelta('cmd', ['/c', 'start', '', url]);
  }
  suelta(process.platform === 'darwin' ? 'open' : 'xdg-open', [url]);
}

async function abrir() {
  let p = await vivo();
  if (!p) {
    spawn(process.execPath, [__filename], { cwd: BASE, detached: true, stdio: 'ignore', windowsHide: true }).unref();
    for (let i = 0; i < 120 && !p; i++) { await espera(500); p = await vivo(); }
  }
  if (!p) { log('No se pudo abrir: el servidor no respondió'); process.exitCode = 1; return; }
  abrirVentana(`http://localhost:${p}/`);
}

async function detener() {
  const l = local();
  if (!l.control) return;
  await pedir(l.control, '/detener', { method: 'POST', headers: { 'x-ficha': l.ficha }, ms: 8000 });
  for (let i = 0; i < 40; i++) { if (!(await pedir(l.control, '/vivo', { headers: { 'x-ficha': l.ficha }, ms: 500 }))) return; await espera(250); }
}

/* ---------- Actualizaciones ---------- */
const huella = (b) => crypto.createHash('sha256').update(b).digest('hex');
async function bajar(url) {
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
/* Deja la versión nueva lista en versiones/<build> y devuelve su número, o 0 si no hay. */
async function descargarNueva() {
  const act = leer(ACTUAL, {});
  const v = JSON.parse((await bajar(`${CANAL}/version.json?t=${Date.now()}`)).toString('utf8'));
  if (!Number.isInteger(v.build) || v.build <= (act.build || 0) || (act.malas || []).includes(v.build)) return 0;
  const dir = path.join(VERSIONES, String(v.build));
  if (fs.existsSync(path.join(dir, 'completa'))) return v.build;
  if (!/^[\w.-]+$/.test(v.paquete)) throw new Error('Nombre de paquete inválido');
  const gz = await bajar(`${CANAL}/${v.paquete}`);
  if (huella(gz) !== v.sha256) throw new Error('La huella del paquete no coincide; se descarta');
  desempacar(gz, dir);
  log(`Versión ${v.version} (${v.build}) descargada`);
  return v.build;
}
function desempacar(gz, dir) {
  const { archivos } = JSON.parse(zlib.gunzipSync(gz).toString('utf8'));
  const tmp = dir + '.tmp';
  fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(dir, { recursive: true, force: true });
  for (const [rel, b64] of Object.entries(archivos)) {
    const f = path.normalize(path.join(tmp, rel));
    if (!f.startsWith(tmp + path.sep)) throw new Error('Ruta inválida en el paquete');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, Buffer.from(b64, 'base64'));
  }
  fs.writeFileSync(path.join(tmp, 'completa'), '');
  fs.renameSync(tmp, dir);
}
function limpiarViejas() {
  const a = leer(ACTUAL, {});
  for (const d of fs.readdirSync(VERSIONES)) if (![a.build, a.anterior].map(String).includes(d) && Number(d) < a.build) fs.rmSync(path.join(VERSIONES, d), { recursive: true, force: true });
}

/* ---------- Servidor ---------- */
let hijo = null, puerto = 0, cerrando = false, cambiando = false, pendiente = 0;
function preguntar(msg, tipo, ms = 5000) {
  return new Promise((res) => {
    if (!hijo?.connected) return res(null);
    const h = hijo, fin = (v) => { clearTimeout(t); h.off('message', oir); res(v); };
    const oir = (m) => { if (m?.tipo === tipo) fin(m); };
    const t = setTimeout(() => fin(null), ms);
    h.on('message', oir); h.send(msg);
  });
}
/* Enciende una versión. Resuelve 'listo', 'puerto' (ocupado) o 'falla'. */
function encender(build, p) {
  return new Promise((res) => {
    const dir = path.join(VERSIONES, String(build));
    const h = fork(path.join(dir, 'server.js'), [], { cwd: dir, silent: true, windowsHide: true, execArgv: [], env: { ...process.env, PORT: String(p), SUPREMESA_DATOS: DATOS } });
    let r = null, err = '';
    const fin = (v) => { if (!r) { r = v; clearTimeout(t); res(v); } };
    const t = setTimeout(() => { fin('falla'); h.kill(); }, T.listo);
    h.stdout.resume(); h.stderr.on('data', (d) => { err = (err + d).slice(-2000); });
    h.on('error', () => fin('falla'));
    h.on('message', (m) => { if (m?.tipo === 'listo') { hijo = h; puerto = p; fin('listo'); } if (m?.codigo === 'EADDRINUSE') fin('puerto'); });
    h.on('exit', (c) => {
      const era = r === 'listo'; fin('falla');
      if (err) log('Servidor: ' + err.trim());
      if (era && hijo === h) { hijo = null; if (!cerrando && !cambiando) { log(`El servidor se cerró (${c}); se vuelve a encender`); setTimeout(() => iniciar(), 1000); } }
    });
  });
}
async function apagarHijo() {
  const h = hijo; if (!h) return;
  await new Promise((r) => { const t = setTimeout(() => { h.kill(); r(); }, 6000); h.once('exit', () => { clearTimeout(t); r(); }); if (h.connected) h.send('detener'); else h.kill(); });
  hijo = null;
}
async function iniciar() {
  const a = leer(ACTUAL, {});
  const deseado = Number(process.env.PORT) || local().puerto || 3000;
  for (let k = 0; k < 10; k++) {
    const r = await encender(a.build, deseado + k);
    if (r === 'puerto') continue;                          // ocupado por otro programa: el siguiente
    if (r === 'listo') { escribir(LOCAL, { ...local(), puerto }); log(`Encendido: versión ${a.build}, puerto ${puerto}`); return true; }
    if (a.anterior && fs.existsSync(path.join(VERSIONES, String(a.anterior), 'completa'))) {
      log(`La versión ${a.build} no arrancó; se regresa a la ${a.anterior}`);
      escribir(ACTUAL, { build: a.anterior, malas: [...(a.malas || []), a.build].slice(-20) });
      return iniciar();
    }
    break;
  }
  log('No se pudo encender; se intenta otra vez en 10 segundos');
  if (!cerrando) setTimeout(() => iniciar(), 10000);
  return false;
}
async function aplicar(build) {
  const a = leer(ACTUAL, {});
  cambiando = true;
  try {
    if (hijo) { await preguntar('respaldar', 'respaldado', 15000); await apagarHijo(); }
    escribir(ACTUAL, { build, anterior: a.build, malas: a.malas || [] });
    log(`Se cambia de la versión ${a.build} a la ${build}`);
    pendiente = 0;
    await iniciar();
    limpiarViejas();
  } finally { cambiando = false; }
}
async function buscar() {
  try { const b = await descargarNueva(); if (b) pendiente = b; } catch (e) { log('Actualización: ' + (e.cause?.code || e.message)); }
}
async function mirar() {
  if (!pendiente || cerrando || cambiando) return;
  const q = await preguntar('inactivo?', 'inactivo');
  if (q && q.segundos * 1000 >= T.quieto) await aplicar(pendiente);
}

/* Puerta de control: solo desde esta PC y con la ficha que se crea al encender. También evita dos arranques a la vez. */
function control() {
  const ficha = crypto.randomBytes(16).toString('hex');
  return new Promise((res) => {
    const s = http.createServer(async (q, r) => {
      if (q.headers['x-ficha'] !== ficha) { r.writeHead(403); return r.end('{}'); }
      if (q.url === '/detener' && q.method === 'POST') { await salir(); r.end('{"ok":true}', () => process.exit(0)); return; }
      r.end('{"vivo":true}');
    });
    s.listen(0, '127.0.0.1', () => { escribir(LOCAL, { ...local(), control: s.address().port, ficha }); res(); });
  });
}
async function salir() { cerrando = true; await apagarHijo(); log('Apagado'); }

async function servir() {
  const l = local();
  if (l.control && (await pedir(l.control, '/vivo', { headers: { 'x-ficha': l.ficha } }))?.vivo) return;   // ya está encendido
  await control();
  process.on('SIGINT', async () => { await salir(); process.exit(0); });
  process.on('SIGTERM', async () => { await salir(); process.exit(0); });
  // Lo que ya se había descargado se aplica al encender, antes de abrir.
  const a = leer(ACTUAL, {});
  const lista = fs.readdirSync(VERSIONES).map(Number).filter((n) => n > (a.build || 0) && !(a.malas || []).includes(n) && fs.existsSync(path.join(VERSIONES, String(n), 'completa'))).sort((x, y) => y - x)[0];
  if (lista) await aplicar(lista); else await iniciar();
  setTimeout(buscar, T.primera);
  setInterval(buscar, T.cada);
  setInterval(mirar, T.mirar);
}

if (process.argv.includes('--abrir')) abrir().then(() => process.exit());
else if (process.argv.includes('--detener')) detener().then(() => process.exit(0));
else servir();
