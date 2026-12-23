'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), net = require('net'), http = require('http');
exports.carpeta = () => fs.mkdtempSync(path.join(os.tmpdir(), 'supremesa-'));
exports.puertoLibre = () => new Promise((r) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });
exports.espera = (ms) => new Promise((r) => setTimeout(r, ms));
exports.hasta = async (fn, ms = 15000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('No ocurrió a tiempo: ' + fn); await exports.espera(100); } };
/* http.request (no fetch) porque hay que poder falsear Host y Origin */
exports.pedir = (port, ruta, { method = 'GET', headers = {}, body, host = '127.0.0.1' } = {}) => new Promise((res) => {
  const q = http.request({ host, port, path: ruta, method, headers }, (r) => { let t = ''; r.on('data', (c) => { t += c; }); r.on('end', () => { let j = null; try { j = JSON.parse(t); } catch { /* no es JSON */ } res({ code: r.statusCode, json: j, text: t }); }); });
  q.on('error', () => res({ code: 0 })); if (body) q.write(JSON.stringify(body)); q.end();
});
