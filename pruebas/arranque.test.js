'use strict';
/* Instala en una carpeta temporal, publica versiones en un canal local y comprueba que la PC se actualiza sola,
   conserva los datos, rechaza paquetes alterados y regresa si la versión nueva no arranca. */
const { test, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), http = require('http'), zlib = require('zlib'), crypto = require('crypto');
const { carpeta, puertoLibre, hasta, pedir, espera } = require('./ayuda');

const raiz = path.join(__dirname, '..'), base = carpeta(), canal = carpeta();
const paquete = (build, server = fs.readFileSync(path.join(raiz, 'server.js'))) => ({
  'server.js': server,
  'public/js/version.js': `module.exports={version:'t',build:${build}}`,
  'public/js/patch.js': fs.readFileSync(path.join(raiz, 'public/js/patch.js')),
  'public/js/qrcore.js': fs.readFileSync(path.join(raiz, 'public/js/qrcore.js')),
  'public/index.html': 'v' + build,
});
const publicar = (build, archivos, huellaFalsa) => {
  const gz = zlib.gzipSync(JSON.stringify({ archivos: Object.fromEntries(Object.entries(archivos).map(([k, v]) => [k, Buffer.from(v).toString('base64')])) }));
  fs.writeFileSync(path.join(canal, `p-${build}.gz`), gz);
  fs.writeFileSync(path.join(canal, 'version.json'), JSON.stringify({ version: 't', build, paquete: `p-${build}.gz`, sha256: huellaFalsa || crypto.createHash('sha256').update(gz).digest('hex') }));
};
const actual = () => JSON.parse(fs.readFileSync(path.join(base, 'actual.json')));
const bitacora = () => { try { return fs.readFileSync(path.join(base, 'datos/arranque.log'), 'utf8'); } catch { return ''; } };
let env, puerto;
const correr = (...a) => spawn(process.execPath, [path.join(base, 'arranque.js'), ...a], { env, stdio: 'ignore' });
const web = http.createServer((q, r) => fs.readFile(path.join(canal, path.basename(q.url.split('?')[0])), (e, d) => { r.writeHead(e ? 404 : 200); r.end(d); }));
after(async () => { await new Promise((r) => correr('--detener').on('exit', r)); web.close(); });
const info = async () => (await pedir(puerto, '/api/info')).json;

test('vida de una PC instalada', { timeout: 120000 }, async () => {
  await new Promise((r) => web.listen(0, '127.0.0.1', r));
  puerto = await puertoLibre();
  env = { ...process.env, PORT: puerto, NODE_TEST_CONTEXT: '', SUPREMESA_BASE: base, SUPREMESA_CANAL: `http://127.0.0.1:${web.address().port}`, SUPREMESA_SIN_VENTANA: '1', SUPREMESA_T_PRIMERA: '1', SUPREMESA_T_CADA: '1', SUPREMESA_T_MIRAR: '0.3', SUPREMESA_T_QUIETO: '3', SUPREMESA_T_LISTO: '5' };
  fs.copyFileSync(path.join(raiz, 'instalador/arranque.js'), path.join(base, 'arranque.js'));
  for (const [f, t] of Object.entries(paquete(1))) { const d = path.join(base, 'versiones/1', f); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.writeFileSync(d, t); }
  fs.writeFileSync(path.join(base, 'versiones/1/completa'), '');
  fs.writeFileSync(path.join(base, 'actual.json'), '{"build":1}');

  const abrir = correr('--abrir');
  assert.equal(await new Promise((r) => abrir.on('exit', r)), 0, 'abre');
  assert.equal((await info()).build, 1);
  await pedir(puerto, '/api/init', { method: 'POST', body: { state: { config: { businessName: 'Fonda' }, counters: { folio: 7 }, orders: [], users: [] } } });

  // Mientras hay movimientos no se reinicia, aunque ya exista una versión nueva.
  publicar(2, paquete(2));
  const t = Date.now();
  while (Date.now() - t < 5000) { await pedir(puerto, '/api/patch', { method: 'POST', body: { patch: { counters: { folio: 8 } } } }); assert.equal((await info())?.build, 1); await espera(300); }
  // En calma, se actualiza sola y los datos siguen.
  await hasta(async () => (await info())?.build === 2);
  assert.equal((await pedir(puerto, '/api/state')).json.state.counters.folio, 8);
  assert.ok(fs.existsSync(path.join(base, 'datos/respaldos/antes-de-actualizar.json')));

  // Paquete alterado: se descarta.
  publicar(3, paquete(3), 'f'.repeat(64));
  await hasta(() => /huella/.test(bitacora()));
  assert.equal((await info()).build, 2);

  // Versión que no arranca: regresa sola a la anterior y no la vuelve a intentar.
  publicar(4, paquete(4, 'process.exit(1)'));
  await hasta(() => (actual().malas || []).includes(4), 30000);
  await hasta(async () => (await info())?.build === 2);
  await espera(2500);
  assert.equal((await info()).build, 2);
  assert.equal((await pedir(puerto, '/api/state')).json.state.config.businessName, 'Fonda');

  // Encender dos veces no duplica el servidor; apagar lo cierra de verdad.
  const otra = correr(); await new Promise((r) => otra.on('exit', r));
  await new Promise((r) => correr('--detener').on('exit', r));
  assert.equal((await pedir(puerto, '/api/info')).code, 0);
});
