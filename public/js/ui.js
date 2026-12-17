/* Supremesa POS — utilidades de interfaz */
'use strict';

// Marca de Supremesa: dos respaldos de silla forman la S alrededor de la mesa.
const LOGO_SVG = '<svg viewBox="0 0 512 512" aria-hidden="true"><g fill="none" stroke="#F5B301" stroke-width="50" stroke-linecap="round"><path d="M339.1 112.0A96 96 0 1 0 200.9 238.6"/><path d="M172.9 400.0A96 96 0 1 0 311.1 273.4"/></g><circle cx="256" cy="256" r="56" fill="#D9381E"/></svg>';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = (iso) => new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
const fmtDateTime = (iso) => new Date(iso).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' });
const minutesSince = (iso) => Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
const todayStr = (d = new Date()) => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); };

const UI = {
  toast(msg, kind = 'ok') {
    const t = document.createElement('div');
    t.className = 'toast ' + kind;
    t.textContent = msg;
    const box = $('#toasts'); box.appendChild(t);
    while (box.children.length > 2) box.firstElementChild.remove();   // como mucho 2 avisos a la vez
    const ms = kind === 'err' ? 3200 : Math.min(3200, 1600 + msg.length * 25);
    setTimeout(() => t.classList.add('out'), ms);
    setTimeout(() => t.remove(), ms + 400);
  },

  /* Modal genérico. Devuelve {el, close}. onClose se ejecuta al cerrar. */
  modal({ title, body, actions = [], wide = false, onClose }) {
    const wrap = document.createElement('div');
    wrap.className = 'modal-back';
    wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header><h3>${esc(title)}</h3><button class="icon-btn" data-x aria-label="Cerrar">✕</button></header>
      <div class="modal-body"></div>
      <footer></footer></div>`;
    const bodyEl = $('.modal-body', wrap);
    if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.appendChild(body);
    const foot = $('footer', wrap);
    const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    actions.forEach((a) => {
      const b = document.createElement('button');
      b.className = 'btn ' + (a.kind || '');
      b.textContent = a.label;
      b.addEventListener('click', () => { const r = a.onClick ? a.onClick(wrap) : undefined; if (r !== false) close(); });
      foot.appendChild(b);
    });
    if (!actions.length) foot.remove();
    $('[data-x]', wrap).addEventListener('click', close);
    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
    $('#modals').appendChild(wrap);
    // Mover el foco al modal evita que Enter active botones que quedaron detrás.
    const box = $('.modal', wrap); box.tabIndex = -1;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    const first = $('input,select,textarea', bodyEl);
    setTimeout(() => (first || box).focus(), 30);
    return { el: wrap, close };
  },

  confirm(title, msg, okLabel = 'Aceptar', kind = 'primary') {
    return new Promise((res) => {
      let ok = false;
      UI.modal({ title, body: `<p>${esc(msg)}</p>`, onClose: () => res(ok), actions: [
        { label: 'Cancelar' },
        { label: okLabel, kind, onClick: () => { ok = true; } },
      ] });
    });
  },

  prompt(title, label, value = '', type = 'text') {
    return new Promise((res) => {
      let out = null;
      UI.modal({ title, body: `<label class="fld">${esc(label)}<input id="pr-in" type="${type}" value="${esc(value)}"></label>`, onClose: () => res(out), actions: [
        { label: 'Cancelar' },
        { label: 'Aceptar', kind: 'primary', onClick: (w) => { out = $('#pr-in', w).value; } },
      ] }).el.querySelector('#pr-in').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.closest('.modal').querySelector('footer .primary').click(); });
    });
  },

  /* Formulario declarativo: fields = [{key,label,type,options,step,required}] */
  form(title, fields, values = {}, { wide = false, extra = '' } = {}) {
    return new Promise((res) => {
      let out = null;
      const html = fields.map((f) => {
        const v = values[f.key] ?? f.default ?? '';
        if (f.type === 'select') return `<label class="fld">${esc(f.label)}<select name="${f.key}">${f.options.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(v) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>`;
        if (f.type === 'checkbox') return `<label class="chk"><input type="checkbox" name="${f.key}" ${v ? 'checked' : ''}> ${esc(f.label)}</label>`;
        if (f.type === 'textarea') return `<label class="fld">${esc(f.label)}<textarea name="${f.key}" rows="3">${esc(v)}</textarea></label>`;
        return `<label class="fld">${esc(f.label)}<input name="${f.key}" type="${f.type || 'text'}" ${f.step ? `step="${f.step}"` : ''} ${f.required ? 'required' : ''} value="${esc(v)}"></label>`;
      }).join('') + extra;
      const m = UI.modal({ title, wide, body: `<form class="grid-form">${html}</form>`, onClose: () => res(out), actions: [
        { label: 'Cancelar' },
        { label: 'Guardar', kind: 'primary', onClick: (w) => {
          const form = $('form', w);
          if (!form.reportValidity()) return false;
          out = {};
          fields.forEach((f) => {
            const el = form.elements[f.key];
            out[f.key] = f.type === 'checkbox' ? el.checked : f.type === 'number' ? (f.blank && el.value === '' ? '' : Number(el.value)) : el.value.trim();
          });
        } },
      ] });
      $('form', m.el).addEventListener('submit', (e) => { e.preventDefault(); $('footer .primary', m.el).click(); });
    });
  },

  /* Teclado de PIN táctil */
  pinPad(onSubmit, { title = 'Ingresa tu PIN' } = {}) {
    const el = document.createElement('div');
    el.className = 'pinpad';
    el.innerHTML = `<div class="pin-title">${esc(title)}</div><div class="pin-dots"></div>
      <div class="pin-keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, '✓'].map((k) => `<button type="button" data-k="${k}">${k}</button>`).join('')}</div>`;
    let pin = '';
    const dots = $('.pin-dots', el);
    const draw = () => { dots.textContent = '•'.repeat(pin.length) || ' '; };
    const press = (k) => {
      if (k === '⌫') pin = pin.slice(0, -1);
      else if (k === '✓') { const ok = onSubmit(pin); if (!ok) { el.classList.add('shake'); setTimeout(() => el.classList.remove('shake'), 400); } pin = ''; }
      else if (pin.length < 8) pin += k;
      draw();
    };
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); });
    el.handleKey = (e) => {
      if (e.target.closest && e.target.closest('input,textarea,select')) return;
      // Con una ventana abierta, solo su teclado recibe las teclas (no el de inicio de sesión de atrás).
      if (!el.closest('.modal') && document.querySelector('.modal-back')) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('⌫');
      else if (e.key === 'Enter') { e.preventDefault(); press('✓'); }
      else return;
      e.preventDefault();
    };
    draw();
    return el;
  },

  /* Pide PIN de supervisor (admin o cajero). Resuelve con el usuario o null. */
  supervisor(reason) {
    return new Promise((res) => {
      let user = null;
      const pad = UI.pinPad((pin) => {
        const u = Store.db.users.find((x) => x.active && x.pin === pin && (x.role === 'admin' || x.role === 'cajero'));
        if (!u) return false;
        user = u; m.close(); return true;
      }, { title: 'Autorización: ' + reason });
      const m = UI.modal({ title: 'Se requiere supervisor', body: pad, onClose: () => { document.removeEventListener('keydown', pad.handleKey); res(user); } });
      document.addEventListener('keydown', pad.handleKey);
    });
  },

  downloadFile(name, content, type = 'text/plain') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = name;
    try { document.body.appendChild(a); a.click(); a.remove(); } catch (e) { UI.toast('Este visor no permite descargas; abre Supremesa directamente en el navegador', 'err'); }
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },

  printHTML(html) {
    const area = $('#print-area');
    area.innerHTML = html;
    // Si el navegador no permite imprimir (p. ej. dentro de un visor), se muestra el ticket en pantalla.
    try { window.print(); } catch (e) { UI.modal({ title: 'Vista del ticket', body: html }); }
  },
};

/* ---------- Pantalla dividida (celular en vertical) ----------
   Dos zonas que se desplazan cada una por su lado, separadas por una barra que se arrastra.
   La barra se acomoda en 4 alturas, recuerda la última, y con doble toque intercambia las zonas. */
const Split = {
  SNAPS: [24, 40, 56, 72],
  defaults: { comanda: 40, cocina: 72 },
  get(key) { const d = { sa: Split.defaults[key] || 40, swap: false }; try { return { ...d, ...JSON.parse(localStorage.getItem('supremesa.split.' + key) || '{}') }; } catch { return d; } },
  set(key, patch) { try { localStorage.setItem('supremesa.split.' + key, JSON.stringify({ ...Split.get(key), ...patch })); } catch { /* sin almacenamiento */ } },
  /* La primera zona visible toma sa% del espacio libre (sin contar cabecera, barra y botones). */
  size(root, sa) { root.style.setProperty('--sg', sa); root.style.setProperty('--sb', 100 - sa); root.dataset.sa = Math.round(sa); },
  phone() { return matchMedia('(max-width: 760px)').matches; },
  swap(root, key) { const v = !Split.get(key).swap; Split.set(key, { swap: v }); root.classList.toggle('swap', v); },
  bind(root, key) {
    const v = Split.get(key);
    Split.size(root, v.sa);
    root.classList.toggle('swap', v.swap);
    const grip = root.querySelector('.grip'); if (!grip) return;
    const area = () => (root.querySelector('.pa')?.offsetHeight || 0) + (root.querySelector('.pb')?.offsetHeight || 0) || 1;
    const snap = (sa) => Split.SNAPS.reduce((a, b) => (Math.abs(b - sa) < Math.abs(a - sa) ? b : a));
    const put = (sa) => { Split.size(root, sa); Split.set(key, { sa }); };
    let st = null;
    grip.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      st = { y: e.clientY, sa: Split.get(key).sa, cur: null };
      try { grip.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
      root.classList.add('dragging');
    });
    grip.addEventListener('pointermove', (e) => {
      if (!st) return;
      const dy = e.clientY - st.y;
      if (st.cur === null && Math.abs(dy) < 6) return;
      st.cur = Math.max(14, Math.min(82, st.sa + (dy / area()) * 100));
      Split.size(root, st.cur);
    });
    const end = () => {
      if (!st) return;
      root.classList.remove('dragging');
      if (st.cur !== null) put(snap(st.cur));
      else { const now = Date.now(); if (now - (Split.tap || 0) < 380) { Split.tap = 0; Split.swap(root, key); } else Split.tap = now; }
      st = null;
    };
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
    grip.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      const i = Split.SNAPS.indexOf(snap(Split.get(key).sa));
      put(Split.SNAPS[Math.max(0, Math.min(Split.SNAPS.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]);
    });
    root.querySelector('[data-swap]')?.addEventListener('click', () => Split.swap(root, key));
    if (!localStorage.getItem('supremesa.split.tip')) {
      try { localStorage.setItem('supremesa.split.tip', '1'); } catch { /* sin almacenamiento */ }
      setTimeout(() => UI.toast('Arrastra la barra para dar más espacio a una zona. Doble toque: intercambiarlas.'), 400);
    }
  },
  gripHTML(label) {
    return `<div class="grip" role="separator" aria-orientation="horizontal" aria-label="Ajustar división de la pantalla" tabindex="0"><span class="gl">${label}</span><button class="gs" data-swap aria-label="Intercambiar zonas" title="Intercambiar zonas"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/></svg></button></div>`;
  },
};
