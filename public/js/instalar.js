/* Supremesa POS — instalar la app en el equipo y mantenerla al día.
   La versión nueva se descarga sola. Se aplica sin preguntar cuando nadie la está usando (pantalla de PIN
   o un rato sin tocarla); si hay alguien trabajando aparece un botón y esa persona decide. */
'use strict';

const Actualiza = {
  lista: false, aplicando: false, reg: null, visto: 0, toque: Date.now(),
  QUIETO: 10 * 60000,

  async init() {
    ['pointerdown', 'keydown'].forEach((ev) => addEventListener(ev, () => { this.toque = Date.now(); }, { passive: true, capture: true }));
    setInterval(() => this.intentar(), 30000);
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    const habia = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (this.aplicando) return this.recargar();
      if (habia) this.avisar();                                // otra ventana aplicó la versión
    });
    try {
      const reg = this.reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
      const espera = (w) => w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) this.avisar(); });
      if (reg.waiting && navigator.serviceWorker.controller) this.avisar();
      espera(reg.installing);
      reg.addEventListener('updatefound', () => espera(reg.installing));
      setInterval(() => this.buscar(), 30 * 60000);
      addEventListener('online', () => this.buscar());
      document.addEventListener('visibilitychange', () => { if (!document.hidden) this.buscar(); });
    } catch { /* visor sin service worker */ }
  },

  /* Devuelve true si hay algo nuevo. Sin «ya», a lo mucho una consulta cada 5 minutos. */
  async buscar(ya = false) {
    if (!this.reg || (!ya && Date.now() - this.visto < 300000)) return this.lista;
    this.visto = Date.now();
    try {
      const r = await this.reg.update();
      if (r.installing) await new Promise((ok) => { const w = r.installing, f = () => { if (w.state !== 'installing') ok(); }; w.addEventListener('statechange', f); setTimeout(ok, 20000); });
      if (r.waiting) this.avisar();
    } catch { if (ya) throw new Error('sin conexión'); }
    return this.lista;
  },

  /* El servidor del local avisa con qué versión trabaja. Los celulares por wifi no tienen service worker: basta recargar. */
  servidor(build) {
    if (!build || !SUPREMESA.build || build <= SUPREMESA.build) return;
    if (this.reg) this.buscar(true).catch(() => {}); else this.avisar();
  },

  avisar() { this.lista = true; this.pintar(); this.intentar(); },
  pintar() {
    const b = $('#updbtn'); if (!b) return;
    b.hidden = !this.lista;
    b.onclick = () => this.aplicar();
  },

  libre() {
    if ($('.modal-back') || $('.pin-dots')?.textContent.trim() || $('.bienvenida')) return false;
    if (!App.user) return true;
    if (App.view === 'cocina' || POS.activeOrderId || POS.editLayout) return false;   // al recargar, cocina perdería el sonido hasta que alguien toque
    return Date.now() - this.toque > this.QUIETO;
  },
  intentar() { if (this.lista && !this.aplicando && this.libre()) this.aplicar(); },

  async aplicar() {
    this.aplicando = true;
    await Store.flush();
    // La misma persona sigue en la misma pantalla después de actualizar.
    if (App.user) try { sessionStorage.setItem('supremesa.seguir', JSON.stringify({ u: App.user.id, v: App.view, o: POS.activeOrderId, at: Date.now() })); } catch { /* sin almacenamiento */ }
    const w = this.reg?.waiting;
    if (!w) return this.recargar();
    w.postMessage('aplicar');
    setTimeout(() => this.recargar(), 5000);
  },
  recargar() { if (this.recargando) return; this.recargando = true; location.reload(); },

  /* Después de actualizar: regresa a la sesión que estaba abierta. */
  seguir() {
    let s = null;
    try { s = JSON.parse(sessionStorage.getItem('supremesa.seguir')); sessionStorage.removeItem('supremesa.seguir'); } catch { /* nada guardado */ }
    if (!s || Date.now() - s.at > 60000) return false;
    const u = Store.db.users.find((x) => x.id === s.u && x.active);
    if (!u) return false;
    if (s.v) history.replaceState(null, '', '#' + s.v);
    App.login(u);
    if (s.o && Store.db.orders.some((o) => o.id === s.o && o.status === 'abierta')) { POS.activeOrderId = s.o; POS.originView = s.v; App.render(); }
    UI.toast('Supremesa se actualizó');
    return true;
  },
};

const Instalar = {
  EXE: '../descargas/Supremesa-Instalar.exe',
  puesta() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; },
  equipo() {
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Android/.test(ua)) return 'android';
    if (/Windows/.test(ua)) return 'windows';
    return /Macintosh/.test(ua) ? 'mac' : 'otro';
  },
  pasos() {
    const e = this.equipo();
    if (e === 'ios') return ['Toca el botón Compartir del navegador (el cuadro con la flecha hacia arriba).', 'Elige «Agregar a pantalla de inicio».', 'Abre Supremesa desde el ícono nuevo.'];
    if (e === 'android') return ['Abre el menú ⋮ del navegador.', 'Toca «Instalar app» o «Agregar a pantalla principal».', 'Abre Supremesa desde el ícono nuevo.'];
    if (e === 'mac') return ['En Chrome o Edge: ícono de instalar, a la derecha de la barra de direcciones.', 'En Safari: menú Archivo, «Agregar al Dock».'];
    return ['Abre esta página en Chrome o Edge.', 'Haz clic en el ícono de instalar, a la derecha de la barra de direcciones.'];
  },
  async persistir() { try { if (navigator.storage?.persist) await navigator.storage.persist(); } catch { /* no disponible */ } },
  async dialogo() {
    const publicada = Sync.mode !== 'servidor' && /^https:$/.test(location.protocol);
    const exe = this.equipo() === 'windows' && publicada && await fetch(this.EXE, { method: 'HEAD' }).then((r) => r.ok).catch(() => false);
    const directa = !!App.installEvent;
    const m = UI.modal({ title: 'Instalar en este equipo', body: `
      <p>Se instala una vez. Queda con su ícono, abre sin internet y se actualiza sola.</p>
      ${directa ? '<button class="btn primary big wide-btn" id="ins-ya">Instalar Supremesa</button>' : `<ol class="pasos">${this.pasos().map((p) => `<li>${p}</li>`).join('')}</ol>`}
      ${exe ? `<div class="aparte"><b>¿Esta es la PC de la caja y habrá celulares por wifi?</b><p class="muted">Descarga el programa para Windows: guarda los datos en la PC y conecta a meseros y cocina aunque se vaya el internet.</p><a class="btn" href="${this.EXE}" download>Descargar para Windows</a></div>` : ''}` });
    $('#ins-ya', m.el)?.addEventListener('click', async () => { m.close(); await this.ya(); });
  },
  async ya() {
    const ev = App.installEvent; if (!ev) return this.dialogo();
    ev.prompt(); const r = await ev.userChoice; App.installEvent = null;
    if (r.outcome === 'accepted') { this.persistir(); UI.toast('Supremesa quedó instalada'); }
    if (App.user) App.render(); else App.showLogin();
  },
};
