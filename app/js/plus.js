/* Supremesa POS — módulos avanzados: inicio, clientes y lealtad, reservaciones, compras,
   asistencia, pedidos QR, visor del cliente, buscador rápido, temas e íconos. */
'use strict';

/* ---------- Íconos (trazos propios, 24×24) ---------- */
const ICONS = {
  inicio: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  mesas: 'M4 9h16M6 9v10M18 9v10M8 5h8l2 4H6z',
  llevar: 'M6 8h12l-1 12H7zM9 8V6a3 3 0 0 1 6 0v2',
  reservas: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M8 14h3',
  cocina: 'M12 3c2 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-8z',
  caja: 'M3 8h18v11H3zM3 12h18M7 16h3M8 4h8l1 4H7z',
  clientes: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  inventario: 'M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10',
  compras: 'M3 4h2l2 11h11l2-8H7M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM17 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  catalogo: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6',
  reportes: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  personal: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20a6 6 0 0 1 12 0M16 11a3 3 0 1 0 0-6M18 20a6 6 0 0 0-3-5.2',
  usuarios: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4',
  config: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-2-4-2 1-2-1V5h-4v2l-2 1-2-1-2 4 2 1v2l-2 1 2 4 2-1 2 1v2h4v-2l2-1 2 1 2-4-2-1z',
  buscar: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5',
  tema: 'M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z',
  campana: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
  bajar: 'M12 4v11M7 11l5 5 5-5M4 20h16',
  nube: 'M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19 10a4 4 0 0 1 0 8z',
  mas: 'M5 6h14M5 12h14M5 18h14',
  reloj: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2',
};
const Icon = (name, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name] || ICONS.inicio}"/></svg>`;

/* ---------- Apariencia (por equipo) ---------- */
const Theme = {
  accents: { ambar: ['#f5b301', '#1a1300'], esmeralda: ['#10b981', '#022c1e'], azul: ['#3b82f6', '#ffffff'], coral: ['#f43f5e', '#ffffff'], violeta: ['#8b5cf6', '#ffffff'], cobre: ['#e07a3f', '#1f0e03'] },
  get() { const d = { mode: 'light', accent: 'ambar', size: 'normal', phone: 'split', grid: 'compacta' }; try { return { ...d, ...JSON.parse(localStorage.getItem('supremesa.ui') || '{}') }; } catch { return d; } },
  set(patch) { const v = { ...Theme.get(), ...patch }; try { localStorage.setItem('supremesa.ui', JSON.stringify(v)); } catch { /* sin almacenamiento */ } Theme.apply(); },
  apply() {
    const v = Theme.get(), r = document.documentElement;
    const dark = v.mode === 'auto' ? matchMedia('(prefers-color-scheme: dark)').matches : v.mode === 'dark';
    r.dataset.theme = dark ? 'dark' : 'light';
    const [a, ink] = Theme.accents[v.accent] || Theme.accents.ambar;
    r.style.setProperty('--accent', a); r.style.setProperty('--accent-ink', ink);
    r.classList.toggle('big', v.size === 'grande');
    r.dataset.grid = v.grid;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', '#12382d');
  },
  dialog() {
    const v = Theme.get();
    const opt = (k, val, label) => `<button class="btn ${v[k] === val ? 'primary' : ''}" data-k="${k}" data-v="${val}">${label}</button>`;
    const m = UI.modal({ title: 'Apariencia de este equipo', body: `
      <div class="fld">Tema<div class="row gap">${opt('mode', 'dark', 'Oscuro')}${opt('mode', 'light', 'Claro')}${opt('mode', 'auto', 'Automático')}</div></div>
      <div class="fld">Color de acento<div class="row gap">${Object.entries(Theme.accents).map(([k, [c]]) => `<button class="swatch ${v.accent === k ? 'on' : ''}" data-k="accent" data-v="${k}" style="--c:${c}" title="${k}" aria-label="${k}"></button>`).join('')}</div></div>
      <div class="fld">Tamaño<div class="row gap">${opt('size', 'normal', 'Normal')}${opt('size', 'grande', 'Grande (táctil)')}</div></div>
      <div class="fld">Comanda en el celular<div class="row gap">${opt('phone', 'split', 'Pantalla dividida')}${opt('phone', 'tabs', 'Pestañas')}</div><small class="muted">Dividida: la cuenta y el menú a la vez, cada uno se desplaza por su lado.</small></div>
      <div class="fld">Botones del menú<div class="row gap">${opt('grid', 'compacta', 'Compactos (más a la vista)')}${opt('grid', 'normal', 'Normales')}${opt('grid', 'grande', 'Grandes')}</div></div>` });
    $$('[data-k]', m.el).forEach((b) => b.addEventListener('click', () => { Theme.set({ [b.dataset.k]: b.dataset.v }); m.close(); Theme.dialog(); if (typeof App !== 'undefined' && App.user) App.render(); }));
  },
};
Theme.apply();
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => Theme.apply());

/* ---------- Promociones automáticas ---------- */
const Promo = {
  match(p, d = new Date()) {
    const day = d.getDay(), hm = d.toTimeString().slice(0, 5);
    const pr = (Store.db.promotions || []).find((x) => x.active && x.days.includes(day) && hm >= x.from && hm <= x.to && (x.productIds.includes(p.id) || x.catIds.includes(p.catId)));
    return pr ? { id: pr.id, name: pr.name, type: pr.type, value: pr.value } : null;
  },
};

/* ---------- Clientes, monedero y crédito ---------- */
const Customers = {
  q: '',
  upsert(data) {
    let c = data.phone ? Store.db.customers.find((x) => x.phone && x.phone === data.phone) : null;
    if (c) Object.assign(c, Object.fromEntries(Object.entries(data).filter(([, v]) => v !== '' && v !== undefined && v !== null)));
    else { c = { id: uid('cl'), points: 0, credit: 0, creditLimit: 0, visits: 0, spent: 0, createdAt: nowISO(), ...data }; Store.db.customers.push(c); }
    return c;
  },
  onPaid(o) {
    const c = o.customerId && Store.byId('customers', o.customerId);
    if (!c) return;
    const sum = (m) => o.payments.filter((p) => p.method === m).reduce((s, p) => s + p.amount, 0);
    const redeemed = sum('puntos');
    const earn = round2((Calc.grandTotal(o) - redeemed - sum('plataforma')) * (Store.db.config.loyaltyRate || 0));
    c.points = round2((c.points || 0) - redeemed + earn);
    c.credit = round2((c.credit || 0) + sum('credito'));
    c.visits = (c.visits || 0) + 1; c.spent = round2((c.spent || 0) + Calc.grandTotal(o)); c.lastVisit = o.closedAt;
    o.pointsEarned = earn;
  },
  pick() {
    return new Promise((res) => {
      let out = null, creating = false;
      const m = UI.modal({ title: 'Asignar cliente', body: `<input class="inline full" id="cq" placeholder="Buscar por nombre o teléfono…" autocomplete="off"><div class="list" id="cl" style="margin-top:10px"></div>`, onClose: () => { if (!creating) res(out); }, actions: [
        { label: 'Cancelar' },
        // Al crear uno nuevo, se resuelve con el cliente recién guardado (no al cerrar esta ventana).
        { label: 'Nuevo cliente', kind: 'primary', onClick: () => { creating = true; setTimeout(() => Customers.edit(null).then((c) => res(c || null)), 0); } },
      ] });
      const draw = () => {
        const q = $('#cq', m.el).value.toLowerCase();
        const list = Store.db.customers.filter((c) => !q || c.name.toLowerCase().includes(q) || (c.phone || '').includes(q)).slice(0, 30);
        $('#cl', m.el).innerHTML = list.map((c) => `<button class="list-item" data-c="${c.id}"><b>${esc(c.name)}</b><span>${esc(c.phone || '')} · Monedero ${money(c.points)}</span></button>`).join('') || '<p class="empty">Sin coincidencias</p>';
        $$('[data-c]', m.el).forEach((b) => b.addEventListener('click', () => { out = Store.byId('customers', b.dataset.c); m.close(); }));
      };
      $('#cq', m.el).addEventListener('input', draw); draw();
    });
  },
  async edit(c) {
    const v = await UI.form(c ? 'Editar cliente' : 'Nuevo cliente', [
      { key: 'name', label: 'Nombre', required: true }, { key: 'phone', label: 'Teléfono', type: 'tel' },
      { key: 'email', label: 'Correo', type: 'email' }, { key: 'birthday', label: 'Cumpleaños', type: 'date' },
      { key: 'address', label: 'Dirección' }, { key: 'refs', label: 'Referencias' },
      { key: 'rfc', label: 'RFC (para factura)' }, { key: 'razon', label: 'Razón social' },
      { key: 'regimen', label: 'Régimen fiscal (clave)' }, { key: 'cp', label: 'C.P. fiscal' },
      { key: 'usoCfdi', label: 'Uso de CFDI', default: 'G03' }, { key: 'creditLimit', label: 'Límite de crédito', type: 'number', step: '0.01', default: 0 },
      { key: 'notes', label: 'Notas (alergias, preferencias…)', type: 'textarea' },
    ], c || {}, { wide: true });
    if (!v) return null;
    v.rfc = (v.rfc || '').toUpperCase();
    if (v.phone && Store.db.customers.some((x) => x.phone === v.phone && x !== c)) { UI.toast('Ya existe un cliente con ese teléfono', 'err'); return null; }
    if (c) Object.assign(c, v); else { c = { id: uid('cl'), points: 0, credit: 0, visits: 0, spent: 0, createdAt: nowISO(), ...v }; Store.db.customers.push(c); }
    Store.save(); App.render();
    return c;
  },
  render(main) {
    const q = Customers.q.toLowerCase();
    const month = new Date().getMonth() + 1;
    const list = Store.db.customers.filter((c) => !q || c.name.toLowerCase().includes(q) || (c.phone || '').includes(q) || (c.rfc || '').toLowerCase().includes(q)).sort((a, b) => (b.spent || 0) - (a.spent || 0));
    const bdays = Store.db.customers.filter((c) => c.birthday && Number(c.birthday.slice(5, 7)) === month);
    const owed = Store.db.customers.reduce((s, c) => s + (c.credit || 0), 0);
    const pts = Store.db.customers.reduce((s, c) => s + (c.points || 0), 0);
    main.innerHTML = `<div class="topbar"><h2>Clientes</h2><input class="inline" id="cs" placeholder="Buscar nombre, teléfono o RFC…" value="${esc(Customers.q)}"><div class="spacer"></div><button class="btn" id="ccsv">Exportar CSV</button><button class="btn primary" id="cnew">+ Cliente</button></div>
      <div class="kpis"><div class="kpi"><span>Clientes</span><b>${Store.db.customers.length}</b></div><div class="kpi"><span>Por cobrar (crédito)</span><b>${money(owed)}</b></div><div class="kpi"><span>Saldo en monederos</span><b>${money(pts)}</b></div><div class="kpi"><span>Monedero que se otorga</span><b>${round2((Store.db.config.loyaltyRate || 0) * 100)}% de cada consumo</b></div></div>
      ${bdays.length ? `<div class="panel"><h3>Cumpleaños este mes</h3><div class="chips">${bdays.map((c) => `<span class="chip soft">${esc(c.name)} · ${c.birthday.slice(8, 10)}/${c.birthday.slice(5, 7)}</span>`).join('')}</div></div>` : ''}
      <table class="tbl"><tr><th>Cliente</th><th>Teléfono</th><th class="r">Visitas</th><th class="r">Consumo</th><th class="r">Monedero</th><th class="r">Crédito</th><th>Última visita</th><th></th></tr>
      ${list.map((c) => `<tr><td><b>${esc(c.name)}</b>${c.rfc ? `<br><small>RFC ${esc(c.rfc)}</small>` : ''}</td><td>${esc(c.phone || '')}</td><td class="r">${c.visits || 0}</td><td class="r">${money(c.spent)}</td><td class="r">${money(c.points)}</td>
        <td class="r ${c.credit > 0 ? 'neg' : ''}">${money(c.credit)}${c.creditLimit ? `<br><small>de ${money(c.creditLimit)}</small>` : ''}</td><td>${c.lastVisit ? fmtDateTime(c.lastVisit) : '—'}</td>
        <td class="nowrap"><button class="btn sm" data-ce="${c.id}">Editar</button><button class="btn sm" data-ch="${c.id}">Historial</button>${c.credit > 0 ? `<button class="btn sm success" data-ca="${c.id}">Abonar</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Aún no hay clientes. Se crean al asignarlos a una cuenta o a un pedido.</td></tr>'}</table>`;
    const s = $('#cs', main);
    s.addEventListener('input', () => { Customers.q = s.value; App.render(); const n = $('#cs'); n.focus(); n.setSelectionRange(s.value.length, s.value.length); });
    $('#cnew', main).addEventListener('click', () => Customers.edit(null));
    $$('[data-ce]', main).forEach((b) => b.addEventListener('click', () => Customers.edit(Store.byId('customers', b.dataset.ce))));
    $$('[data-ch]', main).forEach((b) => b.addEventListener('click', () => Customers.history(Store.byId('customers', b.dataset.ch))));
    $$('[data-ca]', main).forEach((b) => b.addEventListener('click', () => Customers.payCredit(Store.byId('customers', b.dataset.ca))));
    $('#ccsv', main).addEventListener('click', () => {
      const rows = [['Nombre', 'Teléfono', 'Correo', 'Cumpleaños', 'RFC', 'Razón social', 'Régimen', 'CP', 'Uso CFDI', 'Visitas', 'Consumo', 'Monedero', 'Crédito']].concat(Store.db.customers.map((c) => [c.name, c.phone, c.email, c.birthday, c.rfc, c.razon, c.regimen, c.cp, c.usoCfdi, c.visits, c.spent, c.points, c.credit]));
      UI.downloadFile('clientes.csv', '\ufeff' + rows.map((r) => r.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv');
    });
  },
  history(c) {
    const orders = Store.db.orders.filter((o) => o.customerId === c.id && o.status === 'pagada').slice(-50).reverse();
    const fav = {}; orders.forEach((o) => o.items.filter((i) => !i.cancelled).forEach((i) => { fav[i.name] = (fav[i.name] || 0) + i.qty; }));
    UI.modal({ title: `Historial de ${c.name}`, wide: true, body: `<p class="muted">Favoritos: ${Object.entries(fav).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, q]) => `${esc(n)} (${q})`).join(', ') || '—'}</p>${c.notes ? `<p>Notas: ${esc(c.notes)}</p>` : ''}
      <table class="tbl"><tr><th>Fecha</th><th>Folio</th><th>Origen</th><th class="r">Total</th><th class="r">Monedero ganado</th></tr>${orders.map((o) => `<tr><td>${fmtDateTime(o.closedAt)}</td><td>${o.folio}</td><td>${esc(POS.tableLabel(o))}</td><td class="r">${money(Calc.grandTotal(o))}</td><td class="r">${money(o.pointsEarned || 0)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Sin consumos</td></tr>'}</table>
      ${(c.creditPayments || []).length ? `<h3 class="sec">Abonos</h3><table class="tbl">${c.creditPayments.map((p) => `<tr><td>${fmtDateTime(p.at)}</td><td>${esc(p.method)}</td><td class="r">${money(p.amount)}</td></tr>`).join('')}</table>` : ''}` });
  },
  async payCredit(c) {
    const v = await UI.form(`Abono de ${c.name} (debe ${money(c.credit)})`, [{ key: 'amount', label: 'Monto', type: 'number', step: '0.01', default: c.credit, required: true }, { key: 'method', label: 'Forma de pago', type: 'select', options: [{ value: 'efectivo', label: 'Efectivo' }, { value: 'tarjeta', label: 'Tarjeta' }, { value: 'transferencia', label: 'Transferencia' }] }]);
    if (!v || !(v.amount > 0)) return;
    const amt = round2(Math.min(v.amount, c.credit));
    c.credit = round2(c.credit - amt);
    (c.creditPayments = c.creditPayments || []).push({ at: nowISO(), amount: amt, method: v.method, by: App.user.id });
    const sh = App.currentShift();
    if (sh && v.method === 'efectivo') sh.movements.push({ type: 'entrada', amount: amt, reason: `Abono de crédito: ${c.name}`, at: nowISO(), by: App.user.id });
    Store.audit(App.user.id, 'abono_credito', `${c.name} ${money(amt)} ${v.method}`);
    Store.save(); UI.toast(`Abono registrado: ${money(amt)}`); App.render();
  },
};

/* ---------- Reservaciones y lista de espera ---------- */
const Reservas = {
  date: null,
  freeTables() { return Store.db.tables.filter((t) => !POS.openOrdersFor(t.id).length); },
  pickTable(people) {
    return new Promise((res) => {
      let out = null;
      const free = Reservas.freeTables().sort((a, b) => (a.seats >= people ? 0 : 1) - (b.seats >= people ? 0 : 1) || a.seats - b.seats);
      const m = UI.modal({ title: `Elige mesa para ${people} persona(s)`, wide: true, onClose: () => res(out), body: free.length ? `<div class="table-pick">${free.map((t) => `<button class="btn ${t.seats >= people ? '' : 'ghost'}" data-t="${t.id}">${esc(t.name)}<small>${t.seats} lug. · ${esc(Store.byId('areas', t.areaId)?.name || '')}</small></button>`).join('')}</div>` : '<p class="empty">No hay mesas libres.</p>' });
      $$('[data-t]', m.el).forEach((b) => b.addEventListener('click', () => { out = b.dataset.t; m.close(); }));
    });
  },
  seat(tableId, guests, customerId, name) {
    const c = customerId ? Store.byId('customers', customerId) : null;
    const o = POS.newOrder('mesa', { tableId, guests: Math.max(1, guests || 1), customerId: c?.id || null, customer: c ? { name: c.name, phone: c.phone } : name ? { name } : null });
    POS.openEditor(o, 'mesas');
    if (App.view !== 'mesas') App.go('mesas');
  },
  upcoming(mins = 90) {
    const now = new Date(), today = todayStr();
    return (Store.db.reservations || []).filter((r) => r.date === today && r.status === 'confirmada').filter((r) => { const t = new Date(`${r.date}T${r.time}`); return t - now <= mins * 60000 && t - now > -30 * 60000; });
  },
  async edit(r) {
    const v = await UI.form(r ? 'Editar reservación' : 'Nueva reservación', [
      { key: 'name', label: 'Nombre', required: true }, { key: 'phone', label: 'Teléfono', type: 'tel' },
      { key: 'people', label: 'Personas', type: 'number', default: 2 }, { key: 'date', label: 'Fecha', type: 'date', default: Reservas.date || todayStr() },
      { key: 'time', label: 'Hora', type: 'time', default: '20:00' },
      { key: 'tableId', label: 'Mesa (opcional)', type: 'select', options: [{ value: '', label: 'Asignar al llegar' }, ...Store.db.tables.map((t) => ({ value: t.id, label: `${t.name} · ${t.seats} lug.` }))] },
      { key: 'notes', label: 'Notas (ocasión, alergias…)', type: 'textarea' },
    ], r || {}, { wide: true });
    if (!v) return;
    if (r) Object.assign(r, v);
    else {
      const c = v.phone ? Customers.upsert({ name: v.name, phone: v.phone }) : null;
      Store.db.reservations.push({ id: uid('rv'), status: 'confirmada', createdAt: nowISO(), customerId: c?.id || null, ...v });
    }
    Store.save(); App.render();
  },
  render(main) {
    Reservas.date = Reservas.date || todayStr();
    const list = Store.db.reservations.filter((r) => r.date === Reservas.date).sort((a, b) => a.time.localeCompare(b.time));
    const wait = Store.db.waitlist.filter((w) => w.status === 'esperando');
    const people = list.filter((r) => r.status !== 'cancelada').reduce((s, r) => s + Number(r.people || 0), 0);
    const stLbl = { confirmada: 'Confirmada', llego: 'Llegó', noshow: 'No llegó', cancelada: 'Cancelada' };
    main.innerHTML = `<div class="topbar"><h2>Reservaciones</h2><label class="inline-lbl">Día <input type="date" id="rd" value="${Reservas.date}"></label><span class="pill">${list.length} reservas · ${people} personas</span><div class="spacer"></div><button class="btn primary" id="rnew">+ Reservación</button></div>
      <div class="two wide-left">
        <div class="panel"><h3>Agenda del día</h3>
          ${list.map((r) => `<div class="resv ${r.status}"><div class="rt">${esc(r.time)}</div><div class="rd"><b>${esc(r.name)}</b> · ${r.people} pers.${r.tableId ? ` · Mesa ${esc(Store.byId('tables', r.tableId)?.name || '')}` : ''}<br><small>${esc(r.phone || '')}${r.notes ? ' · ' + esc(r.notes) : ''}</small></div>
            <div class="ra"><span class="st ${r.status}">${stLbl[r.status]}</span>${r.status === 'confirmada' ? `<button class="btn sm success" data-rl="${r.id}">Llegó</button><button class="btn sm" data-rn="${r.id}">No llegó</button><button class="btn sm ghost" data-re="${r.id}">Editar</button><button class="btn sm danger" data-rc="${r.id}">Cancelar</button>` : ''}</div></div>`).join('') || '<p class="empty">Sin reservaciones para este día.</p>'}
        </div>
        <div class="panel"><h3>Lista de espera</h3>
          <form id="wf" class="row gap"><input class="inline" name="name" placeholder="Nombre" required><input class="inline num" name="people" type="number" min="1" value="2" aria-label="Personas"><input class="inline" name="phone" placeholder="Teléfono" type="tel"><button class="btn primary">Agregar</button></form>
          ${wait.map((w, k) => `<div class="resv"><div class="rt">${k + 1}</div><div class="rd"><b>${esc(w.name)}</b> · ${w.people} pers.<br><small>Esperando ${minutesSince(w.at)} min${w.phone ? ' · ' + esc(w.phone) : ''}</small></div><div class="ra"><button class="btn sm success" data-ws="${w.id}">Sentar</button><button class="btn sm danger" data-wx="${w.id}">Se fue</button></div></div>`).join('') || '<p class="empty">Nadie esperando.</p>'}
          <p class="muted">Espera estimada para el siguiente grupo: ~${Reservas.estimate()} min (según el tiempo promedio de mesa de hoy).</p>
        </div></div>`;
    $('#rd', main).addEventListener('change', (e) => { Reservas.date = e.target.value; App.render(); });
    $('#rnew', main).addEventListener('click', () => Reservas.edit(null));
    $$('[data-re]', main).forEach((b) => b.addEventListener('click', () => Reservas.edit(Store.byId('reservations', b.dataset.re))));
    $$('[data-rn]', main).forEach((b) => b.addEventListener('click', () => { Store.byId('reservations', b.dataset.rn).status = 'noshow'; Store.save(); App.render(); }));
    $$('[data-rc]', main).forEach((b) => b.addEventListener('click', () => { Store.byId('reservations', b.dataset.rc).status = 'cancelada'; Store.save(); App.render(); }));
    $$('[data-rl]', main).forEach((b) => b.addEventListener('click', async () => {
      const r = Store.byId('reservations', b.dataset.rl);
      let t = r.tableId && !POS.openOrdersFor(r.tableId).length ? r.tableId : await Reservas.pickTable(Number(r.people));
      if (!t) return;
      r.status = 'llego'; r.arrivedAt = nowISO();
      Reservas.seat(t, Number(r.people), r.customerId, r.name);
    }));
    $('#wf', main).addEventListener('submit', (e) => {
      e.preventDefault(); const f = e.target;
      Store.db.waitlist.push({ id: uid('w'), name: f.name.value.trim(), people: Number(f.people.value) || 1, phone: f.phone.value.trim(), at: nowISO(), status: 'esperando' });
      Store.save(); App.render();
    });
    $$('[data-ws]', main).forEach((b) => b.addEventListener('click', async () => {
      const w = Store.byId('waitlist', b.dataset.ws);
      const t = await Reservas.pickTable(w.people); if (!t) return;
      w.status = 'sentado'; w.seatedAt = nowISO();
      const c = w.phone ? Customers.upsert({ name: w.name, phone: w.phone }) : null;
      Reservas.seat(t, w.people, c?.id, w.name);
    }));
    $$('[data-wx]', main).forEach((b) => b.addEventListener('click', () => { Store.byId('waitlist', b.dataset.wx).status = 'se fue'; Store.save(); App.render(); }));
  },
  /* Estimación simple: duración promedio de mesa hoy ÷ mesas, por grupo delante. */
  estimate() {
    const today = todayStr();
    const done = Store.db.orders.filter((o) => o.type === 'mesa' && o.status === 'pagada' && todayStr(new Date(o.closedAt)) === today);
    const avg = done.length ? done.reduce((s, o) => s + (new Date(o.closedAt) - new Date(o.openedAt)) / 60000, 0) / done.length : 60;
    if (Reservas.freeTables().length) return 0;
    const ahead = Store.db.waitlist.filter((w) => w.status === 'esperando').length;
    return Math.round((avg / Math.max(1, Store.db.tables.length)) * (ahead + 1) + 5);
  },
};

/* ---------- Compras: sugerido, órdenes de compra y proveedores ---------- */
const Compras = {
  tab: 'sugerido',
  suggested() {
    return Store.db.insumos.filter((i) => i.stock <= i.min).map((i) => ({ ins: i, qty: Math.max(round2(i.min * 2 - i.stock), i.min || 1) }));
  },
  total(po) { return round2(po.lines.reduce((s, l) => s + l.qty * l.cost, 0)); },
  render(main) {
    const tabs = [['sugerido', 'Sugerido de compra'], ['ordenes', 'Órdenes de compra'], ['proveedores', 'Proveedores']];
    const sup = Store.db.suppliers;
    let body = '';
    if (Compras.tab === 'sugerido') {
      const sug = Compras.suggested();
      body = `<p class="muted">Insumos en o debajo del mínimo. La cantidad sugerida lleva la existencia al doble del mínimo.</p>
        <table class="tbl"><tr><th>Insumo</th><th class="r">Existencia</th><th class="r">Mínimo</th><th class="r">Sugerido</th><th>Proveedor</th><th class="r">Costo est.</th></tr>
        ${sug.map(({ ins, qty }) => `<tr><td>${esc(ins.name)}</td><td class="r neg">${ins.stock} ${esc(ins.unit)}</td><td class="r">${ins.min}</td><td class="r"><b>${qty}</b></td>
          <td><select class="inline" data-sup="${ins.id}"><option value="">— Sin proveedor —</option>${sup.map((s) => `<option value="${s.id}" ${ins.supplierId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></td><td class="r">${money(qty * ins.cost)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Todo el inventario está arriba del mínimo.</td></tr>'}</table>
        ${sug.length ? '<div class="row gap" style="margin-top:12px"><button class="btn primary" id="gen">Generar órdenes de compra por proveedor</button></div>' : ''}`;
    } else if (Compras.tab === 'ordenes') {
      const lbl = { borrador: 'Borrador', pedida: 'Pedida', recibida: 'Recibida', cancelada: 'Cancelada' };
      body = `<table class="tbl"><tr><th>Folio</th><th>Proveedor</th><th>Fecha</th><th class="r">Partidas</th><th class="r">Total</th><th>Estado</th><th></th></tr>
        ${Store.db.purchases.slice().reverse().map((po) => `<tr><td>OC-${po.folio}</td><td>${esc(Store.byId('suppliers', po.supplierId)?.name || 'Sin proveedor')}</td><td>${fmtDateTime(po.createdAt)}</td><td class="r">${po.lines.length}</td><td class="r">${money(Compras.total(po))}</td><td><span class="st ${po.status}">${lbl[po.status]}</span></td>
          <td class="nowrap"><button class="btn sm" data-po="${po.id}">${po.status === 'recibida' ? 'Ver' : 'Editar'}</button>${po.status === 'borrador' ? `<button class="btn sm" data-pp="${po.id}">Marcar pedida</button>` : ''}${po.status === 'pedida' || po.status === 'borrador' ? `<button class="btn sm success" data-pr="${po.id}">Recibir</button>` : ''}<button class="btn sm ghost" data-pi="${po.id}">Imprimir</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">Sin órdenes de compra.</td></tr>'}</table>`;
    } else {
      body = `<table class="tbl"><tr><th>Proveedor</th><th>Contacto</th><th>Teléfono</th><th>Notas</th><th class="r">Insumos</th><th></th></tr>${sup.map((s) => `<tr><td><b>${esc(s.name)}</b></td><td>${esc(s.contact || '')}</td><td>${esc(s.phone || '')}</td><td>${esc(s.notes || '')}</td><td class="r">${Store.db.insumos.filter((i) => i.supplierId === s.id).length}</td><td><button class="btn sm" data-se="${s.id}">Editar</button></td></tr>`).join('')}</table>`;
    }
    main.innerHTML = `<div class="topbar"><h2>Compras</h2><div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${Compras.tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div><div class="spacer"></div>
      ${Compras.tab === 'proveedores' ? '<button class="btn primary" id="snew">+ Proveedor</button>' : '<button class="btn primary" id="ponew">+ Orden de compra</button>'}</div>${body}`;
    $$('[data-tab]', main).forEach((b) => b.addEventListener('click', () => { Compras.tab = b.dataset.tab; App.render(); }));
    $('#snew', main)?.addEventListener('click', () => Compras.editSupplier(null));
    $('#ponew', main)?.addEventListener('click', () => { const po = Compras.newPO(''); Compras.tab = 'ordenes'; Compras.editPO(po); });
    $$('[data-se]', main).forEach((b) => b.addEventListener('click', () => Compras.editSupplier(Store.byId('suppliers', b.dataset.se))));
    $$('[data-sup]', main).forEach((s) => s.addEventListener('change', () => { Store.byId('insumos', s.dataset.sup).supplierId = s.value || null; Store.save(); }));
    $('#gen', main)?.addEventListener('click', () => {
      const groups = {};
      Compras.suggested().forEach(({ ins, qty }) => { const k = ins.supplierId || ''; (groups[k] = groups[k] || []).push({ insumoId: ins.id, qty, cost: ins.cost }); });
      Object.entries(groups).forEach(([sid, lines]) => { const po = Compras.newPO(sid); po.lines = lines; });
      Store.save(); UI.toast(`${Object.keys(groups).length} orden(es) de compra creadas`); Compras.tab = 'ordenes'; App.render();
    });
    $$('[data-po]', main).forEach((b) => b.addEventListener('click', () => Compras.editPO(Store.byId('purchases', b.dataset.po))));
    $$('[data-pp]', main).forEach((b) => b.addEventListener('click', () => { const po = Store.byId('purchases', b.dataset.pp); po.status = 'pedida'; po.orderedAt = nowISO(); Store.save(); App.render(); }));
    $$('[data-pr]', main).forEach((b) => b.addEventListener('click', () => Compras.receive(Store.byId('purchases', b.dataset.pr))));
    $$('[data-pi]', main).forEach((b) => b.addEventListener('click', () => Compras.print(Store.byId('purchases', b.dataset.pi))));
  },
  newPO(supplierId) {
    Store.db.counters.oc = (Store.db.counters.oc || 0) + 1;
    const po = { id: uid('po'), folio: Store.db.counters.oc, supplierId: supplierId || null, lines: [], status: 'borrador', createdAt: nowISO(), by: App.user.id };
    Store.db.purchases.push(po); Store.save(false);
    return po;
  },
  editPO(po) {
    const ro = po.status === 'recibida' || po.status === 'cancelada';
    const m = UI.modal({ title: `Orden de compra OC-${po.folio}`, wide: true, body: '<div id="pob"></div>', onClose: () => { if (!po.lines.length && po.status === 'borrador') Store.db.purchases = Store.db.purchases.filter((x) => x !== po); Store.save(); App.render(); }, actions: [{ label: 'Listo', kind: 'primary' }] });
    const draw = () => {
      $('#pob', m.el).innerHTML = `<label class="fld">Proveedor<select id="psup" ${ro ? 'disabled' : ''}><option value="">— Sin proveedor —</option>${Store.db.suppliers.map((s) => `<option value="${s.id}" ${po.supplierId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
        <table class="tbl"><tr><th>Insumo</th><th class="r">Cantidad</th><th class="r">Costo unit.</th><th class="r">Importe</th><th></th></tr>
        ${po.lines.map((l, k) => { const i = Store.byId('insumos', l.insumoId); return `<tr><td>${esc(i?.name || '?')} <small>${esc(i?.unit || '')}</small></td><td class="r">${ro ? l.qty : `<input class="num" type="number" step="0.001" value="${l.qty}" data-lq="${k}">`}</td><td class="r">${ro ? money(l.cost) : `<input class="num" type="number" step="0.01" value="${l.cost}" data-lc="${k}">`}</td><td class="r">${money(l.qty * l.cost)}</td><td>${ro ? '' : `<button class="icon-btn" data-lx="${k}" aria-label="Quitar">✕</button>`}</td></tr>`; }).join('')}
        <tr><td colspan="3"><b>Total</b></td><td class="r"><b>${money(Compras.total(po))}</b></td><td></td></tr></table>
        ${ro ? '' : `<div class="row gap" style="margin-top:10px"><select id="pins" class="inline">${Store.db.insumos.map((i) => `<option value="${i.id}">${esc(i.name)}</option>`).join('')}</select><input id="pq" class="num" type="number" step="0.001" placeholder="Cant."><button class="btn sm" id="padd">Agregar</button></div>`}`;
      $('#psup', m.el).addEventListener('change', (e) => { po.supplierId = e.target.value || null; });
      $$('[data-lq]', m.el).forEach((x) => x.addEventListener('change', () => { po.lines[x.dataset.lq].qty = Math.max(0, Number(x.value)); draw(); }));
      $$('[data-lc]', m.el).forEach((x) => x.addEventListener('change', () => { po.lines[x.dataset.lc].cost = Math.max(0, Number(x.value)); draw(); }));
      $$('[data-lx]', m.el).forEach((x) => x.addEventListener('click', () => { po.lines.splice(Number(x.dataset.lx), 1); draw(); }));
      $('#padd', m.el)?.addEventListener('click', () => { const q = Number($('#pq', m.el).value); if (!(q > 0)) return UI.toast('Cantidad inválida', 'err'); const i = Store.byId('insumos', $('#pins', m.el).value); po.lines.push({ insumoId: i.id, qty: q, cost: i.cost }); draw(); });
    };
    draw();
  },
  async receive(po) {
    if (!po.lines.length) return UI.toast('La orden no tiene partidas', 'err');
    if (!(await UI.confirm(`Recibir OC-${po.folio}`, `Se sumarán ${po.lines.length} partida(s) al inventario por ${money(Compras.total(po))}.`, 'Recibir'))) return;
    po.lines.forEach((l) => { const i = Store.byId('insumos', l.insumoId); if (i) Inventory.move(i, 'compra', l.qty, `OC-${po.folio}`, l.cost); });
    po.status = 'recibida'; po.receivedAt = nowISO();
    Store.save(); UI.toast('Mercancía recibida e inventario actualizado'); App.render();
  },
  print(po) {
    const c = Store.db.config, s = Store.byId('suppliers', po.supplierId);
    UI.printHTML(`<div class="tk"><h3>${esc(c.businessName)}</h3><p><b>ORDEN DE COMPRA OC-${po.folio}</b><br>${fmtDateTime(po.createdAt)}<br>Proveedor: ${esc(s?.name || '—')}</p><table>${po.lines.map((l) => { const i = Store.byId('insumos', l.insumoId); return `<tr><td>${l.qty} ${esc(i?.unit || '')}</td><td>${esc(i?.name || '')}</td><td class="r">${money(l.qty * l.cost)}</td></tr>`; }).join('')}</table><hr><p><b>Total ${money(Compras.total(po))}</b></p></div>`);
  },
  async editSupplier(s) {
    const v = await UI.form(s ? 'Editar proveedor' : 'Nuevo proveedor', [{ key: 'name', label: 'Nombre', required: true }, { key: 'contact', label: 'Contacto' }, { key: 'phone', label: 'Teléfono' }, { key: 'email', label: 'Correo' }, { key: 'notes', label: 'Notas (días de entrega…)', type: 'textarea' }], s || {});
    if (!v) return;
    if (s) Object.assign(s, v); else Store.db.suppliers.push({ id: uid('sp'), ...v });
    Store.save(); App.render();
  },
};

/* ---------- Personal: checador y propinas ---------- */
const Personal = {
  from: null, to: null,
  openShiftOf(userId) { return Store.db.attendance.find((a) => a.userId === userId && !a.out); },
  clock(u) {
    const open = Personal.openShiftOf(u.id);
    if (open) { open.out = nowISO(); UI.toast(`${u.name}: salida ${fmtTime(open.out)} (${Personal.hours(open).toFixed(2)} h)`); }
    else { Store.db.attendance.push({ id: uid('as'), userId: u.id, in: nowISO(), out: null }); UI.toast(`${u.name}: entrada ${fmtTime(nowISO())}`); }
    Store.save();
  },
  hours(a) { return ((a.out ? new Date(a.out) : new Date()) - new Date(a.in)) / 3600000; },
  clockDialog() {
    const pad = UI.pinPad((pin) => {
      const u = Store.db.users.find((x) => x.active && x.pin === pin);
      if (!u) return false;
      Personal.clock(u); m.close(); return true;
    }, { title: 'PIN para checar entrada o salida' });
    const m = UI.modal({ title: 'Checador', body: pad, onClose: () => document.removeEventListener('keydown', pad.handleKey) });
    document.addEventListener('keydown', pad.handleKey);
  },
  render(main) {
    Personal.from = Personal.from || todayStr(new Date(Date.now() - 6 * 86400000)); Personal.to = Personal.to || todayStr();
    const inR = (iso) => { const d = todayStr(new Date(iso)); return d >= Personal.from && d <= Personal.to; };
    const recs = Store.db.attendance.filter((a) => inR(a.in));
    const tips = {}; Store.db.orders.filter((o) => o.status === 'pagada' && inR(o.closedAt)).forEach((o) => { tips[o.waiterId] = (tips[o.waiterId] || 0) + Calc.tips(o); });
    const users = Store.db.users.filter((u) => u.active);
    main.innerHTML = `<div class="topbar"><h2>Personal</h2><label class="inline-lbl">Del <input type="date" id="pf" value="${Personal.from}"></label><label class="inline-lbl">al <input type="date" id="pt" value="${Personal.to}"></label><div class="spacer"></div><button class="btn primary" id="pclock">${Icon('reloj')} Checar entrada / salida</button></div>
      <div class="kpis">${users.map((u) => { const open = Personal.openShiftOf(u.id); const h = recs.filter((a) => a.userId === u.id).reduce((s, a) => s + Personal.hours(a), 0); return `<div class="kpi"><span>${esc(u.name)} · ${ROLES[u.role]}</span><b>${h.toFixed(1)} h</b><small class="${open ? 'pos' : ''}">${open ? 'Trabajando desde ' + fmtTime(open.in) : 'Fuera'}${tips[u.id] ? ' · Propinas ' + money(tips[u.id]) : ''}</small></div>`; }).join('')}</div>
      <table class="tbl"><tr><th>Empleado</th><th>Entrada</th><th>Salida</th><th class="r">Horas</th></tr>${recs.slice().reverse().map((a) => `<tr><td>${esc(Store.byId('users', a.userId)?.name || '?')}</td><td>${fmtDateTime(a.in)}</td><td>${a.out ? fmtDateTime(a.out) : '<span class="st listo">En turno</span>'}</td><td class="r">${Personal.hours(a).toFixed(2)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Sin registros en el periodo.</td></tr>'}</table>`;
    $('#pf', main).addEventListener('change', (e) => { Personal.from = e.target.value; App.render(); });
    $('#pt', main).addEventListener('change', (e) => { Personal.to = e.target.value; App.render(); });
    $('#pclock', main).addEventListener('click', () => Personal.clockDialog());
  },
};

/* ---------- Pedidos desde la mesa (QR) y panel del plano ---------- */
const Plus = {
  pendingRequests() { return (Store.db.qrRequests || []).filter((r) => r.status === 'nuevo'); },
  floorPanelHTML() {
    const reqs = Plus.pendingRequests(), up = Reservas.upcoming(), wait = (Store.db.waitlist || []).filter((w) => w.status === 'esperando');
    if (!reqs.length && !up.length && !wait.length) return '';
    const kind = { pedido: 'Pedido desde la mesa', mesero: 'Llama al mesero', cuenta: 'Pide la cuenta' };
    return `<div class="alerts">
      ${reqs.map((r) => `<div class="alert ${r.kind}">${Icon('campana')}<div><b>Mesa ${esc(Store.byId('tables', r.tableId)?.name || '?')} · ${kind[r.kind]}</b><small>${minutesSince(r.at)} min${r.name ? ' · ' + esc(r.name) : ''}</small>
        ${r.items?.length ? `<small>${r.items.map((i) => `${i.qty}× ${esc(i.name)}${i.mods?.length ? ` (${i.mods.map((m) => esc(modName(m))).join(', ')})` : ''}`).join(' · ')}</small>` : ''}</div>
        <div class="row gap">${r.kind === 'pedido' ? `<button class="btn sm success" data-qa="${r.id}">Aceptar y enviar</button><button class="btn sm danger" data-qx="${r.id}">Rechazar</button>` : `<button class="btn sm success" data-qd="${r.id}">Atendido</button>`}</div></div>`).join('')}
      ${up.length ? `<div class="alert info">${Icon('reservas')}<div><b>Próximas reservaciones</b><small>${up.map((r) => `${esc(r.time)} ${esc(r.name)} (${r.people})${r.tableId ? ' → ' + esc(Store.byId('tables', r.tableId)?.name || '') : ''}`).join(' · ')}</small></div><button class="btn sm" data-go="reservas">Ver</button></div>` : ''}
      ${wait.length ? `<div class="alert info">${Icon('reloj')}<div><b>${wait.length} grupo(s) en lista de espera</b><small>${wait.map((w) => `${esc(w.name)} (${w.people}) · ${minutesSince(w.at)} min`).join(' · ')}</small></div><button class="btn sm" data-go="reservas">Sentar</button></div>` : ''}
    </div>`;
  },
  bindFloorPanel(main) {
    // Marca en el plano las mesas con solicitudes y las reservadas pronto.
    Plus.pendingRequests().forEach((r) => { const el = $(`.table[data-id="${r.tableId}"]`, main); if (el) { el.classList.add('call'); el.insertAdjacentHTML('beforeend', `<i class="bell">${Icon('campana')}</i>`); } });
    Reservas.upcoming().forEach((r) => { const el = r.tableId && $(`.table.free[data-id="${r.tableId}"]`, main); if (el) el.insertAdjacentHTML('beforeend', `<small class="rtag">Reservada ${esc(r.time)}</small>`); });
    $$('[data-go]', main).forEach((b) => b.addEventListener('click', () => App.go(b.dataset.go)));
    $$('[data-qd]', main).forEach((b) => b.addEventListener('click', () => { const r = Store.byId('qrRequests', b.dataset.qd); r.status = 'atendido'; r.doneAt = nowISO(); r.by = App.user.id; Store.save(); App.render(); }));
    $$('[data-qx]', main).forEach((b) => b.addEventListener('click', () => { const r = Store.byId('qrRequests', b.dataset.qx); r.status = 'rechazado'; r.doneAt = nowISO(); r.by = App.user.id; Store.save(); App.render(); }));
    $$('[data-qa]', main).forEach((b) => b.addEventListener('click', () => Plus.acceptRequest(Store.byId('qrRequests', b.dataset.qa))));
  },
  acceptRequest(r) {
    let o = POS.openOrdersFor(r.tableId)[0];
    if (!o) o = POS.newOrder('mesa', { tableId: r.tableId, guests: 1 });
    r.items.forEach((it) => {
      const p = Store.byId('products', it.productId); if (!p) return;
      const course = Store.db.config.courses ? (Store.byId('categories', p.catId)?.course ?? 2) : 0;
      o.items.push({ id: uid('l'), productId: p.id, name: p.name, price: p.price, qty: it.qty, mods: it.mods || [], notes: it.notes || '', sent: false, kds: null, cancelled: false, seat: null, course, promo: Promo.match(p), disc: 0, courtesy: false, source: 'qr' });
    });
    r.status = 'aceptado'; r.doneAt = nowISO(); r.by = App.user.id; r.orderId = o.id;
    Store.audit(App.user.id, 'pedido_qr', `Mesa ${Store.byId('tables', r.tableId)?.name}: ${r.items.length} productos`);
    POS.send(o);
  },
  /* Hoja imprimible con un QR por mesa (requiere el servidor y conexión para generar las imágenes). */
  async qrSheet() {
    if (!Sync.enabled) return UI.toast('El menú QR necesita el servidor del local o la nube', 'err');
    if (Sync.mode === 'nube' && !/^https:$/.test(location.protocol)) return UI.toast('Para el menú QR en la nube abre Supremesa desde su dirección web (https)', 'err');
    const base = (Sync.mode === 'servidor' && Sync.info?.urls?.[0] && location.hostname === 'localhost' ? Sync.info.urls[0] : location.origin) + location.pathname.replace(/index\.html$/, '');
    const extra = Sync.mode === 'nube' ? `&l=${encodeURIComponent(Cloud.cfg.publico)}&n=${b64u.enc({ u: Cloud.cfg.url, k: Cloud.cfg.key })}` : '';
    const links = Store.db.tables.map((t) => ({ t, url: `${base}menu.html?mesa=${encodeURIComponent(t.id)}${extra}` }));
    const m = UI.modal({ title: 'Códigos QR por mesa', wide: true, body: `<p class="muted">Pega cada código en su mesa. Los clientes ven el menú, piden, llaman al mesero o piden la cuenta desde su celular.</p><div class="qrgrid">${links.map(({ t, url }) => `<figure><div class="qr" data-url="${esc(url)}"></div><figcaption><b>Mesa ${esc(t.name)}</b><small>${esc(url)}</small></figcaption></figure>`).join('')}</div>`, actions: [{ label: 'Cerrar' }, { label: 'Imprimir', kind: 'primary', onClick: (w) => { UI.printHTML(`<div class="qrprint">${$('.qrgrid', w).innerHTML}</div>`); return false; } }] });
    try {
      if (!(await Cloud.loadQR())) throw new Error();
      $$('.qr', m.el).forEach((el) => Cloud.drawQR(el, el.dataset.url, 170));
    } catch { UI.toast('No se pudieron dibujar los QR: usa las direcciones de texto', 'err'); }
  },
};

/* ---------- Visor para el cliente (segunda pantalla) ---------- */
const Visor = {
  ch: typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('supremesa-visor') : null,
  open() { try { window.open(location.pathname + '#visor', 'supremesa-visor', 'width=1000,height=640'); } catch { UI.toast('Este navegador no permite abrir otra ventana', 'err'); } },
  publish(o) {
    if (!Visor.ch) return;
    const c = Store.db.config;
    Visor.ch.postMessage(o ? { name: c.businessName, label: POS.tableLabel(o), items: o.items.filter((i) => !i.cancelled).map((i) => ({ q: i.qty, n: i.name, m: (i.mods || []).map((m) => m.name).join(', '), t: Calc.lineTotal(i), promo: i.promo?.name || (i.courtesy ? 'Cortesía' : '') })), saved: Calc.promoSavings(o) + Calc.discountAmount(o), total: Calc.grandTotal(o), paid: Calc.paid(o) } : { name: c.businessName, idle: true });
  },
  render() {
    document.body.classList.add('visor-mode');
    const root = $('#app');
    const draw = (d) => {
      if (!d || d.idle) { root.innerHTML = `<div class="visor idle"><div class="logo">${LOGO_SVG}</div><h1>${esc(d?.name || 'Bienvenido')}</h1><p>Gracias por su visita</p></div>`; return; }
      root.innerHTML = `<div class="visor"><header><h1>${esc(d.name)}</h1><span>${esc(d.label)}</span></header>
        <div class="vlines">${d.items.map((i) => `<div><span>${i.q}× ${esc(i.n)}${i.m ? `<small>${esc(i.m)}</small>` : ''}${i.promo ? `<em>${esc(i.promo)}</em>` : ''}</span><b>${money(i.t)}</b></div>`).join('')}</div>
        <footer>${d.saved ? `<div class="saved">Usted ahorra ${money(d.saved)}</div>` : ''}<div class="vt"><span>Total</span><b>${money(d.total)}</b></div></footer></div>`;
    };
    draw(null);
    Visor.ch?.addEventListener('message', (e) => draw(e.data));
  },
};

/* ---------- Inicio: tablero en vivo con comparación ---------- */
const Home = {
  render(main) {
    const now = new Date(), today = todayStr(now), lw = new Date(now.getTime() - 7 * 86400000), lwDay = todayStr(lw);
    const hourNow = now.getHours();
    const paidOn = (day) => Store.db.orders.filter((o) => o.status === 'pagada' && todayStr(new Date(o.closedAt)) === day);
    const min = hourNow * 60 + now.getMinutes();
    const T = paidOn(today), L = paidOn(lwDay).filter((o) => { const d = new Date(o.closedAt); return d.getHours() * 60 + d.getMinutes() <= min; });
    const sum = (arr) => arr.reduce((s, o) => s + Calc.grandTotal(o), 0);
    const guests = (arr) => arr.reduce((s, o) => s + (o.type === 'mesa' ? o.guests : 1), 0);
    const delta = (a, b) => b && T.length ? Math.round(((a - b) / b) * 100) : null;
    const chip = (d) => d === null ? `<small class="muted">${T.length ? 'Sin comparación aún' : 'Aún sin ventas hoy'}</small>` : `<small class="${d >= 0 ? 'pos' : 'neg'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(d)}% vs. ${lw.toLocaleDateString('es-MX', { weekday: 'long' })} pasado</small>`;
    const sT = sum(T), sL = sum(L);
    const open = Store.db.orders.filter((o) => o.status === 'abierta');
    const occupied = Store.db.tables.filter((t) => POS.openOrdersFor(t.id).length).length;
    const kitchen = open.reduce((n, o) => n + o.items.filter((i) => i.sent && !i.cancelled && (i.kds === 'pendiente' || i.kds === 'preparando')).length, 0);
    const byH = (arr) => { const h = Array(24).fill(0); arr.forEach((o) => { h[new Date(o.closedAt).getHours()] += Calc.grandTotal(o); }); return h; };
    const hT = byH(T), hL = byH(paidOn(lwDay));
    const hrs = []; for (let h = 8; h <= 23; h++) hrs.push(h);
    const maxH = Math.max(1, ...hrs.map((h) => Math.max(hT[h], hL[h])));
    const top = {}; T.forEach((o) => o.items.filter((i) => !i.cancelled).forEach((i) => { top[i.name] = (top[i.name] || 0) + i.qty; }));
    const topList = Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const alerts = Home.alerts(open);
    const peak = hT.indexOf(Math.max(...hT));
    const insights = [];
    if (sL && sT) insights.push(`Vas ${sT >= sL ? 'arriba' : 'abajo'} ${Math.abs(delta(sT, sL))}% respecto a la misma hora de la semana pasada.`);
    if (Math.max(...hT) > 0) insights.push(`Hora más fuerte de hoy: ${peak}:00 h con ${money(hT[peak])}.`);
    if (topList[0]) insights.push(`Lo más pedido hoy: ${topList[0][0]} (${topList[0][1]}).`);
    const slow = Reports.prepTimes(lwDay, today)[0];
    if (slow && slow[1].avg >= 15) insights.push(`Platillo más lento esta semana: ${slow[0]}, ${Math.round(slow[1].avg)} min en promedio.`);
    main.innerHTML = `<div class="topbar"><h2>Hola, ${esc(App.user.name.split(' ')[0])}</h2><span class="pill">${now.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })}</span><div class="spacer"></div>
      <button class="btn" data-go="mesas">Ir a mesas</button><button class="btn primary" id="hnew">+ Para llevar</button></div>
      ${Primeros.html()}
      <div class="hero"><div><span>Venta de hoy</span><b>${money(sT)}</b>${chip(delta(sT, sL))}</div>
        <div><span>Cuentas</span><b>${T.length}</b>${chip(delta(T.length, L.length))}</div>
        <div><span>Ticket promedio</span><b>${money(T.length ? sT / T.length : 0)}</b>${chip(delta(T.length ? sT / T.length : 0, L.length ? sL / L.length : 0))}</div>
        <div><span>Comensales</span><b>${guests(T)}</b>${chip(delta(guests(T), guests(L)))}</div></div>
      <div class="kpis">
        <div class="kpi"><span>Mesas ocupadas</span><b>${occupied} / ${Store.db.tables.length}</b></div>
        <div class="kpi"><span>Cuentas abiertas</span><b>${open.length} · ${money(sum(open))}</b></div>
        <div class="kpi"><span>En cocina</span><b>${kitchen} platillos</b></div>
        <div class="kpi"><span>Preparación promedio</span><b>${KDS.avgPrep()} min</b></div>
      </div>
      <div class="two">
        <div class="panel"><h3>Venta por hora: hoy contra la semana pasada</h3><div class="bars2">${hrs.map((h) => `<div class="b2" title="${h}:00 · hoy ${money(hT[h])} · semana pasada ${money(hL[h])}"><div><i class="prev" style="height:${(hL[h] / maxH) * 100}%"></i><i style="height:${(hT[h] / maxH) * 100}%"></i></div><small>${h}</small></div>`).join('')}</div>
          <p class="legend2"><span><i class="sw now"></i>Hoy</span><span><i class="sw prev"></i>Mismo día, semana pasada</span></p></div>
        <div class="panel"><h3>Pendientes y alertas</h3>${alerts.length ? `<ul class="alist">${alerts.map((a) => `<li class="${a.k}"><span>${a.t}</span>${a.go ? `<button class="btn sm" data-go="${a.go}">Ver</button>` : ''}</li>`).join('')}</ul>` : '<p class="empty">Todo en orden.</p>'}</div>
        <div class="panel"><h3>Lectura rápida</h3>${insights.length ? `<ul class="insights">${insights.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p class="empty">Las lecturas aparecen en cuanto haya ventas.</p>'}</div>
        <div class="panel"><h3>Lo más vendido hoy</h3>${topList.length ? `<div class="hbars">${topList.map(([n, q]) => `<div><span>${esc(n)}</span><i style="width:${(q / topList[0][1]) * 100}%"></i><b>${q}</b></div>`).join('')}</div>` : '<p class="empty">Sin ventas todavía.</p>'}</div>
      </div>`;
    $$('[data-go]', main).forEach((b) => b.addEventListener('click', () => App.go(b.dataset.go)));
    Primeros.bind(main);
    $('#hnew', main).addEventListener('click', () => { App.go('llevar'); setTimeout(() => $('#new-llevar')?.click(), 50); });
  },
  alerts(open) {
    const a = [], c = Store.db.config;
    // En un solo equipo el respaldo es la única copia: recordarlo cada semana.
    if (Sync.mode === 'local' && !c.demo && App.user.role === 'admin' && Store.db.orders.length && Date.now() - new Date(c.respaldoAt || c.primeros?.at || Store.db.orders[0].openedAt) > 7 * 864e5) a.push({ k: 'warn', t: 'Descarga un respaldo: todo vive solo en este equipo.', go: 'config' });
    if (!App.currentShift()) a.push({ k: 'warn', t: 'La caja está cerrada.', go: 'caja' });
    Plus.pendingRequests().forEach((r) => a.push({ k: 'bad', t: `Mesa ${esc(Store.byId('tables', r.tableId)?.name || '')}: ${{ pedido: 'pedido desde QR', mesero: 'llama al mesero', cuenta: 'pide la cuenta' }[r.kind]}`, go: 'mesas' }));
    Reservas.upcoming(60).forEach((r) => a.push({ k: 'info', t: `Reservación ${esc(r.time)}: ${esc(r.name)} (${r.people})`, go: 'reservas' }));
    open.filter((o) => minutesSince(o.openedAt) > 90).forEach((o) => a.push({ k: 'warn', t: `${esc(POS.tableLabel(o))} lleva ${minutesSince(o.openedAt)} min abierta`, go: o.type === 'mesa' ? 'mesas' : 'llevar' }));
    const low = Store.db.insumos.filter((i) => i.stock <= i.min);
    if (low.length) a.push({ k: 'warn', t: `${low.length} insumo(s) en mínimo: ${low.slice(0, 3).map((i) => esc(i.name)).join(', ')}${low.length > 3 ? '…' : ''}`, go: App.user.role === 'admin' ? 'compras' : null });
    const sold = Store.db.products.filter((p) => p.active && p.limit === 0);
    if (sold.length) a.push({ k: 'info', t: `Agotados: ${sold.map((p) => esc(p.name)).join(', ')}` });
    const inv = Store.db.orders.filter((o) => o.invoice && !o.invoiced && o.status === 'pagada').length;
    if (inv) a.push({ k: 'info', t: `${inv} ticket(s) por facturar`, go: 'reportes' });
    return a;
  },
};

/* ---------- Buscador rápido (Ctrl+K) ---------- */
const Palette = {
  open() {
    if (!App.user || $('.palette')) return;
    const items = [];
    VIEWS.filter((v) => App.can(v.roles)).forEach((v) => items.push({ t: `Ir a ${v.label}`, k: 'Sección', run: () => App.go(v.id) }));
    if (App.can(['admin', 'cajero', 'mesero'])) {
      Store.db.tables.forEach((t) => items.push({ t: `Mesa ${t.name}`, k: POS.openOrdersFor(t.id).length ? 'Ocupada' : 'Libre', run: () => { App.go('mesas'); POS.onTable(t); } }));
      items.push({ t: 'Nuevo pedido para llevar', k: 'Acción', run: () => { App.go('llevar'); setTimeout(() => $('#new-llevar')?.click(), 50); } });
      if (POS.activeOrderId) Store.db.products.filter((p) => p.active).forEach((p) => items.push({ t: `Agregar ${p.name}`, k: money(p.price), run: () => POS.addProduct(p) }));
    }
    items.push({ t: 'Checar entrada / salida', k: 'Personal', run: () => Personal.clockDialog() });
    items.push({ t: 'Cambiar apariencia (tema y color)', k: 'Equipo', run: () => Theme.dialog() });
    const m = UI.modal({ title: 'Buscar', body: `<input class="inline full" id="pq" placeholder="Escribe: mesa 5, reportes, cerveza…" autocomplete="off"><div class="list palette" id="pl"></div>` });
    let sel = 0, shown = [];
    const draw = () => {
      const q = $('#pq', m.el).value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      shown = items.filter((i) => i.t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q)).slice(0, 12);
      sel = Math.min(sel, Math.max(0, shown.length - 1));
      $('#pl', m.el).innerHTML = shown.map((i, k) => `<button class="list-item ${k === sel ? 'on' : ''}" data-k="${k}"><b>${esc(i.t)}</b><span>${esc(i.k)}</span></button>`).join('') || '<p class="empty">Sin resultados</p>';
      $$('[data-k]', m.el).forEach((b) => b.addEventListener('click', () => { m.close(); shown[b.dataset.k].run(); }));
    };
    $('#pq', m.el).addEventListener('input', () => { sel = 0; draw(); });
    $('#pq', m.el).addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { sel = Math.min(shown.length - 1, sel + 1); draw(); e.preventDefault(); }
      if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
      if (e.key === 'Enter' && shown[sel]) { m.close(); shown[sel].run(); }
    });
    draw();
  },
};
document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); Palette.open(); } });

App.register('inicio', (m) => Home.render(m));
App.register('clientes', (m) => Customers.render(m));
App.register('reservas', (m) => Reservas.render(m));
App.register('compras', (m) => Compras.render(m));
App.register('personal', (m) => Personal.render(m));
