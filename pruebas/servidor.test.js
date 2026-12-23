'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const { carpeta, puertoLibre, hasta, pedir } = require('./ayuda');

let p, dir, h;
const lan = Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal)?.address;
const estado = { config: { businessName: 'Prueba' }, counters: { folio: 0 }, users: [{ id: 'u', pin: '9753' }], orders: [], tables: [], products: [], categories: [] };
before(async () => {
  p = await puertoLibre(); dir = carpeta();
  h = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT: p, SUPREMESA_DATOS: dir, SUPREMESA_CLAVE: '', SUPREMESA_ABIERTO: '' }, stdio: 'ignore' });
  await hasta(async () => (await pedir(p, '/api/info')).json?.supremesa);
  assert.equal((await pedir(p, '/api/init', { method: 'POST', body: { state: estado } })).code, 200);
});
after(() => h.kill());

test('la PC del local entra sin clave', async () => assert.equal((await pedir(p, '/api/state')).json.state.config.businessName, 'Prueba'));
test('otro equipo del wifi necesita la clave', { skip: !lan && 'sin red' }, async () => {
  assert.equal((await pedir(p, '/api/state', { host: lan })).code, 401);
  assert.equal((await pedir(p, '/api/clave', { host: lan })).code, 401);
  const k = (await pedir(p, '/api/clave')).json.clave;
  assert.match(k, /^[A-Z0-9]{10}$/);
  assert.equal((await pedir(p, '/api/state', { host: lan, headers: { 'x-supremesa-clave': k } })).code, 200);
});
test('un túnel de internet hacia esta PC también necesita la clave', async () => assert.equal((await pedir(p, '/api/state', { headers: { host: 'mi-fonda.example.com' } })).code, 401));
test('otra página web no puede escribir en el servidor', async () => {
  const r = await pedir(p, '/api/patch', { method: 'POST', headers: { origin: 'https://malo.example' }, body: { patch: { config: {} } } });
  assert.equal(r.code, 403);
});
test('no se sirven archivos fuera de public/', async () => assert.notEqual((await pedir(p, '/..%2fserver.js')).code, 200));
test('al apagar guarda lo último', async () => {
  await pedir(p, '/api/patch', { method: 'POST', body: { patch: { colls: { orders: { up: [{ id: 'o1', folio: 1, status: 'abierta' }], del: [] } } } } });
  const fin = new Promise((r) => h.on('exit', r)); h.kill('SIGTERM'); await fin;
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'supremesa.json'))).state.orders[0].id, 'o1');
});
