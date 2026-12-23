/* Supremesa POS — primer uso: deja el restaurante listo con sus propios datos, y lista de primeros pasos. */
'use strict';

/* Lee una lista de precios pegada («Taco de pastor 25»). Un renglón sin precio es una categoría. */
const Lista = {
  leer(texto) {
    const out = []; let cat = '';
    for (const crudo of String(texto).split(/\r?\n/)) {
      const l = crudo.replace(/^[\s\-–•*·]+/, '').replace(/\s+/g, ' ').trim();
      if (!l) continue;
      const m = l.match(/^(.*?)[\s.…:=\-–|,;]*\$?\s*(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(?:mxn|pesos)?$/i);
      if (m && /\p{L}/u.test(m[1])) out.push({ cat, name: m[1].trim().slice(0, 80), price: round2(Number(m[2].replace(/,/g, ''))) });
      else if (/\p{L}/u.test(l)) cat = l.replace(/[:#]+$/, '').replace(/^#+\s*/, '').trim().slice(0, 40);
    }
    return out;
  },
  COLORES: ['#e0a100', '#d9381e', '#2f7fc1', '#b4488f', '#3a8f5c', '#7a5bc2', '#c96a2b', '#2a9d97'],
  esBarra: (n) => /bebid|caf[eé]|cervez|coctel|c[oó]ctel|vino|licor|jugo|agua|refresc|malteada|barra|t[eé]s?$|fr[ií]o/i.test(n),
  categoria(db, nombre) {
    const n = nombre || 'Menú';
    let c = db.categories.find((x) => x.name.toLowerCase() === n.toLowerCase());
    if (!c) {
      const barra = this.esBarra(n);
      c = { id: uid('c'), name: n, color: this.COLORES[db.categories.length % this.COLORES.length], station: barra ? 'barra' : 'cocina', course: barra ? 0 : /entrada|botana|sopa|antojito/i.test(n) ? 1 : /postre|dulce/i.test(n) ? 3 : 2 };
      db.categories.push(c);
    }
    return c;
  },
  /* Agrega platillos; si ya existe uno con ese nombre en la categoría, solo cambia el precio. */
  agregar(db, items) {
    let nuevos = 0, cambiados = 0;
    for (const i of items) {
      const c = this.categoria(db, i.cat);
      const ya = db.products.find((p) => p.catId === c.id && p.name.toLowerCase() === i.name.toLowerCase());
      if (ya) { if (ya.price !== i.price) { ya.price = i.price; cambiados++; } } else { db.products.push({ id: uid('p'), name: i.name, catId: c.id, price: i.price, modGroups: [], recipe: [], active: true, limit: null }); nuevos++; }
    }
    return { nuevos, cambiados };
  },
  resumen(items) {
    if (!items.length) return 'Aún no reconozco platillos. Escribe uno por renglón, con el precio al final.';
    const cats = new Set(items.map((i) => i.cat || 'Menú'));
    return `${items.length} ${items.length === 1 ? 'platillo' : 'platillos'} en ${cats.size} ${cats.size === 1 ? 'categoría' : 'categorías'}: ${[...cats].join(', ')}.`;
  },
  EJEMPLO: 'Tacos\nTaco de pastor 25\nTaco de bistec 28\n\nBebidas\nAgua de jamaica 30\nRefresco 32',
  dialogo() {
    const m = UI.modal({ title: 'Pegar lista de precios', wide: true, body: `<p class="muted">Un platillo por renglón con su precio al final. Un renglón sin precio abre una categoría. Si el platillo ya existe, solo se actualiza el precio.</p>
      <label class="fld">Tu lista<textarea id="lp" rows="12" placeholder="${esc(this.EJEMPLO)}"></textarea></label><p id="lpr" class="muted" aria-live="polite"></p>`, actions: [{ label: 'Cancelar' }, { label: 'Agregar al menú', kind: 'primary', onClick: () => {
      const it = Lista.leer($('#lp', m.el).value); if (!it.length) { UI.toast('No hay platillos con precio en el texto', 'err'); return false; }
      const r = Lista.agregar(Store.db, it); Store.save(); App.render(); UI.toast(`${r.nuevos} agregados, ${r.cambiados} con precio nuevo`);
    } }] });
    $('#lp', m.el).addEventListener('input', (e) => { $('#lpr', m.el).textContent = e.target.value.trim() ? Lista.resumen(Lista.leer(e.target.value)) : ''; });
  },
};

const GIROS = {
  restaurante: { t: 'Restaurante', cats: ['Entradas', 'Platos fuertes', 'Postres', 'Bebidas'], mesas: 12, tiempos: true },
  taqueria: { t: 'Taquería o fonda', cats: ['Tacos', 'Antojitos', 'Bebidas'], mesas: 8, tiempos: false },
  cafeteria: { t: 'Cafetería', cats: ['Café', 'Bebidas frías', 'Pan y postres', 'Alimentos'], mesas: 8, tiempos: false },
  bar: { t: 'Bar o cantina', cats: ['Cervezas', 'Coctelería', 'Botanas'], mesas: 10, tiempos: false },
  llevar: { t: 'Solo para llevar', cats: ['Menú', 'Bebidas'], mesas: 0, tiempos: false },
};

const Bienvenida = {
  hace(db) { return !!db.config.nuevo && !(Cloud.cfg && !Cloud.confirmed); },

  /* Portada: tres caminos. */
  portada() {
    App.user = null; document.body.classList.add('locked');
    $('#app').innerHTML = `<div class="login bienvenida">${App.lateral('Tu restaurante, mesa por mesa.')}
      <div class="login-main"><h2>Empecemos</h2>
        <div class="caminos">
          <button class="camino pri" data-c="nuevo"><b>Configurar mi restaurante</b><span>Nombre, mesas, tu menú y tu PIN. Son unos minutos.</span></button>
          ${Sync.mode === 'servidor' ? '' : '<button class="camino" data-c="unir"><b>Unirme con un código</b><span>Este equipo se suma a un restaurante que ya usa Supremesa.</span></button>'}
          <button class="camino" data-c="demo"><b>Ver un ejemplo</b><span>Un restaurante inventado para probar sin miedo.</span></button>
        </div>
        <div class="row gap center">${Instalar.puesta() || Sync.mode === 'servidor' ? '' : '<button class="btn ghost" id="insbtn">Instalar en este equipo</button>'}<label class="btn ghost">Restaurar un respaldo<input type="file" id="resto" accept="application/json" hidden></label></div>
      </div></div>`;
    $$('[data-c]').forEach((b) => b.addEventListener('click', () => ({ nuevo: () => this.asistente(), unir: () => Cloud.connectDialog(), demo: () => this.demo() })[b.dataset.c]()));
    $('#insbtn')?.addEventListener('click', () => Instalar.dialogo());
    $('#resto').addEventListener('change', async (e) => { if (e.target.files[0] && await Settings.restaurar(e.target.files[0])) App.showLogin(); });
  },

  demo() {
    const db = Store.db;
    delete db.config.nuevo;
    db.config.demo = { id: 'base', hint: 'Ejemplo: Admin 1234 · Caja 2222 · Mesera 1111 · Cocina 4444' };
    db.config.businessName = 'Restaurante de ejemplo';
    Store.save(); App.showLogin();
  },

  /* ---------- Asistente ---------- */
  d: null, paso: 0,
  asistente() {
    this.d = this.d || { nombre: '', tel: '', giro: 'restaurante', mesas: 12, areas: 'Salón', persona: '', pin: '', pin2: '', lista: '' };
    this.paso = 0; this.pintar();
  },
  PASOS: [
    { t: 'Tu negocio', html: (d) => `<label class="fld">¿Cómo se llama?<input name="nombre" required maxlength="60" value="${esc(d.nombre)}" autocomplete="organization"></label>
      <fieldset class="giros"><legend>¿Qué es?</legend>${Object.entries(GIROS).map(([k, g]) => `<label class="opt"><input type="radio" name="giro" value="${k}" ${d.giro === k ? 'checked' : ''}> ${g.t}</label>`).join('')}</fieldset>
      <label class="fld">Teléfono (sale en el ticket, opcional)<input name="tel" inputmode="tel" maxlength="20" value="${esc(d.tel)}"></label>` },
    { t: 'Tus mesas', html: (d) => `<label class="fld">¿Cuántas mesas tienes?<input name="mesas" type="number" inputmode="numeric" min="0" max="120" required value="${d.mesas}"></label>
      <label class="fld">¿En qué áreas? Sepáralas con coma<input name="areas" required maxlength="120" value="${esc(d.areas)}" placeholder="Salón, Terraza, Barra"></label><p class="muted">Se reparten parejas entre las áreas. Después las acomodas arrastrándolas en Mesas, «Editar plano».</p>` },
    { t: 'Tu menú', html: (d) => `<p class="muted">Pega tu lista de precios, un platillo por renglón. Un renglón sin precio es una categoría. Si prefieres, déjalo vacío y captúralo después.</p>
      <label class="fld">Lista de precios (opcional)<textarea name="lista" rows="9" placeholder="${esc(Lista.EJEMPLO)}">${esc(d.lista)}</textarea></label><p class="muted" id="lres" aria-live="polite"></p>` },
    { t: 'Tu acceso', html: (d) => `<p class="muted">Entras como administrador con un PIN. No lo compartas: ve ventas y configuración.</p>
      <label class="fld">Tu nombre<input name="persona" required maxlength="40" value="${esc(d.persona)}" autocomplete="given-name"></label>
      <label class="fld">PIN (4 a 8 números)<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{4,8}" required value="${esc(d.pin)}" autocomplete="new-password"></label>
      <label class="fld">Repite el PIN<input name="pin2" type="password" inputmode="numeric" required value="${esc(d.pin2)}" autocomplete="new-password"></label>` },
  ],
  pintar() {
    const p = this.PASOS[this.paso], n = this.PASOS.length, d = this.d;
    $('#app').innerHTML = `<div class="login bienvenida">${App.lateral('Tu restaurante, mesa por mesa.', true)}
      <form class="login-main asist" novalidate><p class="avance" aria-label="Paso ${this.paso + 1} de ${n}">${this.PASOS.map((_, i) => `<i class="${i <= this.paso ? 'on' : ''}"></i>`).join('')}<span>Paso ${this.paso + 1} de ${n}</span></p>
        <h2>${p.t}</h2>${p.html(d)}<p class="err" id="aerr" role="alert"></p>
        <div class="row gap"><button type="button" class="btn big" id="atras">Atrás</button><button class="btn primary big">${this.paso === n - 1 ? 'Abrir mi restaurante' : 'Siguiente'}</button></div></form></div>`;
    const f = $('form.asist');
    const tomar = () => { for (const [k, v] of new FormData(f)) d[k] = k === 'mesas' ? Math.max(0, Math.min(120, Math.round(Number(v) || 0))) : k === 'lista' ? v : String(v).trim(); };
    $$('[name=giro]', f).forEach((r) => r.addEventListener('change', () => { d.mesas = GIROS[r.value].mesas; }));
    const l = $('[name=lista]', f); if (l) { const u = () => { $('#lres').textContent = l.value.trim() ? Lista.resumen(Lista.leer(l.value)) : ''; }; l.addEventListener('input', u); u(); }
    $('#atras').addEventListener('click', () => { tomar(); if (this.paso) { this.paso--; this.pintar(); } else this.portada(); });
    f.addEventListener('submit', (e) => {
      e.preventDefault(); tomar();
      const err = this.revisar();
      if (err) { $('#aerr').textContent = err[1]; f.elements[err[0]]?.focus?.(); return; }
      if (this.paso < n - 1) { this.paso++; if (this.paso === 1 && d.giro === 'llevar') this.paso++; this.pintar(); } else this.terminar();
    });
    if (matchMedia('(pointer: fine)').matches) $('input:not([type=radio]), textarea', f)?.focus();
  },
  revisar() {
    const d = this.d;
    if (this.paso === 0 && !d.nombre) return ['nombre', 'Escribe el nombre del negocio.'];
    if (this.paso === 1 && d.mesas && !d.areas.split(',').some((a) => a.trim())) return ['areas', 'Escribe al menos un área, por ejemplo Salón.'];
    if (this.paso === 3) {
      if (!d.persona) return ['persona', 'Escribe tu nombre.'];
      if (!/^\d{4,8}$/.test(d.pin)) return ['pin', 'El PIN lleva de 4 a 8 números.'];
      if (/^(\d)\1+$/.test(d.pin) || '01234567890'.includes(d.pin) || '09876543210'.includes(d.pin)) return ['pin', 'Ese PIN se adivina fácil. Usa otro.'];
      if (d.pin !== d.pin2) return ['pin2', 'Los dos PIN no coinciden.'];
    }
    return null;
  },
  /* Reparte las mesas en una cuadrícula por área. */
  acomodar(n, areas) {
    const t = [], por = areas.map((_, i) => Math.floor(n / areas.length) + (i < n % areas.length ? 1 : 0));
    let num = 1;
    areas.forEach((a, k) => { for (let i = 0; i < por[k]; i++) { const cols = 6; t.push({ id: uid('t') + num, name: String(num++), areaId: a.id, seats: 4, x: (i % cols) * 140 + 20, y: Math.floor(i / cols) * 140 + 20, shape: i % 3 === 2 ? 'rect' : 'round' }); } });
    return t;
  },
  terminar() {
    const d = this.d, db = Store.db, g = GIROS[d.giro];
    const c = db.config;
    delete c.nuevo; delete c.demo;
    Object.assign(c, { businessName: d.nombre, phone: d.tel, rfc: '', address: '', giro: d.giro, courses: g.tiempos, primeros: { at: nowISO() } });
    db.areas = (d.giro === 'llevar' ? ['Mostrador'] : [...new Set(d.areas.split(',').map((a) => a.trim()).filter(Boolean))].slice(0, 8)).map((name, i) => ({ id: uid('a') + i, name }));
    if (!db.areas.length) db.areas = [{ id: uid('a'), name: 'Salón' }];
    db.tables = this.acomodar(d.giro === 'llevar' ? 0 : d.mesas, db.areas);
    for (const k of ['categories', 'products', 'modGroups', 'insumos', 'promotions', 'suppliers', 'customers', 'orders', 'shifts', 'reservations', 'waitlist', 'purchases', 'attendance', 'qrRequests', 'invLog', 'audit']) db[k] = [];
    db.counters.folio = 0;
    const items = Lista.leer(d.lista);
    if (items.length) Lista.agregar(db, items); else g.cats.forEach((n) => Lista.categoria(db, n));
    const u = { id: uid('u'), name: d.persona, pin: d.pin, role: 'admin', active: true };
    db.users = [u];
    Store.save(); Instalar.persistir();
    this.d = null;
    history.replaceState(null, '', location.pathname);
    App.login(u);
    UI.toast(`${d.nombre} está listo`);
  },
};

/* Lista de primeros pasos en Inicio: se marca sola con lo que ya hiciste. */
const Primeros = {
  lista() {
    const db = Store.db;
    return [
      { ok: db.products.length > 0, t: 'Captura tu menú', d: 'Pega tu lista de precios o agrega platillo por platillo.', go: 'catalogo' },
      { ok: db.users.filter((u) => u.active).length > 1, t: 'Da de alta a tu equipo', d: 'Cada quien con su PIN: caja, meseros y cocina.', go: 'usuarios' },
      { ok: db.shifts.length > 0, t: 'Abre la caja', d: 'Escribe con cuánto efectivo empiezas.', go: 'caja' },
      { ok: db.orders.some((o) => o.status === 'pagada'), t: 'Cobra una cuenta de prueba', d: 'Abre una mesa, manda a cocina y cobra.', go: db.tables.length ? 'mesas' : 'llevar' },
      { ok: !!db.config.vinculo, t: 'Conecta celulares y cocina', d: 'Con un código QR, desde Configuración.', go: 'config' },
    ];
  },
  html() {
    if (!Store.db.config.primeros || Store.db.config.primeros.fin || !App.can(['admin'])) return '';
    const l = this.lista(), hechos = l.filter((x) => x.ok).length;
    if (hechos === l.length) return '';
    const sig = l.findIndex((x) => !x.ok);
    return `<section class="panel primeros"><div class="row gap"><h3>Primeros pasos</h3><span class="muted">${hechos} de ${l.length}</span><div class="spacer"></div><button class="btn sm ghost" id="pfin">Ocultar</button></div>
      <ul>${l.map((x, i) => `<li class="${x.ok ? 'ok' : ''}"><i aria-hidden="true"></i><div><b>${x.t}</b>${x.ok ? '<span class="muted">Hecho</span>' : `<span class="muted">${x.d}</span>`}</div>${x.ok ? '' : `<button class="btn sm ${i === sig ? 'primary' : ''}" data-go="${x.go}">Ir</button>`}</li>`).join('')}</ul></section>`;
  },
  bind(main) { $('#pfin', main)?.addEventListener('click', () => { Store.db.config.primeros.fin = true; Store.save(); App.render(); }); },
};
