/* Supremesa POS — shell, sesión y navegación */
'use strict';

const ROLES = { admin: 'Administrador', cajero: 'Cajero', mesero: 'Mesero', cocina: 'Cocina' };
const VIEWS = [
  { id: 'inicio', label: 'Inicio', roles: ['admin', 'cajero'] },
  { id: 'mesas', label: 'Mesas', roles: ['admin', 'cajero', 'mesero'] },
  { id: 'llevar', label: 'Llevar / Domicilio', short: 'Llevar', roles: ['admin', 'cajero', 'mesero'] },
  { id: 'reservas', label: 'Reservaciones', short: 'Reservas', roles: ['admin', 'cajero', 'mesero'] },
  { id: 'cocina', label: 'Cocina', roles: ['admin', 'cajero', 'cocina', 'mesero'] },
  { id: 'caja', label: 'Caja y cortes', short: 'Caja', roles: ['admin', 'cajero'] },
  { id: 'clientes', label: 'Clientes', roles: ['admin', 'cajero'] },
  { id: 'inventario', label: 'Inventario', roles: ['admin'] },
  { id: 'compras', label: 'Compras', roles: ['admin'] },
  { id: 'catalogo', label: 'Menú', roles: ['admin'] },
  { id: 'reportes', label: 'Reportes', roles: ['admin', 'cajero'] },
  { id: 'personal', label: 'Personal', roles: ['admin'] },
  { id: 'usuarios', label: 'Usuarios', roles: ['admin'] },
  { id: 'config', label: 'Configuración', short: 'Ajustes', roles: ['admin'] },
];

const App = {
  user: null,
  view: null,
  renderers: {},
  register(id, fn) { this.renderers[id] = fn; },
  can(roles) { return this.user && roles.includes(this.user.role); },
  isManager() { return this.user && (this.user.role === 'admin' || this.user.role === 'cajero'); },
  currentShift() { return Store.db.shifts.find((s) => !s.closedAt) || null; },

  installEvent: null,
  async init() {
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this.installEvent = e; });
    Cloud.boot();
    await Store.load();
    window.addEventListener('pagehide', () => Store.flush());
    document.addEventListener('visibilitychange', () => { if (document.hidden) Store.flush(); });
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch { /* visor sin service worker */ }
    }
    if (location.hash === '#visor') return Visor.render();
    await Sync.init();
    if (!Cloud.cfg && (await Cloud.handleJoinHash())) return;
    await this.loadDemo();
    Store.onChange(() => this.refreshBadges());
    if (Store.bc) Store.bc.onmessage = async (e) => { if (e.data === Store.key() && !Sync.enabled) { await Store.load(); if (this.user) this.render(); } };
    setInterval(() => { if (this.view === 'cocina' || this.view === 'mesas') this.render(); }, 30000);
    window.addEventListener('hashchange', () => this.go(location.hash.slice(1), false));
    this.showLogin();
  },

  /* app/?demo=las-milpas carga un restaurante de ejemplo con menú, mesas, usuarios y 14 días de
     ventas de ejemplo (las fechas se recorren a hoy). Solo en este equipo; nunca sobre la nube. */
  async loadDemo() {
    const id = new URLSearchParams(location.search).get('demo');
    if (!id) return;
    history.replaceState(null, '', location.pathname + location.hash);
    if (!/^[a-z0-9-]{1,40}$/.test(id)) return;
    if (Sync.enabled) return UI.toast('Este equipo está conectado; la demo solo se carga en un equipo sin conectar', 'err');
    if (Store.db.config.demo?.id === id) return UI.toast('La demo ya está cargada');
    const real = Store.db.orders.some((o) => !o.sample && o.status === 'pagada');
    if (real && !(await UI.confirm('Cargar demo', 'Este equipo ya tiene ventas reales. ¿Reemplazar todo por la demo? Descarga un respaldo antes.', 'Reemplazar', 'danger'))) return;
    try {
      const r = await fetch('demos/' + id + '.json', { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      const db = migrate(await r.json());
      const from = new Date(db.config.demo?.base || Date.now()); from.setHours(0, 0, 0, 0);
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const shift = today - from;
      const mv = (v) => (v ? new Date(new Date(v).getTime() + shift).toISOString() : v);
      if (shift) {
        for (const o of db.orders) {
          o.openedAt = mv(o.openedAt); o.closedAt = mv(o.closedAt);
          o.payments.forEach((p) => { p.at = mv(p.at); });
          o.items.forEach((i) => { i.sentAt = mv(i.sentAt); });
        }
        db.shifts.forEach((s) => { s.openedAt = mv(s.openedAt); s.closedAt = mv(s.closedAt); });
      }
      Store.db = db;
      for (const s of db.shifts) if (s.closedAt && !s.z) { s.z = Caja.summary(s); if (s.countedCash == null) s.countedCash = s.z.expectedCash; }
      Store.save();
      await Store.flush();
      UI.toast('Demo cargada: ' + db.config.businessName);
    } catch (e) {
      UI.toast('No se pudo cargar la demo (' + e.message + ')', 'err');
    }
  },

  showLogin() {
    this.user = null;
    document.body.classList.add('locked');
    const root = $('#app');
    root.innerHTML = `<div class="login">
      <div class="login-brand"><div class="logo">${LOGO_SVG}</div><h1>Supremesa</h1><p>${Cloud.cfg ? esc(Cloud.cfg.nombre) + ' · ' + esc(Cloud.cfg.equipo || '') : 'Punto de venta para restaurantes'}</p></div>
      <div class="login-card"></div>
      <div class="row gap center"><button class="btn ghost" id="clockin">${Icon('reloj')} Checar entrada / salida</button><button class="btn ghost" id="themebtn">${Icon('tema')} Apariencia</button>${Sync.enabled ? '' : '<button class="btn ghost" id="connectbtn">Conectar este equipo</button>'}</div>
      ${Sync.enabled && !Store.db.config.demo ? '' : `<p class="hint">${esc(Store.db.config.demo?.hint || 'Demo: Admin 1234 · Caja 2222 · Mesera 1111 · Cocina 4444')}</p>`}
      <p id="sync-status" class="sync"></p></div>`;
    Sync.setStatus(Sync.enabled ? Sync.status : 'local');
    $('#clockin').addEventListener('click', () => Personal.clockDialog());
    $('#themebtn').addEventListener('click', () => Theme.dialog());
    $('#connectbtn')?.addEventListener('click', () => Cloud.connectDialog());
    const pad = UI.pinPad((pin) => {
      const u = Store.db.users.find((x) => x.active && x.pin === pin);
      if (!u) return false;
      document.removeEventListener('keydown', pad.handleKey);
      this.login(u);
      return true;
    });
    $('.login-card', root).appendChild(pad);
    document.addEventListener('keydown', pad.handleKey);
  },

  login(u) {
    this.user = u;
    if (typeof POS !== 'undefined') { POS.activeOrderId = null; POS.selLine = null; POS.editLayout = false; }
    Store.audit(u.id, 'login', '');
    Store.save(false);
    document.body.classList.remove('locked');
    $('#app').innerHTML = `<aside class="side">
        <div class="brand"><div class="logo sm">${LOGO_SVG}</div><span>Supremesa</span></div>
        <div class="tools"><button class="tool" id="search" title="Buscar (Ctrl+K)">${Icon('buscar')}<span>Buscar</span><kbd>Ctrl K</kbd></button><button class="tool sq" id="theme" title="Apariencia" aria-label="Apariencia">${Icon('tema')}</button></div>
        <nav id="nav"></nav>
        <div class="me"><div><b>${esc(u.name)}</b><small>${ROLES[u.role]}</small><small id="sync-status" class="sync"></small></div><button class="btn ghost sm" id="logout">Salir</button></div>
      </aside>
      <main id="main"></main>`;
    $('#nav').innerHTML = VIEWS.filter((v) => this.can(v.roles)).map((v) => `<a href="#${v.id}" data-view="${v.id}" title="${v.label}"><span class="ic">${Icon(v.id)}</span><span class="lg">${v.label}</span><span class="sh">${v.short || v.label}</span><em class="badge" data-badge="${v.id}"></em></a>`).join('');
    $('#logout').addEventListener('click', () => this.showLogin());
    $('#search').addEventListener('click', () => Palette.open());
    $('#theme').addEventListener('click', () => Theme.dialog());
    Sync.setStatus(Sync.enabled ? Sync.status : 'local');
    const first = VIEWS.find((v) => this.can(v.roles));
    const wanted = location.hash.slice(1);
    this.go(VIEWS.some((v) => v.id === wanted && this.can(v.roles)) ? wanted : first.id);
  },

  go(id, setHash = true) {
    if (!this.user) return;
    const v = VIEWS.find((x) => x.id === id);
    if (!v || !this.can(v.roles)) return;
    this.view = id;
    if (setHash && location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
    $$('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.view === id));
    this.render();
  },

  render() {
    if (!this.user || !this.view) return;
    const main = $('#main');
    const scroll = main.scrollTop;
    main.classList.remove('fit');
    this.renderers[this.view](main);
    if (!POS.activeOrderId) Visor.publish(null);
    main.scrollTop = scroll;
    this.refreshBadges();
  },

  refreshBadges() {
    if (!this.user) return;
    const open = Store.db.orders.filter((o) => o.status === 'abierta');
    const kds = open.reduce((n, o) => n + o.items.filter((i) => i.sent && !i.cancelled && (i.kds === 'pendiente' || i.kds === 'preparando')).length, 0);
    const ready = open.reduce((n, o) => n + o.items.filter((i) => i.sent && !i.cancelled && i.kds === 'listo').length, 0);
    const low = Store.db.insumos.filter((i) => i.stock <= i.min).length;
    const set = (id, val, cls = '') => { const b = $(`[data-badge="${id}"]`); if (b) { b.textContent = val || ''; b.className = 'badge ' + cls; } };
    set('cocina', kds);
    set('mesas', ready, 'ready');
    set('inventario', low, 'warn');
    set('caja', this.currentShift() ? '' : '!', 'warn');
    const qr = Plus.pendingRequests().length;
    set('mesas', qr || ready, qr ? 'bad' : 'ready');
    set('reservas', (Store.db.waitlist || []).filter((w) => w.status === 'esperando').length + Reservas.upcoming(60).length, 'info');
    set('inventario', '', '');
    set('compras', low, 'warn');
    if (qr > (this.lastQr || 0) && Store.db.config.kdsSound && this.user.role !== 'cocina') KDS.beep();
    this.lastQr = qr;
  },
};

document.addEventListener('DOMContentLoaded', () => App.init());
