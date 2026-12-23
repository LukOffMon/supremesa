#!/usr/bin/env node
/* Supremesa POS — servidor local / web sin dependencias.
   Uso:  node server.js            (puerto 3000)
         PORT=8080 SUPREMESA_CLAVE=mi-clave node server.js
   Sirve la app (carpeta public/) y sincroniza en tiempo real a todos los equipos conectados.
   La PC donde corre entra directo; los demás equipos necesitan la clave, que viaja en el QR de
   Configuración → Vincular celular. SUPREMESA_ABIERTO=1 quita la clave (solo para pruebas).
   En las PC instaladas lo arranca instalador/arranque.js, que también lo actualiza. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const Patch = require('./public/js/patch.js');
const QrCore = require('./public/js/qrcore.js');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC = path.join(__dirname, 'public');
const DATA_DIR = process.env.SUPREMESA_DATOS || path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'supremesa.json');
const VERSION = (() => { try { return require('./public/js/version.js'); } catch { return { version: '0', build: 0 }; } })();
const MAX_BODY = 20 * 1024 * 1024;
const MAX_PUBLIC_BODY = 64 * 1024;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

/* ---------- Estado persistente ---------- */
fs.mkdirSync(DATA_DIR, { recursive: true });
let rev = 0, state = null;
try { const saved = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); rev = saved.rev || 0; state = saved.state || null; } catch { /* primera ejecución */ }

/* Clave del local: se crea sola la primera vez. Sin ella, cualquiera en el wifi (también los clientes
   que abren el menú QR) podría leer ventas y PIN. */
const CLAVE_FILE = path.join(DATA_DIR, 'clave.txt');
const FIXED_KEY = process.env.SUPREMESA_CLAVE || '';
const KEY = (() => {
  if (FIXED_KEY) return FIXED_KEY;
  if (process.env.SUPREMESA_ABIERTO === '1') return '';
  try { const k = fs.readFileSync(CLAVE_FILE, 'utf8').trim(); if (k) return k; } catch { /* primera ejecución */ }
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const k = Array.from(crypto.randomBytes(10), (b) => abc[b % abc.length]).join('');
  fs.writeFileSync(CLAVE_FILE, k, { mode: 0o600 });
  return k;
})();

let writeTimer = null, lastChange = 0;
function writeNow() {
  clearTimeout(writeTimer); writeTimer = null;
  if (!state) return;
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ rev, state }));
  fs.renameSync(tmp, DATA_FILE); // escritura atómica: nunca queda un archivo a medias
}
function persist() {
  lastChange = Date.now();
  clearTimeout(writeTimer);
  writeTimer = setTimeout(writeNow, 200);
}
// Respaldo diario automático (se conservan 30)
function dailyBackup() {
  if (!state) return;
  const dir = path.join(DATA_DIR, 'respaldos');
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, `supremesa_${new Date().toISOString().slice(0, 10)}.json`);
  if (!fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify({ rev, state }));
  fs.readdirSync(dir).filter((x) => x.startsWith('supremesa_')).sort().slice(0, -30).forEach((x) => fs.unlinkSync(path.join(dir, x)));
}
setInterval(dailyBackup, 60 * 60 * 1000);

/* ---------- Tiempo real (Server-Sent Events) ---------- */
const clients = new Set();
function broadcast(from) {
  const msg = `data: ${JSON.stringify({ rev, from })}\n\n`;
  clients.forEach((res) => res.write(msg));
}
setInterval(() => clients.forEach((res) => res.write(': ping\n\n')), 25000);

/* ---------- Utilidades HTTP ---------- */
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const isLoopback = (ip) => ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
/* La propia PC entra sin clave. Se exige que la dirección escrita también sea local, para que un túnel
   hacia internet (que llega como 127.0.0.1 con otro dominio) sí pida la clave. */
const isThisPC = (req) => !FIXED_KEY && isLoopback(req.socket.remoteAddress) && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '');
/* Otra página web abierta en la PC no puede mandar datos aquí. */
const foreignOrigin = (req) => { const o = req.headers.origin; if (!o) return false; try { return new URL(o).host !== req.headers.host; } catch { return true; } };
function authorized(req, url) {
  if (!KEY || isThisPC(req)) return true;
  const given = req.headers['x-supremesa-clave'] || url.searchParams.get('clave') || '';
  const a = Buffer.from(String(given)), b = Buffer.from(KEY);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function readBody(req, max = MAX_BODY) {
  if (req.url.startsWith('/api/public/')) max = MAX_PUBLIC_BODY;
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > max) { reject(new Error('demasiado grande')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
function lanAddresses() {
  // Las redes de máquinas virtuales y VPN no sirven para los celulares; se dejan al final.
  const virtual = (n) => /vethernet|virtual|vmware|vbox|wsl|docker|hyper-v|tailscale|zerotier|loopback|^br-|^veth|^tun|^tap/i.test(n);
  return Object.entries(os.networkInterfaces()).flatMap(([n, l]) => (l || []).filter((i) => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.')).map((i) => [virtual(n), i.address]))
    .sort((a, b) => a[0] - b[0]).map(([, ip]) => `http://${ip}:${PORT}`);
}

/* ---------- Menú QR público (sin clave: solo expone el menú y recibe solicitudes) ---------- */
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now(), list = (hits.get(ip) || []).filter((t) => now - t < 60000);
  list.push(now); hits.set(ip, list);
  return list.length > 12;
}
function publicMenu(tableId) { return QrCore.menuFor(state, tableId); }
function publicRequest(body) {
  const r = QrCore.request(state, body, 'qr_' + crypto.randomBytes(6).toString('hex'), new Date().toISOString());
  state.qrRequests = state.qrRequests || [];
  state.qrRequests.push(r);
  if (state.qrRequests.length > 2000) state.qrRequests = state.qrRequests.slice(-1500);
  return r;
}

/* ---------- Rutas ---------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p.startsWith('/api/') && foreignOrigin(req)) return send(res, 403, { error: 'Origen no permitido' });
    if (p === '/api/info') return send(res, 200, { supremesa: true, auth: !!KEY && !isThisPC(req), hasState: !!state, urls: lanAddresses(), version: VERSION.version, build: VERSION.build });
    if (p === '/api/public/menu') {
      if (!state) return send(res, 503, { error: 'El restaurante aún no está configurado' });
      return send(res, 200, publicMenu(url.searchParams.get('mesa')));
    }
    if (p === '/api/public/request' && req.method === 'POST') {
      if (!state) return send(res, 503, { error: 'El restaurante aún no está configurado' });
      if (rateLimited(req.socket.remoteAddress)) return send(res, 429, { error: 'Demasiadas solicitudes, espera un momento' });
      try {
        const r = publicRequest(await readBody(req));
        rev += 1; persist(); broadcast('qr');
        return send(res, 200, { ok: true, id: r.id });
      } catch (e) { return send(res, 400, { error: e.message }); }
    }
    if (p.startsWith('/api/')) {
      if (!authorized(req, url)) return send(res, 401, { error: 'Clave incorrecta' });
      if (p === '/api/clave' && req.method === 'GET') return send(res, 200, { clave: KEY, urls: lanAddresses() });
      if (p === '/api/state' && req.method === 'GET') return send(res, 200, { rev, state });
      if (p === '/api/init' && req.method === 'POST') {
        const body = await readBody(req);
        if (state) return send(res, 409, { error: 'El servidor ya tiene datos', rev });
        if (!body.state || !Array.isArray(body.state.orders)) return send(res, 400, { error: 'Datos inválidos' });
        state = body.state; rev = 1; persist(); broadcast(body.device);
        return send(res, 200, { rev });
      }
      if (p === '/api/patch' && req.method === 'POST') {
        const body = await readBody(req);
        if (!state) return send(res, 409, { error: 'Servidor sin datos' });
        const adjusted = Patch.apply(state, body.patch, true);
        rev += 1; persist(); broadcast(body.device);
        return send(res, 200, { rev, adjusted });
      }
      if (p === '/api/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write(`data: ${JSON.stringify({ rev, build: VERSION.build })}\n\n`);
        clients.add(res);
        req.on('close', () => clients.delete(res));
        return;
      }
      return send(res, 404, { error: 'No existe' });
    }
    // Archivos estáticos (solo dentro de public/)
    const rel = decodeURIComponent(p === '/' ? '/index.html' : p);
    const file = path.normalize(path.join(PUBLIC, rel));
    if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404); return res.end('No encontrado'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      fs.createReadStream(file).pipe(res);
    });
  } catch (e) {
    send(res, 400, { error: e.message });
  }
});

server.on('error', (e) => {
  if (process.send) process.send({ tipo: 'error', codigo: e.code });
  console.error(e.code === 'EADDRINUSE' ? `  El puerto ${PORT} ya está en uso.` : e.message);
  process.exit(e.code === 'EADDRINUSE' ? 98 : 1);
});
server.listen(PORT, HOST, () => {
  console.log('\n  Supremesa POS en marcha');
  console.log(`  En este equipo:     http://localhost:${PORT}`);
  lanAddresses().forEach((u) => console.log(`  Celulares y PCs:    ${u}   (misma red wifi)`));
  console.log(KEY ? `  Clave para los demás equipos: ${FIXED_KEY ? '(la de SUPREMESA_CLAVE)' : KEY}` : '  Sin clave (SUPREMESA_ABIERTO): cualquiera en la red puede entrar.');
  console.log(`  Datos en: ${DATA_FILE}\n`);
  dailyBackup();
  if (process.send) process.send({ tipo: 'listo', puerto: PORT, build: VERSION.build });
});

const stop = () => { try { writeNow(); } finally { process.exit(0); } };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
/* Órdenes de arranque.js. «inactivo» evita reiniciar para actualizar a media comanda. */
process.on('message', (m) => {
  if (m === 'detener') stop();
  if (m === 'inactivo?') process.send({ tipo: 'inactivo', segundos: Math.round((Date.now() - lastChange) / 1000), abiertas: (state?.orders || []).filter((o) => o.status === 'abierta').length });
  if (m === 'respaldar') {
    writeNow();
    if (state) { const d = path.join(DATA_DIR, 'respaldos'); fs.mkdirSync(d, { recursive: true }); fs.copyFileSync(DATA_FILE, path.join(d, 'antes-de-actualizar.json')); }
    process.send({ tipo: 'respaldado' });
  }
});
if (process.send) process.on('disconnect', stop);
