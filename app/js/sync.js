/* Supremesa POS — sincronización con el servidor local/web (opcional).
   Sin servidor (archivo abierto directo o hosting estático) la app trabaja sola en el equipo. */
'use strict';

const Sync = {
  enabled: false,
  status: 'local',        // local | online | offline
  base: null,             // último estado confirmado por el servidor
  rev: 0,
  seen: 0,               // última versión anunciada por el servidor
  device: uid('dev'),
  timer: null, retry: null, es: null, pushing: false,
  clave() { try { return localStorage.getItem('supremesa.clave') || ''; } catch { return ''; } },
  headers() { return { 'Content-Type': 'application/json', 'x-supremesa-clave': this.clave() }; },

  mode: 'local',          // local | servidor | nube
  async init() {
    if (Cloud.cfg) { this.enabled = true; this.mode = 'nube'; this.pull = () => Cloud.sync(); return Cloud.start(); }
    if (!/^https?:$/.test(location.protocol)) return;
    // Enlace del QR de «Vincular celular»: trae la clave del local.
    const k = location.hash.match(/^#clave=([\w-]{4,64})$/);
    if (k) { try { localStorage.setItem('supremesa.clave', k[1]); } catch { /* sin almacenamiento */ } history.replaceState(null, '', location.pathname); }
    let info;
    try { const r = await fetch('api/info', { cache: 'no-store' }); if (!r.ok) return; info = await r.json(); } catch { return; }
    if (!info?.supremesa) return;
    this.enabled = true;
    this.mode = 'servidor';
    this.info = info;
    Actualiza.servidor(info.build);
    // Lo que este equipo guardó sin conexión antes de cerrarse se conserva y se envía.
    const saved = await KV.get('sync.servidor');
    if (saved?.base) { this.base = saved.base; this.rev = saved.rev || 0; }
    if (!(await this.pull(true))) { this.setStatus('offline'); this.scheduleRetry(); }
    this.listen();
    Store.onChange(() => this.schedulePush());
    window.addEventListener('online', () => this.pull());
  },

  setStatus(s) {
    this.status = s;
    const el = document.getElementById('sync-status');
    if (el) { el.className = 'sync ' + s; el.textContent = { local: 'Solo este equipo', online: 'En línea', offline: 'Sin conexión · guardando aquí' }[s]; }
  },

  async askKey(msg) {
    const k = await UI.prompt('Clave del restaurante', msg || 'En la PC de la caja ve a Configuración, «Vincular celular»: escanea el QR o escribe aquí la clave que aparece.', '', 'password');
    if (k === null) return false;
    try { localStorage.setItem('supremesa.clave', k); } catch { /* sin almacenamiento */ }
    return true;
  },

  async pull(first = false) {
    try {
      const r = await fetch('api/state', { headers: this.headers(), cache: 'no-store' });
      if (r.status === 401) { if (await this.askKey(first ? null : 'Clave incorrecta, intenta de nuevo.')) return this.pull(first); return false; }
      if (!r.ok) return false;
      const { rev, state } = await r.json();
      if (!state) {
        // Servidor nuevo: sube los datos de este equipo (migración desde modo local).
        const up = await fetch('api/init', { method: 'POST', headers: this.headers(), body: JSON.stringify({ state: Store.db, device: this.device }) });
        if (up.ok) { this.base = JSON.parse(JSON.stringify(Store.db)); this.rev = (await up.json()).rev; this.persist(); this.setStatus('online'); return true; }
        return this.pull(first);
      }
      this.applyRemote(state, rev);
      this.setStatus('online');
      return true;
    } catch { return false; }
  },

  /* Recibe el estado del servidor sin perder lo que este equipo aún no ha enviado. */
  applyRemote(state, rev) {
    const pending = this.base ? Patch.diff(this.base, Store.db) : null;
    this.base = JSON.parse(JSON.stringify(state));
    this.rev = rev;
    Store.db = state;
    if (pending) { Patch.apply(Store.db, pending); this.schedulePush(); }
    Store.cache();
    this.persist();
    if (!App.user && $('.bienvenida') && !Store.db.config.nuevo) return App.showLogin();
    if (typeof App !== 'undefined' && App.user) {
      const fresh = Store.db.users.find((u) => u.id === App.user.id && u.active);
      if (!fresh) return App.showLogin();
      App.user = fresh;
      if (!document.querySelector('.modal-back')) App.render(); else App.refreshBadges();
    }
  },

  persist() { clearTimeout(this.pt); this.pt = setTimeout(() => KV.set('sync.servidor', { base: this.base, rev: this.rev }), 400); },

  listen() {
    if (this.es) this.es.close();
    this.es = new EventSource('api/events?clave=' + encodeURIComponent(this.clave()));
    this.es.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.build) Actualiza.servidor(msg.build);
      this.setStatus('online');
      this.seen = Math.max(this.seen, msg.rev);
      if (msg.rev > this.rev && !this.pushing) this.pull();
    };
    this.es.onerror = () => { this.setStatus('offline'); };
  },

  schedulePush() { clearTimeout(this.timer); this.timer = setTimeout(() => this.push(), 120); },
  scheduleRetry() { clearTimeout(this.retry); this.retry = setTimeout(async () => { if (await this.pull()) this.push(); else this.scheduleRetry(); }, 5000); },

  async push() {
    if (!this.enabled || !this.base || this.pushing) return;
    const patch = Patch.diff(this.base, Store.db);
    if (!patch) return;
    this.pushing = true;
    try {
      const r = await fetch('api/patch', { method: 'POST', headers: this.headers(), body: JSON.stringify({ patch, device: this.device }) });
      if (!r.ok) throw new Error(r.status);
      const { rev, adjusted } = await r.json();
      this.seen = Math.max(this.seen, rev);
      Patch.apply(this.base, JSON.parse(JSON.stringify(patch)));
      this.persist();
      this.setStatus('online');
      this.pushing = false;
      // Si alguien más escribió mientras tanto, trae su versión.
      // Trae la versión del servidor si alguien más escribió o si corrigió algo (p. ej. un folio repetido).
      if (adjusted || rev > this.rev + 1 || this.seen > rev) await this.pull(); else this.rev = rev;
      if (Patch.diff(this.base, Store.db)) this.schedulePush();
    } catch {
      this.pushing = false;
      this.setStatus('offline');
      this.scheduleRetry();
    }
  },
};
