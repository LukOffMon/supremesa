/* Arma la carpeta web/ para publicar gratis en GitHub Pages, Cloudflare Pages o Netlify:
   web/            → sitio (presentación, capacitación, instalación)
   web/app/        → la app Supremesa
   web/app/demos/  → menús de ejemplo para «Restaurar respaldo»
   Si existe nube.json en esta carpeta ({"url": "...", "key": "sb_publishable_..."}) se copia a web/app/
   para que los equipos nuevos solo pidan el código de vinculación.
   Uso: node construir-web.js */
'use strict';
const fs = require('fs');
const path = require('path');

const root = __dirname;
const out = path.join(root, 'web');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'sitio'), out, { recursive: true });
fs.cpSync(path.join(root, 'public'), path.join(out, 'app'), { recursive: true });
fs.mkdirSync(path.join(out, 'app', 'demos'), { recursive: true });
for (const f of fs.readdirSync(path.join(root, 'demos')).filter((f) => f.endsWith('.json'))) {
  fs.copyFileSync(path.join(root, 'demos', f), path.join(out, 'app', 'demos', f));
}
const nube = path.join(root, 'nube.json');
if (fs.existsSync(nube)) {
  const j = JSON.parse(fs.readFileSync(nube, 'utf8'));
  if (!j.url || !j.key || /service_role|sb_secret_/.test(j.key)) throw new Error('nube.json debe tener url y la clave PÚBLICA (publishable), nunca la secreta');
  fs.copyFileSync(nube, path.join(out, 'app', 'nube.json'));
}
fs.writeFileSync(path.join(out, '.nojekyll'), '');
const count = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(path.join(d, e.name)) : 1), 0);
console.log(`web/ lista: ${count(out)} archivos${fs.existsSync(nube) ? ' (con nube.json)' : ''}. Súbela a GitHub Pages o Cloudflare Pages.`);
