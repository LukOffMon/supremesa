// Genera el logo de Supremesa: una «S» hecha con dos respaldos de silla vistos
// desde arriba, alrededor de una mesa redonda. Uso: node demos/crear-logo.js
'use strict';
const fs = require('fs');
const path = require('path');

const TOP = 'M339.1 112.0A96 96 0 1 0 200.9 238.6';
const BOT = 'M172.9 400.0A96 96 0 1 0 311.1 273.4';
const W = 50, MESA = 56;
const COLORS = { ink: '#17140F', maiz: '#F5B301', chile: '#D9381E' };

// Solo la marca, para incrustar: trazos con currentColor y mesa en chile.
const glyph = (stroke = 'currentColor', mesa = COLORS.chile) =>
  `<g fill="none" stroke="${stroke}" stroke-width="${W}" stroke-linecap="round"><path d="${TOP}"/><path d="${BOT}"/></g><circle cx="256" cy="256" r="${MESA}" fill="${mesa}"/>`;

const tile = (rx) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${rx}" fill="${COLORS.ink}"/>${glyph(COLORS.maiz)}</svg>`;

const wordmark = (ink = COLORS.ink) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1780 512"><rect width="512" height="512" rx="116" fill="${COLORS.ink}"/>${glyph(COLORS.maiz)}<text x="590" y="330" font-family="Figtree, 'Segoe UI', Arial, sans-serif" font-weight="800" font-size="230" letter-spacing="-6" fill="${ink}">supremesa</text></svg>`;

const root = path.join(__dirname, '..');
const out = (rel, txt) => { fs.writeFileSync(path.join(root, rel), txt); console.log('escrito', rel); };
out('public/icons/icon.svg', tile(116));
out('public/icons/icon-full.svg', tile(0));
out('public/icons/logo.svg', wordmark());
out('public/icons/logo-claro.svg', wordmark('#FFFFFF'));
module.exports = { glyph, COLORS };
