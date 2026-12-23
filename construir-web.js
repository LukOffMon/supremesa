/* Arma todo lo que se publica (carpeta web/, para GitHub Pages, Cloudflare Pages o Netlify):
   web/              → sitio (presentación, capacitación, instalación)
   web/app/          → la app
   web/canal/        → paquete con el que se actualizan solas las PC instaladas
   web/descargas/    → instalador de Windows (solo si ya existe en dist/, ver instalador/construir.sh)
   y dist/pc/        → lo que el instalador de Windows copia en la PC.
   Si existe nube.json aquí ({"url": "...", "key": "sb_publishable_..."}) se copia a la app
   para que los equipos nuevos solo pidan el código de vinculación.
   Uso: node construir-web.js */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { execSync } = require('child_process');

const root = __dirname;
const out = path.join(root, 'web');
const pc = path.join(root, 'dist', 'pc');
const { version } = require('./package.json');
/* Número que siempre crece: la fecha del commit. Con cambios sin guardar se usa la hora actual. */
const build = Number(process.env.SUPREMESA_BUILD) || (() => {
  try {
    if (execSync('git status --porcelain -uno', { cwd: root }).toString().trim()) throw new Error();
    return Number(execSync('git log -1 --format=%ct', { cwd: root }).toString());
  } catch { return Math.floor(Date.now() / 1000); }
})();

const walk = (d, base = d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name), base) : [path.relative(base, path.join(d, e.name)).split(path.sep).join('/')]).sort();
const replaceOnce = (f, pairs) => {
  let t = fs.readFileSync(f, 'utf8');
  for (const [a, b] of pairs) { if (t.split(a).length !== 2) throw new Error(`${f}: no se encontró «${a}»`); t = t.replace(a, () => b); }
  fs.writeFileSync(f, t);
};

/* App con su versión escrita */
function app(dir) {
  fs.cpSync(path.join(root, 'public'), dir, { recursive: true });
  replaceOnce(path.join(dir, 'js/version.js'), [["{ version: 'desarrollo', build: 0 }", JSON.stringify({ version, build })]]);
  const files = walk(dir).filter((f) => f !== 'sw.js');
  replaceOnce(path.join(dir, 'sw.js'), [['const BUILD = 0;', `const BUILD = ${build};`], ['const FILES = [];', `const FILES = ${JSON.stringify(files)};`]]);
}

fs.rmSync(out, { recursive: true, force: true });
fs.rmSync(pc, { recursive: true, force: true });
fs.cpSync(path.join(root, 'sitio'), out, { recursive: true });
app(path.join(out, 'app'));
fs.mkdirSync(path.join(out, 'app', 'demos'), { recursive: true });
for (const f of fs.readdirSync(path.join(root, 'demos')).filter((f) => f.endsWith('.json'))) fs.copyFileSync(path.join(root, 'demos', f), path.join(out, 'app', 'demos', f));

const nube = path.join(root, 'nube.json');
if (fs.existsSync(nube)) {
  const j = JSON.parse(fs.readFileSync(nube, 'utf8'));
  if (!j.url || !j.key || /service_role|sb_secret_/.test(j.key)) throw new Error('nube.json debe tener url y la clave PÚBLICA (publishable), nunca la secreta');
  fs.copyFileSync(nube, path.join(out, 'app', 'nube.json'));
}

/* Versión para PC: servidor + app */
const v = path.join(pc, 'versiones', String(build));
app(path.join(v, 'public'));
fs.copyFileSync(path.join(root, 'server.js'), path.join(v, 'server.js'));
if (fs.existsSync(nube)) fs.copyFileSync(nube, path.join(v, 'public', 'nube.json'));
const archivos = Object.fromEntries(walk(v).map((f) => [f, fs.readFileSync(path.join(v, f)).toString('base64')]));
fs.writeFileSync(path.join(v, 'completa'), '');
fs.writeFileSync(path.join(pc, 'actual.json'), JSON.stringify({ build }));
fs.copyFileSync(path.join(root, 'instalador', 'arranque.js'), path.join(pc, 'arranque.js'));

const gz = zlib.gzipSync(JSON.stringify({ archivos }), { level: 9 });
const paquete = `supremesa-${build}.json.gz`;
fs.mkdirSync(path.join(out, 'canal'), { recursive: true });
fs.writeFileSync(path.join(out, 'canal', paquete), gz);
fs.writeFileSync(path.join(out, 'canal', 'version.json'), JSON.stringify({ version, build, paquete, sha256: crypto.createHash('sha256').update(gz).digest('hex') }));

const exe = path.join(root, 'dist', 'Supremesa-Instalar.exe');
if (fs.existsSync(exe)) { fs.mkdirSync(path.join(out, 'descargas'), { recursive: true }); fs.copyFileSync(exe, path.join(out, 'descargas', 'Supremesa-Instalar.exe')); }

fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log(`web/ lista: ${walk(out).length} archivos, versión ${version} (${build})${fs.existsSync(nube) ? ', con nube.json' : ''}${fs.existsSync(exe) ? ', con instalador de Windows' : ', sin instalador de Windows'}.`);
