/* Supremesa POS — modo nube (Supabase). Cada restaurante o sucursal es un "local" con sus equipos vinculados.
   Los equipos mandan cambios a un historial ordenado y todos lo aplican igual, así llegan al mismo resultado.
   Sin internet cada equipo sigue trabajando y manda sus cambios al volver. */
'use strict';

const CLOUD_KEY = 'supremesa.nube';
const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
const strHash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + s.length.toString(36); };
const b64u = { enc: (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), dec: (s) => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))) };

const CLOUD_ERRORS = {
  codigo_alta_incorrecto: 'El código de alta no es correcto. Lo da el script de instalación de Supabase.',
  codigo_invalido: 'El código no existe o ya venció. Dura 15 minutos y sirve para un solo equipo.',
  equipo_no_autorizado: 'Este equipo fue desvinculado del restaurante.',
  demasiados_codigos: 'Hay demasiados códigos sin usar. Espera 15 minutos.',
  local_no_encontrado: 'Restaurante no encontrado.',
};

const Cloud = {
  cfg: null,
  confirmed: null,     // estado que resulta de aplicar el historial de la nube
  hasta: 0,            // último cambio del historial ya aplicado
  sent: [],            // cambios de este equipo enviados (o por enviar) que aún no regresan en el historial
  expected: null,      // confirmed + sent: base para saber qué falta por enviar
  estadoHasta: 0, menuHash: null, lastPub: null,
  pulling: null, pushing: false, timer: null, retry: null, ws: null, hb: null, wsRef: 1,

  saved() { try { return JSON.parse(localStorage.getItem(CLOUD_KEY)) || { list: {} }; } catch { return { list: {} }; } },
  write(s) { try { localStorage.setItem(CLOUD_KEY, JSON.stringify(s)); } catch { /* sin almacenamiento */ } },

  /* Antes de cargar los datos: decide en qué espacio guardar. */
  boot() {
    const s = this.saved();
    this.cfg = (s.active && s.list[s.active]) || null;
    Store.ns = this.cfg ? this.cfg.local : '';
    return !!this.cfg;
  },

  async rpc(fn, args, cfg = this.cfg) {
    const h = { apikey: cfg.key, 'Content-Type': 'application/json' };
    if (/^eyJ/.test(cfg.key)) h.Authorization = 'Bearer ' + cfg.key;
    const r = await fetch(cfg.url.replace(/\/+$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers: h, body: JSON.stringify(args), cache: 'no-store' });
    const t = await r.text();
    let j = null; try { j = t ? JSON.parse(t) : null; } catch { /* respuesta vacía */ }
    if (!r.ok) { const e = new Error(CLOUD_ERRORS[j?.message] || j?.message || 'Error ' + r.status); e.code = j?.message || 'http_' + r.status; throw e; }
    return j;
  },

  async start() {
    const saved = await KV.get('nube:' + this.cfg.local);
    if (saved) { this.confirmed = saved.confirmed; this.hasta = saved.hasta || 0; this.sent = saved.sent || []; }
    this.expected = this.rebuild();
    Sync.info = { nube: true, nombre: this.cfg.nombre };
    Store.onChange(() => this.schedulePush());
    window.addEventListener('online', () => this.sync());
    this.connectWS();
    setInterval(() => { if (!this.ws || this.ws.readyState !== 1 || Sync.status !== 'online') this.sync(); }, 15000);
    setInterval(() => this.sync(), 30000);
    if (!(await this.sync())) this.scheduleRetry();
  },

  rebuild() {
    if (!this.confirmed) return null;
    const e = clone(this.confirmed);
    this.sent.forEach((s) => Patch.apply(e, clone(s.patch)));
    return e;
  },

  persist() {
    clearTimeout(this.pt);
    this.pt = setTimeout(() => KV.set('nube:' + this.cfg.local, { confirmed: this.confirmed, hasta: this.hasta, sent: this.sent }), 400);
  },

  async sync() { const ok = await this.pull(); if (ok) await this.push(); return ok; },

  /* Trae del historial lo que falta y lo combina con lo que este equipo no ha enviado. */
  pull() {
    if (this.pulling) { this.again = true; return this.pulling; }
    this.pulling = (async () => {
      try {
        let more = true, first = true;
        while (more || this.again) {
          this.again = false;
          const r = await this.rpc('supremesa_leer', { p_token: this.cfg.token, p_desde: this.confirmed ? this.hasta : 0 });
          const pending = this.expected ? Patch.diff(this.expected, Store.db) : null;
          let changed = false;
          if (r.foto) { this.confirmed = migrate(r.estado || seedData()); this.hasta = r.estado_hasta; changed = true; }
          const pids = new Set();
          for (const e of r.log) {
            if (e.id <= this.hasta) continue;
            Patch.apply(this.confirmed, clone(e.cambio), true);
            this.hasta = e.id; pids.add(e.pid); changed = true;
          }
          this.sent = this.sent.filter((s) => !pids.has(s.pid) && !(s.id && s.id <= this.hasta));
          this.estadoHasta = r.estado_hasta; this.menuHash = r.menu_hash;
          if (r.nombre && r.nombre !== this.cfg.nombre) this.rename(r.nombre);
          if (changed || first) {
            this.expected = this.rebuild();
            Store.db = clone(this.expected);
            if (pending) Patch.apply(Store.db, pending);
            Store.cache(); this.persist();
            if (changed) this.refreshUI();
          }
          first = false;
          more = r.mas;
          if (r.solicitudes?.length) this.ingest(r.solicitudes);
        }
        Sync.setStatus('online');
        this.housekeeping();
        return true;
      } catch (e) {
        this.fail(e);
        return false;
      } finally { this.pulling = null; }
    })();
    return this.pulling;
  },

  /* Convierte pedidos del menú QR en solicitudes para el mesero (las inválidas se descartan). */
  async ingest(list) {
    let added = 0;
    for (const s of list) {
      const id = 'qr_' + s.id.replace(/-/g, '').slice(0, 16);
      if ((Store.db.qrRequests || []).some((x) => x.id === id)) continue;
      try {
        const q = QrCore.request(Store.db, { ...(s.datos || {}), tableId: s.mesa }, id, s.creado);
        (Store.db.qrRequests = Store.db.qrRequests || []).push(q); added++;
      } catch { /* pedido inválido o mesa saturada: se descarta */ }
    }
    if (added) { Store.save(); this.refreshUI(); }
    await this.push();
    if (!Patch.diff(this.expected, Store.db)) this.rpc('supremesa_tomar', { p_token: this.cfg.token, p_ids: list.map((s) => s.id) }).catch(() => {});
  },

  /* Publica el menú QR cuando cambia y guarda una foto del estado para que el historial no crezca. */
  housekeeping() {
    if (!this.confirmed) return;
    const menu = QrCore.catalog(this.confirmed);
    const h = strHash(JSON.stringify(menu));
    if (h !== this.menuHash && h !== this.lastPub) {
      this.lastPub = h;
      this.rpc('supremesa_publicar_menu', { p_token: this.cfg.token, p_menu: menu, p_hash: h }).then(() => { this.menuHash = h; }).catch(() => { this.lastPub = null; });
    }
    if (this.hasta - this.estadoHasta >= 300 && Math.random() < 0.5) {
      const hasta = this.hasta;
      this.rpc('supremesa_guardar_foto', { p_token: this.cfg.token, p_hasta: hasta, p_estado: this.confirmed }).then((ok) => { if (ok) this.estadoHasta = hasta; }).catch(() => {});
    }
  },

  schedulePush() { clearTimeout(this.timer); this.timer = setTimeout(() => this.push(), 150); },
  scheduleRetry() { clearTimeout(this.retry); this.retry = setTimeout(async () => { if (!(await this.sync())) this.scheduleRetry(); }, 5000); },

  async push() {
    if (!this.expected || this.pushing || Sync.status === 'revocado') return;
    this.pushing = true;
    try {
      const patch = Patch.diff(this.expected, Store.db);
      if (patch) {
        this.sent.push({ pid: uid('pc') + Math.random().toString(36).slice(2, 6), patch: clone(patch), id: null });
        Patch.apply(this.expected, clone(patch));
        this.persist();
      }
      let any = false;
      for (const s of this.sent) {
        if (s.id) continue;
        s.id = await this.rpc('supremesa_enviar', { p_token: this.cfg.token, p_pid: s.pid, p_cambio: s.patch });
        any = true;
      }
      this.pushing = false;
      if (any) { this.persist(); this.ping(); await this.pull(); }
      if (Patch.diff(this.expected, Store.db)) this.schedulePush();
    } catch (e) {
      this.pushing = false;
      this.fail(e);
      this.scheduleRetry();
    }
  },

  fail(e) {
    if (e?.code === 'equipo_no_autorizado') { Sync.setStatus('revocado'); return; }
    Sync.setStatus('offline');
  },

  refreshUI() {
    if (typeof App === 'undefined' || !App.user) return;
    const fresh = Store.db.users.find((u) => u.id === App.user.id && u.active);
    if (!fresh) return App.showLogin();
    App.user = fresh;
    if (!document.querySelector('.modal-back')) App.render(); else App.refreshBadges();
  },

  rename(nombre) { const s = this.saved(); if (s.list[this.cfg.local]) { s.list[this.cfg.local].nombre = nombre; this.write(s); } this.cfg.nombre = nombre; },

  /* ---------- Avisos en tiempo real (Supabase Realtime, sin librerías) ---------- */
  topic() { return 'supremesa-' + this.cfg.publico; },
  connectWS() {
    if (typeof WebSocket === 'undefined') return;
    try {
      const url = this.cfg.url.replace(/^http/, 'ws').replace(/\/+$/, '') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(this.cfg.key) + '&vsn=1.0.0';
      const ws = this.ws = new WebSocket(url);
      const topic = 'realtime:' + this.topic();
      ws.onopen = () => {
        ws.send(JSON.stringify({ topic, event: 'phx_join', payload: { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false } }, ref: '1', join_ref: '1' }));
        clearInterval(this.hb);
        this.hb = setInterval(() => { try { ws.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++this.wsRef) })); } catch { /* se reconecta */ } }, 25000);
      };
      ws.onmessage = (e) => { try { const m = JSON.parse(e.data); if (m.event === 'broadcast') this.sync(); } catch { /* mensaje ajeno */ } };
      ws.onclose = () => { clearInterval(this.hb); if (this.ws === ws) { this.ws = null; setTimeout(() => this.connectWS(), 5000); } };
      ws.onerror = () => { try { ws.close(); } catch { /* ya cerrado */ } };
    } catch { /* sin tiempo real: queda la consulta periódica */ }
  },
  ping() {
    const ws = this.ws;
    if (ws && ws.readyState === 1) { try { ws.send(JSON.stringify({ topic: 'realtime:' + this.topic(), event: 'broadcast', payload: { type: 'broadcast', event: 'cambio', payload: {} }, ref: String(++this.wsRef), join_ref: '1' })); return; } catch { /* va por HTTP */ } }
    // Sin WebSocket abierto (p. ej. recién vuelve el internet) el aviso va por HTTP.
    const h = { apikey: this.cfg.key, 'Content-Type': 'application/json' };
    if (/^eyJ/.test(this.cfg.key)) h.Authorization = 'Bearer ' + this.cfg.key;
    fetch(this.cfg.url + '/realtime/v1/api/broadcast', { method: 'POST', headers: h, body: JSON.stringify({ messages: [{ topic: this.topic(), event: 'cambio', payload: {} }] }) }).catch(() => {});
  },

  /* ---------- Conectar, vincular y desconectar ---------- */
  async defaults() {
    try { const r = await fetch('nube.json', { cache: 'no-store' }); if (r.ok) { const j = await r.json(); if (j.url && j.key) return j; } } catch { /* sin archivo */ }
    const s = this.saved(); const any = Object.values(s.list)[0];
    return any ? { url: any.url, key: any.key } : null;
  },
  deviceName() { const ua = navigator.userAgent; return /iPhone|Android.*Mobile/.test(ua) ? 'Celular' : /iPad|Android/.test(ua) ? 'Tableta' : 'PC de caja'; },

  async activate(cfg, initial) {
    const s = this.saved();
    s.list[cfg.local] = cfg; s.active = cfg.local; this.write(s);
    if (initial) {
      Store.ns = cfg.local;
      await Store.flush();
      await KV.set('nube:' + cfg.local, { confirmed: clone(initial), hasta: 0, sent: [] });
    }
    location.hash = ''; location.reload();
  },

  async create({ url, key, alta, nombre, equipo }) {
    const cfg = { url: url.trim().replace(/\/+$/, ''), key: key.trim() };
    const db = clone(Store.db);
    if (nombre) db.config.businessName = nombre;
    const r = await this.rpc('supremesa_crear', { p_alta: alta, p_nombre: nombre || db.config.businessName, p_equipo: equipo, p_estado: db }, cfg);
    Store.db = db;
    await this.activate({ ...cfg, local: r.local, publico: r.publico, nombre: r.nombre, token: r.token, equipo }, db);
  },

  async join({ url, key, codigo, equipo }) {
    const cfg = { url: url.trim().replace(/\/+$/, ''), key: key.trim() };
    const r = await this.rpc('supremesa_canjear', { p_codigo: codigo, p_equipo: equipo }, cfg);
    await this.activate({ ...cfg, local: r.local, publico: r.publico, nombre: r.nombre, token: r.token, equipo });
  },

  switchTo(local) { const s = this.saved(); if (!s.list[local]) return; s.active = local; this.write(s); location.reload(); },
  async leave() {
    const s = this.saved();
    if (this.cfg) delete s.list[this.cfg.local];
    s.active = Object.keys(s.list)[0] || null;
    this.write(s);
    location.reload();
  },
  useLocal() { const s = this.saved(); s.active = null; this.write(s); location.reload(); },

  /* Enlace de vinculación: lleva la dirección de la nube, la clave pública y el código. */
  joinLink(codigo) {
    const base = location.origin + location.pathname;
    return base + '#unir=' + b64u.enc({ u: this.cfg.url, k: this.cfg.key, c: codigo });
  },
  async handleJoinHash() {
    const m = location.hash.match(/^#unir=(.+)$/);
    if (!m) return false;
    let d; try { d = b64u.dec(m[1]); } catch { return false; }
    const equipo = await UI.prompt('Vincular este equipo', 'Ponle un nombre a este equipo para reconocerlo después (por ejemplo «Celular de Ana» o «Tableta cocina»).', this.deviceName());
    if (equipo === null) { history.replaceState(null, '', location.pathname); return false; }
    try { await this.join({ url: d.u, key: d.k, codigo: d.c, equipo }); return true; } catch (e) { UI.toast(e.message, 'err'); history.replaceState(null, '', location.pathname); return false; }
  },

  /* Dibuja códigos QR con la librería incluida en la app (funciona sin internet). */
  async loadQR() {
    if (window.qrcode) return true;
    try { await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'vendor/qrcode.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); return !!window.qrcode; } catch { return false; }
  },
  drawQR(el, text, size = 200) {
    const q = qrcode(0, text.length > 300 ? 'L' : 'M');
    q.addData(text); q.make();
    el.innerHTML = q.createSvgTag(4, 0);
    const svg = el.querySelector('svg'); if (svg) { svg.setAttribute('width', size); svg.setAttribute('height', size); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Código QR'); }
  },

  /* Pantalla para conectar un equipo que trabaja solo. */
  async connectDialog() {
    const d = await this.defaults();
    const cloudFields = (show) => `<details class="nubefld" ${show ? 'open' : ''}><summary>Datos de la nube ${d ? '(ya configurados)' : ''}</summary>
      <label class="fld">Dirección del proyecto (Project URL)<input name="url" placeholder="https://xxxx.supabase.co" value="${esc(d?.url || '')}" required></label>
      <label class="fld">Clave pública (publishable key)<input name="key" placeholder="sb_publishable_…" value="${esc(d?.key || '')}" required></label></details>`;
    const m = UI.modal({
      title: 'Conectar este equipo', wide: true,
      body: `<div class="tabs" id="ctabs"><button class="tab on" data-t="unir">Unirme con código</button><button class="tab" data-t="crear">Crear restaurante en la nube</button></div>
        <form id="f-unir" class="grid-form one">
          <p class="muted span2">En un equipo ya conectado ve a <b>Configuración → Equipos</b> y toca <b>Vincular otro equipo</b>. Escanea el QR o escribe aquí el código de 8 letras.</p>
          <label class="fld">Código<input name="codigo" maxlength="9" autocomplete="off" style="text-transform:uppercase;letter-spacing:.2em;font-size:1.3em" required></label>
          <label class="fld">Nombre de este equipo<input name="equipo" value="${esc(this.deviceName())}" required></label>
          ${cloudFields(!d)}
          <button class="btn primary">Vincular</button></form>
        <form id="f-crear" class="grid-form one" hidden>
          <p class="muted span2">Sube los datos de este equipo (menú, mesas, usuarios) a tu proyecto de Supabase y lo deja como el primer equipo del restaurante. Necesitas el <b>código de alta</b> que mostró el script de instalación.</p>
          <label class="fld">Nombre del restaurante o sucursal<input name="nombre" value="${esc(Store.db.config.businessName)}" required></label>
          <label class="fld">Nombre de este equipo<input name="equipo" value="${esc(this.deviceName())}" required></label>
          <label class="fld">Código de alta<input name="alta" autocomplete="off" style="text-transform:uppercase" required></label>
          ${cloudFields(true)}
          <button class="btn primary">Crear y conectar</button></form>`,
      actions: [{ label: 'Cancelar' }],
    });
    $$('#ctabs .tab', m.el).forEach((b) => b.addEventListener('click', () => {
      $$('#ctabs .tab', m.el).forEach((x) => x.classList.toggle('on', x === b));
      $('#f-unir', m.el).hidden = b.dataset.t !== 'unir'; $('#f-crear', m.el).hidden = b.dataset.t !== 'crear';
    }));
    const run = (form, fn) => form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('button.primary', form); btn.disabled = true; btn.textContent = 'Conectando…';
      try { await fn(Object.fromEntries(new FormData(form))); } catch (err) { UI.toast(err.message === 'Failed to fetch' ? 'No hay conexión con la nube. Revisa internet y la dirección.' : err.message, 'err'); btn.disabled = false; btn.textContent = 'Reintentar'; }
    });
    run($('#f-unir', m.el), (v) => this.join(v));
    run($('#f-crear', m.el), (v) => this.create(v));
  },

  /* Código y QR para sumar otro equipo. */
  async pairDialog() {
    let r;
    try { r = await this.rpc('supremesa_codigo', { p_token: this.cfg.token }); } catch (e) { return UI.toast(e.message === 'Failed to fetch' ? 'Necesitas internet para vincular equipos' : e.message, 'err'); }
    const link = this.joinLink(r.codigo);
    const m = UI.modal({
      title: 'Vincular otro equipo',
      onClose: () => { if (!Store.db.config.vinculo) { Store.db.config.vinculo = true; Store.save(); } },
      body: `<div class="pair"><div class="qr" id="pairqr"></div>
        <div><p>Con la cámara del celular o tableta escanea el código, o abre Supremesa en el otro equipo y escribe:</p>
        <p class="paircode">${esc(r.codigo.slice(0, 4))}-${esc(r.codigo.slice(4))}</p>
        <p class="muted">Sirve para un solo equipo y vence en 15 minutos. Cada equipo queda registrado y lo puedes desvincular cuando quieras.</p>
        <button class="btn" id="copylink">Copiar enlace</button></div></div>`,
      actions: [{ label: 'Listo', kind: 'primary' }],
    });
    $('#copylink', m.el).addEventListener('click', async () => { try { await navigator.clipboard.writeText(link); UI.toast('Enlace copiado: mándalo por WhatsApp al equipo nuevo'); } catch { UI.prompt('Enlace', 'Copia este enlace:', link); } });
    if (await this.loadQR()) this.drawQR($('#pairqr', m.el), link, 220);
    else $('#pairqr', m.el).innerHTML = '<p class="muted">No se pudo dibujar el QR: usa el código.</p>';
  },

  async devicesPanel(el) {
    el.innerHTML = '<p class="muted">Cargando equipos…</p>';
    let list = [];
    try { list = await this.rpc('supremesa_equipos_lista', { p_token: this.cfg.token }); } catch (e) { el.innerHTML = `<p class="muted">${esc(e.message === 'Failed to fetch' ? 'Sin conexión: no se puede ver la lista de equipos.' : e.message)}</p>`; return; }
    const ago = (t) => { const m = Math.round((Date.now() - new Date(t)) / 60000); return m < 3 ? 'en línea' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`; };
    el.innerHTML = `<table class="tbl"><thead><tr><th>Equipo</th><th>Vinculado</th><th>Última conexión</th><th></th></tr></thead><tbody>${list.map((d) => `<tr class="${d.revocado ? 'muted' : ''}"><td><b>${esc(d.nombre)}</b>${d.yo ? ' <span class="pill ok">este equipo</span>' : ''}</td><td>${fmtDateTime(d.creado)}</td><td>${d.revocado ? 'Desvinculado' : ago(d.visto)}</td><td>${d.yo || d.revocado ? '' : `<button class="btn sm danger" data-rev="${esc(d.id)}">Desvincular</button>`}</td></tr>`).join('')}</tbody></table>`;
    $$('[data-rev]', el).forEach((b) => b.addEventListener('click', async () => {
      if (!(await UI.confirm('Desvincular equipo', 'Ese equipo dejará de recibir y enviar datos. Úsalo si se perdió un celular o alguien dejó de trabajar aquí.', 'Desvincular', 'danger'))) return;
      try { await this.rpc('supremesa_revocar', { p_token: this.cfg.token, p_id: b.dataset.rev }); UI.toast('Equipo desvinculado'); this.devicesPanel(el); } catch (e) { UI.toast(e.message, 'err'); }
    }));
  },
};
