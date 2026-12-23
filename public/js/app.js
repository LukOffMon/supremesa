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
  { id: 'clientes', negocio: true, label: 'Clientes', roles: ['admin', 'cajero'] },
  { id: 'inventario', negocio: true, label: 'Inventario', roles: ['admin'] },
  { id: 'compras', negocio: true, label: 'Compras', roles: ['admin'] },
  { id: 'catalogo', negocio: true, label: 'Menú', roles: ['admin'] },
  { id: 'reportes', negocio: true, label: 'Reportes', roles: ['admin', 'cajero'] },
  { id: 'personal', negocio: true, label: 'Personal', roles: ['admin'] },
  { id: 'usuarios', negocio: true, label: 'Usuarios', roles: ['admin'] },
  { id: 'config', negocio: true, label: 'Configuración', short: 'Ajustes', roles: ['admin'] },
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
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this.installEvent = e; if (!this.user && $('.login-card') && !$('.pin-dots')?.textContent.trim()) this.showLogin(); });
    Cloud.boot();
    await Store.load();
    window.addEventListener('pagehide', () => Store.flush());
    document.addEventListener('visibilitychange', () => { if (document.hidden) Store.flush(); });
    if (location.hash === '#visor') return Visor.render();
    Actualiza.init();
    await Sync.init();
    if (!Cloud.cfg && (await Cloud.handleJoinHash())) return;
    await this.loadDemo();
    Store.onChange(() => this.refreshBadges());
    if (Store.bc) Store.bc.onmessage = async (e) => { if (e.data === Store.key() && !Sync.enabled) { await Store.load(); if (this.user) this.render(); } };
    setInterval(() => { if (this.view === 'cocina' || this.view === 'mesas') this.render(); }, 30000);
    window.addEventListener('hashchange', () => this.go(location.hash.slice(1), false));
    if (!Actualiza.seguir()) this.showLogin();
    Actualiza.intentar();
  },

  /* app/?demo=las-milpas carga un restaurante de ejemplo con menú, mesas, usuarios y 14 días de
     ventas de ejemplo (las fechas se recorren a hoy). Solo en este equipo; nunca sobre la nube. */
  async loadDemo() {
    const id = new URLSearchParams(location.search).get('demo');
    if (!id) return;
    history.replaceState(null, '', location.pathname + location.hash);
    if (!/^[a-z0-9-]{1,40}$/.test(id)) return;
    if (Sync.enabled) return UI.toast('Este equipo está conectado; la demo solo se carga en un equipo sin conectar', 'err');
    if (id === 'base') { if (Bienvenida.hace(Store.db)) Bienvenida.demo(); return; }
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

  /* Panel verde con la marca: una mesa y sus dos sillas. */
  lateral(frase = '', quieta = false) {
    return `<div class="login-lado ${quieta ? 'quieta' : ''}"><svg class="marca" viewBox="96 14 320 484" aria-hidden="true"><g fill="none" stroke="#F5B301" stroke-width="50" stroke-linecap="round"><path class="s1" d="M339.1 112.0A96 96 0 1 0 200.9 238.6"/><path class="s2" d="M172.9 400.0A96 96 0 1 0 311.1 273.4"/></g><circle class="ms" cx="256" cy="256" r="56" fill="#D9381E"/></svg>
      <div><h1>Supremesa</h1>${frase ? `<p>${frase}</p>` : ''}</div></div>`;
  },

  showLogin() {
    this.user = null;
    if (this.padKey) { document.removeEventListener('keydown', this.padKey); this.padKey = null; }
    document.body.classList.add('locked');
    if (Bienvenida.hace(Store.db)) return Bienvenida.portada();
    const root = $('#app'), c = Store.db.config, demo = c.demo;
    root.innerHTML = `<div class="login">${this.lateral()}
      <div class="login-main">
        <div class="login-head"><h2>${esc(Cloud.cfg?.nombre || c.businessName)}</h2><p class="muted">${new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })}${Cloud.cfg?.equipo ? ', ' + esc(Cloud.cfg.equipo) : ''}</p></div>
        <div class="login-card"></div>
        <div class="row gap center login-links"><button class="btn ghost" id="clockin">${Icon('reloj')} Checar entrada o salida</button>${Instalar.puesta() || (Sync.mode === 'servidor' && !this.installEvent) || location.protocol === 'file:' ? '' : `<button class="btn ghost" id="insbtn">${Icon('bajar')} Instalar en este equipo</button>`}<button class="btn ghost" id="themebtn">${Icon('tema')} Apariencia</button>${Sync.enabled ? '' : `<button class="btn ghost" id="connectbtn">${Icon('nube')} Unirme con un código</button>`}</div>
        ${demo?.hint || demo ? `<div class="demo-nota">${demo.hint ? `<p>${esc(demo.hint)}</p>` : ''}${Sync.enabled && Sync.mode === 'nube' ? '' : '<button class="btn sm" id="salirdemo">Dejar el ejemplo y configurar mi restaurante</button>'}</div>` : ''}
        <p class="pie"><span id="sync-status" class="sync"></span></p>
      </div></div>`;
    Sync.setStatus(Sync.enabled ? Sync.status : 'local');
    $('#clockin').addEventListener('click', () => Personal.clockDialog());
    $('#themebtn').addEventListener('click', () => Theme.dialog());
    $('#insbtn')?.addEventListener('click', () => (this.installEvent ? Instalar.ya() : Instalar.dialogo()));
    $('#salirdemo')?.addEventListener('click', async () => {
      if (!(await UI.confirm('Dejar el ejemplo', 'Se borra lo que hiciste en el ejemplo y empiezas con tu restaurante.', 'Empezar'))) return;
      Store.reset(); this.showLogin(); Bienvenida.asistente();
    });
    $('#connectbtn')?.addEventListener('click', () => Cloud.connectDialog());
    const pad = UI.pinPad((pin) => {
      const u = Store.db.users.find((x) => x.active && x.pin === pin);
      if (!u) return false;
      document.removeEventListener('keydown', pad.handleKey);
      this.login(u);
      return true;
    });
    $('.login-card', root).appendChild(pad);
    this.padKey = pad.handleKey;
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
        <nav id="nav" aria-label="Secciones"></nav>
        <button class="updbtn" id="updbtn" hidden>${Icon('bajar')}<span>Actualizar ahora</span></button>
        <div class="me"><div><b>${esc(u.name)}</b><small>${ROLES[u.role]}</small><small id="sync-status" class="sync"></small></div><button class="btn ghost sm" id="logout">Salir</button></div>
      </aside>
      <main id="main"></main>`;
const mine = VIEWS.filter((v) => this.can(v.roles));
    // En el celular caben cuatro; lo demás va en «Más».
    const abajo = ['inicio', 'mesas', 'llevar', 'caja', 'cocina', 'reservas'].filter((id) => mine.some((v) => v.id === id)).slice(0, 4);
    const esExtra = (v) => mine.length > 5 && !abajo.includes(v.id);
    const link = (v) => `<a href="#${v.id}" data-view="${v.id}" title="${v.label}" class="${esExtra(v) ? 'extra' : ''}"><span class="ic">${Icon(v.id)}</span><span class="lg">${v.label}</span><span class="sh">${v.short || v.label}</span><em class="badge" data-badge="${v.id}"></em></a>`;
    $('#nav').innerHTML = mine.map((v, k) => (v.negocio && !mine[k - 1]?.negocio ? '<hr>' : '') + link(v)).join('') + '<button type="button" id="mas"><span class="ic">' + Icon('mas') + '</span><span class="sh">Más</span></button>';
    $('#mas').addEventListener('click', () => this.masDialog(mine.filter(esExtra)));
    Actualiza.pintar();
    $('#logout').addEventListener('click', () => { this.showLogin(); Actualiza.intentar(); });
    $('#search').addEventListener('click', () => Palette.open());
    $('#theme').addEventListener('click', () => Theme.dialog());
    Sync.setStatus(Sync.enabled ? Sync.status : 'local');
    const first = VIEWS.find((v) => this.can(v.roles));
    const wanted = location.hash.slice(1);
    this.go(VIEWS.some((v) => v.id === wanted && this.can(v.roles)) ? wanted : first.id);
  },

  /* Celular: lo que no cabe en la barra de abajo. */
  masDialog(extra) {
    const m = UI.modal({ title: this.user.name, body: `<div class="masgrid">${extra.map((v) => `<button class="btn" data-ir="${v.id}">${Icon(v.id)}<span>${v.label}</span></button>`).join('')}</div>
      <div class="row gap masfin"><button class="btn" id="m-buscar">${Icon('buscar')} Buscar</button><button class="btn" id="m-tema">${Icon('tema')} Apariencia</button><button class="btn" id="m-salir">Salir</button></div>` });
    $$('[data-ir]', m.el).forEach((b) => b.addEventListener('click', () => { m.close(); this.go(b.dataset.ir); }));
    $('#m-buscar', m.el).addEventListener('click', () => { m.close(); Palette.open(); });
    $('#m-tema', m.el).addEventListener('click', () => { m.close(); Theme.dialog(); });
    $('#m-salir', m.el).addEventListener('click', () => { m.close(); this.showLogin(); });
  },

  go(id, setHash = true) {
    if (!this.user) return;
    const v = VIEWS.find((x) => x.id === id);
    if (!v || !this.can(v.roles)) return;
    this.view = id;
    if (setHash && location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
    $$('#nav a').forEach((a) => { a.classList.toggle('on', a.dataset.view === id); if (a.dataset.view === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $('#mas')?.classList.toggle('on', !!$('#nav a.extra.on'));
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
