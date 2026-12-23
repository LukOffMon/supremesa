/* Supremesa POS — mesas, comandas, cobro, para llevar y domicilio */
'use strict';

const POS = {
  activeOrderId: null,
  originView: 'mesas',
  area: null,
  editLayout: false,
  catFilter: null,
  search: '',
  selLine: null,
  mobileTab: 'menu',

  /* ---------- Órdenes ---------- */
  newOrder(type, extra = {}) {
    const o = {
      id: uid('o'), folio: Store.nextFolio(), type, status: 'abierta',
      tableId: null, guests: 1, waiterId: App.user.id, items: [], discount: null, payments: [],
      openedAt: nowISO(), closedAt: null, customer: null, deliveryFee: 0, deliveryStatus: null, driver: '',
      precuentaAt: null, notes: '', ...extra,
    };
    Store.db.orders.push(o);
    Store.audit(App.user.id, 'abrir_cuenta', `Folio ${o.folio} (${type})`);
    Store.save();
    return o;
  },
  order() { return Store.db.orders.find((o) => o.id === this.activeOrderId); },
  /* Lo más vendido en los últimos 14 días (se recalcula cada 10 min). */
  topSellers() {
    const now = Date.now();
    if (POS._top && now - POS._top.at < 600000 && POS._top.n === Store.db.orders.length) return POS._top.ids;
    const since = new Date(now - 14 * 864e5).toISOString(), cnt = {};
    for (const o of Store.db.orders) if (o.status === 'pagada' && o.closedAt >= since) for (const i of o.items) if (!i.cancelled) cnt[i.productId] = (cnt[i.productId] || 0) + i.qty;
    const ids = Object.keys(cnt).filter((id) => Store.byId('products', id)?.active).sort((a, b) => cnt[b] - cnt[a]).slice(0, 12);
    POS._top = { at: now, n: Store.db.orders.length, ids };
    return ids;
  },
  match(p, q) {
    const n = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const qq = n(q); return n(p.name).includes(qq) || n(Store.byId('categories', p.catId)?.name).includes(qq);
  },
  openOrdersFor(tableId) { return Store.db.orders.filter((o) => o.status === 'abierta' && o.tableId === tableId); },
  tableLabel(o) {
    if (o.type === 'mesa') { const t = Store.byId('tables', o.tableId); return 'Mesa ' + (t ? t.name : '?'); }
    return (o.type === 'llevar' ? 'Para llevar' : 'Domicilio') + (o.customer?.name ? ' · ' + o.customer.name : '');
  },
  openEditor(order, origin) {
    this.activeOrderId = order.id;
    this.originView = origin || App.view;
    this.selLine = null; this.search = ''; this.catFilter = undefined; this.mobileTab = order.items.length ? 'cuenta' : 'menu';
    if (App.view !== this.originView) App.go(this.originView); else App.render();
  },
  closeEditor() { this.activeOrderId = null; this.selLine = null; App.render(); },

  /* ---------- Vista de mesas ---------- */
  renderMesas(main) {
    if (POS.activeOrderId && POS.order()?.type === 'mesa') return POS.renderEditor(main);
    POS.activeOrderId = null;
    const db = Store.db;
    if (!POS.area || !db.areas.some((a) => a.id === POS.area)) POS.area = db.areas[0]?.id;
    const mine = POS.onlyMine && App.user.role === 'mesero';
    const tables = db.tables.filter((t) => t.areaId === POS.area && (!mine || POS.openOrdersFor(t.id).some((o) => o.waiterId === App.user.id)));
    const occupied = db.tables.filter((t) => POS.openOrdersFor(t.id).length).length;
    main.innerHTML = `<div class="topbar"><h2>Mesas</h2>
        <div class="tabs">${db.areas.map((a) => `<button class="tab ${a.id === POS.area ? 'on' : ''}" data-area="${a.id}">${esc(a.name)}</button>`).join('')}</div>
        <div class="spacer"></div>
        <span class="pill">${occupied}/${db.tables.length} ocupadas</span>
        ${App.user.role === 'mesero' ? `<button class="btn ${POS.onlyMine ? 'primary' : 'ghost'}" id="mine">Mis mesas</button>` : ''}
        ${App.user.role === 'admin' ? `<button class="btn ${POS.editLayout ? 'primary' : 'ghost'}" id="edit-layout">${POS.editLayout ? 'Terminar edición' : 'Editar plano'}</button>` : ''}
      </div>
      ${POS.editLayout ? `<div class="editbar"><button class="btn sm" id="add-table">+ Mesa</button><button class="btn sm" id="add-area">+ Área</button><button class="btn sm" id="ren-area">Renombrar área</button><button class="btn sm danger" id="del-area">Eliminar área</button><span class="muted">Arrastra las mesas para acomodarlas. Doble clic para editar.</span></div>` : ''}
      ${Plus.floorPanelHTML()}
      <div class="legend"><span><i class="dot free"></i>Libre</span><span><i class="dot busy"></i>Ocupada</span><span><i class="dot bill"></i>Precuenta</span><span><i class="dot ready"></i>Platillos listos</span></div>
      <div class="floor ${POS.editLayout ? 'editing' : ''}" id="floor">${tables.map((t) => POS.tableTile(t)).join('') || `<p class="empty">Sin mesas en esta área.${App.user.role === 'admin' ? ' Agrégalas con «Editar plano».' : ''}</p>`}</div>`;

    $$('[data-area]', main).forEach((b) => b.addEventListener('click', () => { POS.area = b.dataset.area; App.render(); }));
    $('#edit-layout', main)?.addEventListener('click', () => { POS.editLayout = !POS.editLayout; App.render(); });
    $('#mine', main)?.addEventListener('click', () => { POS.onlyMine = !POS.onlyMine; App.render(); });
    if (POS.editLayout) POS.bindLayoutEditor(main);
    else $$('.table', main).forEach((el) => { el.addEventListener('click', () => POS.onTable(Store.byId('tables', el.dataset.id))); el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } }); });
    Plus.bindFloorPanel(main);
  },

  tableTile(t) {
    const orders = POS.openOrdersFor(t.id);
    let cls = 'free', info = '<small>Libre</small>';
    if (orders.length) {
      const o = orders[0];
      const total = orders.reduce((s, x) => s + Calc.grandTotal(x), 0);
      const ready = orders.some((x) => x.items.some((i) => i.sent && !i.cancelled && i.kds === 'listo'));
      cls = ready ? 'ready' : orders.some((x) => x.precuentaAt) ? 'bill' : 'busy';
      const w = Store.byId('users', o.waiterId);
      info = `<small>${money(total)}</small><small>${minutesSince(o.openedAt)} min · ${esc((w?.name || '').split(' ')[0])}</small>${orders.length > 1 ? `<small>${orders.length} cuentas</small>` : ''}`;
    }
    const guests = orders.reduce((n, o) => n + (o.guests || 1), 0);
    return `<div class="table ${t.shape} ${cls}" data-id="${t.id}" role="button" tabindex="0" aria-label="Mesa ${esc(t.name)}, ${{ free: 'libre', busy: 'ocupada', bill: 'con precuenta', ready: 'con platillos listos' }[cls]}" style="left:${t.x}px;top:${t.y}px">${POS.tableSVG(t, guests)}<b>${esc(t.name)}</b>${info}</div>`;
  },
  /* La mesa vista desde arriba con sus sillas, como en el logo. Las sillas llenas son los comensales. */
  tableSVG(t, guests) {
    const n = Math.max(1, Math.min(12, Number(t.seats) || 4)), on = (i) => (i < guests ? ' on' : '');
    let s = '';
    if (t.shape === 'rect') {
      const ends = n >= 6 ? 2 : 0, side = n - ends, up = Math.ceil(side / 2), down = side - up;
      const row = (k, y, from) => { const w = 92 / Math.max(k, 1), l = Math.min(24, w - 10); return Array.from({ length: k }, (_, i) => { const c = 14 + w * (i + .5); return `<path class="silla${on(from + i)}" d="M${c - l / 2} ${y}h${l}"/>`; }).join(''); };
      s = row(up, 9, 0) + row(down, 107, up) + (ends ? `<path class="silla${on(side)}" d="M5 47v22"/><path class="silla${on(side + 1)}" d="M115 47v22"/>` : '');
      return `<svg viewBox="0 0 120 116" aria-hidden="true">${s}<rect class="tapa" x="14" y="19" width="92" height="78" rx="14"/></svg>`;
    }
    const arc = Math.min(.62, 3.6 / n), p = (a) => `${(60 + 53 * Math.cos(a)).toFixed(1)} ${(58 + 53 * Math.sin(a)).toFixed(1)}`;
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + Math.PI / n + (i * 2 * Math.PI) / n; s += `<path class="silla${on(i)}" d="M${p(a - arc / 2)}A53 53 0 0 1 ${p(a + arc / 2)}"/>`; }
    return `<svg viewBox="0 0 120 116" aria-hidden="true">${s}<circle class="tapa" cx="60" cy="58" r="43"/></svg>`;
  },

  bindLayoutEditor(main) {
    const floor = $('#floor', main);
    $$('.table', floor).forEach((el) => {
      el.addEventListener('pointerdown', (e) => {
        const t = Store.byId('tables', el.dataset.id);
        const sx = e.clientX, sy = e.clientY, ox = t.x, oy = t.y;
        el.setPointerCapture(e.pointerId);
        const move = (ev) => { t.x = Math.max(0, Math.round((ox + ev.clientX - sx) / 10) * 10); t.y = Math.max(0, Math.round((oy + ev.clientY - sy) / 10) * 10); el.style.left = t.x + 'px'; el.style.top = t.y + 'px'; };
        const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); Store.save(false); };
        el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
      });
      el.addEventListener('dblclick', () => POS.editTable(Store.byId('tables', el.dataset.id)));
    });
    $('#add-table', main).addEventListener('click', () => POS.editTable(null));
    $('#add-area', main).addEventListener('click', async () => {
      const n = await UI.prompt('Nueva área', 'Nombre del área'); if (!n) return;
      const a = { id: uid('a'), name: n }; Store.db.areas.push(a); POS.area = a.id; Store.save(); App.render();
    });
    $('#ren-area', main).addEventListener('click', async () => {
      const a = Store.byId('areas', POS.area); const n = await UI.prompt('Renombrar área', 'Nombre', a.name); if (!n) return; a.name = n; Store.save(); App.render();
    });
    $('#del-area', main).addEventListener('click', async () => {
      if (Store.db.tables.some((t) => t.areaId === POS.area && POS.openOrdersFor(t.id).length)) return UI.toast('El área tiene mesas ocupadas', 'err');
      if (Store.db.areas.length < 2) return UI.toast('Debe existir al menos un área', 'err');
      if (!(await UI.confirm('Eliminar área', 'Se eliminarán también sus mesas.', 'Eliminar', 'danger'))) return;
      Store.db.tables = Store.db.tables.filter((t) => t.areaId !== POS.area);
      Store.db.areas = Store.db.areas.filter((a) => a.id !== POS.area); POS.area = null; Store.save(); App.render();
    });
  },

  async editTable(t) {
    const v = await UI.form(t ? 'Editar mesa' : 'Nueva mesa', [
      { key: 'name', label: 'Nombre / número', required: true },
      { key: 'seats', label: 'Lugares', type: 'number', default: 4 },
      { key: 'shape', label: 'Forma', type: 'select', options: [{ value: 'round', label: 'Redonda' }, { value: 'rect', label: 'Rectangular' }] },
      ...(t ? [{ key: 'delete', label: 'Eliminar esta mesa', type: 'checkbox' }] : []),
    ], t || {});
    if (!v) return;
    if (t && v.delete) {
      if (POS.openOrdersFor(t.id).length) return UI.toast('La mesa tiene una cuenta abierta', 'err');
      Store.db.tables = Store.db.tables.filter((x) => x.id !== t.id);
    } else if (t) Object.assign(t, { name: v.name, seats: v.seats, shape: v.shape });
    else Store.db.tables.push({ id: uid('t'), name: v.name, seats: v.seats, shape: v.shape, areaId: POS.area, x: 20, y: 20 });
    Store.save(); App.render();
  },

  async onTable(t) {
    const orders = POS.openOrdersFor(t.id);
    if (orders.length === 1) return POS.openEditor(orders[0], 'mesas');
    if (orders.length > 1) {
      const m = UI.modal({ title: `Mesa ${t.name}: elige la cuenta`, body: `<div class="list">${orders.map((o) => `<button class="list-item" data-o="${o.id}"><b>Folio ${o.folio}</b><span>${o.items.length} productos · ${money(Calc.grandTotal(o))}</span></button>`).join('')}</div>` });
      $$('[data-o]', m.el).forEach((b) => b.addEventListener('click', () => { m.close(); POS.openEditor(Store.byId('orders', b.dataset.o), 'mesas'); }));
      return;
    }
    let v = { guests: 1 };
    if (Store.db.config.askGuests !== false) { v = await POS.guestsDialog(t); if (!v) return; }
    const o = POS.newOrder('mesa', { tableId: t.id, guests: Math.max(1, v.guests || 1) });
    POS.openEditor(o, 'mesas');
  },

  /* Comensales con botones grandes 1–8 (un toque abre la mesa). */
  guestsDialog(t) {
    return new Promise((res) => {
      let out = null;
      const n = Math.max(8, Number(t.seats) || 4);
      const m = UI.modal({ title: `Abrir mesa ${t.name}`, body: `<p class="muted">¿Cuántas personas?</p><div class="gpad">${Array.from({ length: n }, (_, k) => `<button class="btn big" data-gn="${k + 1}">${k + 1}</button>`).join('')}</div>`, onClose: () => res(out), actions: [{ label: 'Cancelar' }] });
      $$('[data-gn]', m.el).forEach((b) => b.addEventListener('click', () => { out = { guests: Number(b.dataset.gn) }; m.close(); }));
    });
  },

  /* ---------- Editor de comanda ---------- */
  renderEditor(main) {
    const o = POS.order();
    if (!o || o.status !== 'abierta') { POS.activeOrderId = null; return App.render(); }
    const db = Store.db;
    const cats = db.categories;
    const q = POS.search.toLowerCase();
    const top = db.config.topSellers === false ? [] : POS.topSellers();
    if (POS.catFilter === undefined) POS.catFilter = top.length ? 'top' : null;
    const prods = q ? db.products.filter((p) => p.active && POS.match(p, q))
      : POS.catFilter === 'top' ? top.map((id) => Store.byId('products', id)).filter((p) => p?.active)
      : db.products.filter((p) => p.active && (!POS.catFilter || p.catId === POS.catFilter));
    const inOrder = {}; o.items.forEach((i) => { if (!i.cancelled) inOrder[i.productId] = (inOrder[i.productId] || 0) + i.qty; });
    const waiter = Store.byId('users', o.waiterId);
    const pending = o.items.filter((i) => !i.sent && !i.cancelled).length;
    const bd = Calc.breakdown(o);

    const units = o.items.filter((i) => !i.cancelled).reduce((n, i) => n + i.qty, 0);
    // Pantalla dividida en celular: la cuenta y el menú se desplazan por separado.
    const split = Split.phone() && Theme.get().phone !== 'tabs';
    const prevMenu = $('.menu-pane .products', main)?.scrollTop || 0;
    const prevLines = $('#lines', main)?.scrollTop || 0;
    const grew = POS.lastLines?.id === o.id && o.items.length > POS.lastLines.n;
    POS.lastLines = { id: o.id, n: o.items.length };
    main.classList.toggle('fit', split);
    main.innerHTML = `${split ? '' : `<div class="mtabs"><button class="${POS.mobileTab === 'menu' ? 'on' : ''}" data-mt="menu">Menú</button><button class="${POS.mobileTab === 'cuenta' ? 'on' : ''}" data-mt="cuenta">Cuenta · ${units} · ${money(bd.total)}${pending ? ` <em class="badge">${pending}</em>` : ''}</button></div>`}
      <div class="editor ${split ? 'vsplit' : 'show-' + POS.mobileTab}">
      <section class="catalog-pane">
        <div class="topbar vhead">
          <button class="btn ghost" id="back">← Volver</button>
          <h2>${esc(POS.tableLabel(o))}</h2>
          <span class="pill">Folio ${o.folio}</span>
          <span class="pill">${o.guests} pers.</span>
          <span class="pill hide-sm">${esc(waiter?.name || '')}</span>
          <span class="pill hide-sm">${minutesSince(o.openedAt)} min</span>
        </div>
        <div class="menu-pane pb">
        <div class="searchbar"><input id="psearch" placeholder="Buscar producto…" value="${esc(POS.search)}" autocomplete="off"></div>
        <div class="cats">
          ${top.length ? `<button class="cat ${POS.catFilter === 'top' ? 'on' : ''}" data-cat="top" style="--c:var(--accent)">★ Más pedidos</button>` : ''}
          <button class="cat ${!POS.catFilter ? 'on' : ''}" data-cat="">Todo</button>
          ${cats.map((c) => `<button class="cat ${POS.catFilter === c.id ? 'on' : ''}" data-cat="${c.id}" style="--c:${c.color}">${esc(c.name)}</button>`).join('')}
        </div>
        <div class="products">${prods.map((p) => {
          const c = Store.byId('categories', p.catId);
          const outOf = POS.outOfStock(p);
          const n = inOrder[p.id];
          return `<button class="prod ${outOf ? 'out' : ''} ${n ? 'has' : ''}" data-p="${p.id}" style="--c:${c?.color || '#64748b'}"><span>${esc(p.name)}</span><b>${money(p.price)}</b>${p.modGroups?.length ? '<i class="pm" aria-label="con opciones">⋯</i>' : ''}${n ? `<em class="pc">${n}</em>` : ''}${outOf ? '<em>Sin insumo</em>' : ''}</button>`;
        }).join('') || '<p class="empty">Sin resultados</p>'}</div>
        </div>
      </section>
      ${split ? Split.gripHTML(`<b>Cuenta</b> · ${units} art. · <b class="gt">${money(bd.total)}</b>${pending ? ` · <em class="badge">${pending} sin enviar</em>` : ''}`) : ''}
      <section class="ticket-pane pa">
        <div class="lines" id="lines">${o.items.length ? o.items.map((i) => POS.lineHTML(i)).join('') : '<p class="empty">Toca un producto para agregarlo.</p>'}</div>
        ${POS.selLine ? POS.lineToolsHTML() : ''}
        <div class="totals">
          <div><span>Subtotal</span><b>${money(Calc.subtotal(o))}</b></div>
          ${o.discount?.value ? `<div class="disc"><span>Descuento ${o.discount.type === '%' ? o.discount.value + '%' : ''} ${esc(o.discount.reason || '')}</span><b>-${money(Calc.discountAmount(o))}</b></div>` : ''}
          ${o.type === 'domicilio' ? `<div><span>Envío</span><b>${money(Calc.deliveryFee(o))}</b></div>` : ''}
          <div class="muted"><span>Base ${money(bd.base)} · IVA ${money(bd.iva)}</span></div>
          ${Calc.paid(o) ? `<div><span>Pagado</span><b>${money(Calc.paid(o))}</b></div>` : ''}
          <div class="grand"><span>Total</span><b>${money(bd.total)}</b></div>
        </div>
        <div class="actions">
          <button class="btn primary big" id="send" ${pending ? '' : 'disabled'}>Enviar a cocina ${pending ? `(${pending})` : ''}</button>
          <button class="btn success big" id="pay" ${App.isManager() ? '' : 'title="Solo caja puede cobrar"'}>Cobrar</button>
          <button class="btn" id="precuenta">Precuenta</button>
          <button class="btn" id="discount">Descuento</button>
          <button class="btn" id="split">Separar cuenta</button>
          ${o.items.some((i) => i.kds === 'retenido' && !i.cancelled) ? `<button class="btn warn span2" id="fire">Marchar ${Math.min(...o.items.filter((i) => i.kds === 'retenido' && !i.cancelled).map((i) => i.course))}º tiempo</button>` : ''}
          ${o.type === 'mesa' ? '<button class="btn" id="move">Cambiar mesa</button><button class="btn" id="guests">Comensales</button>' : ''}
          <button class="btn" id="customer">${o.customerId ? 'Cliente ✓' : 'Cliente'}</button>
          <button class="btn" id="waiter">Mesero</button>
          <button class="btn" id="visor">Pantalla cliente</button>
          <button class="btn danger" id="cancel">Cancelar cuenta</button>
        </div>
      </section>
      ${split ? `<div class="abar vfoot"><button class="btn primary big" data-proxy="send" ${pending ? '' : 'disabled'}>Enviar${pending ? ` (${pending})` : ''}</button><button class="btn success big" data-proxy="pay">Cobrar ${money(bd.total)}</button><button class="btn big" data-more aria-label="Más acciones">Más</button></div><div class="more-back" data-more></div>` : ''}</div>`;

    $('#back', main).addEventListener('click', () => POS.closeEditor());
    if (split) {
      const ed = $('.editor', main);
      Split.bind(ed, 'comanda');
      if (!o.items.length) Split.size(ed, ed.classList.contains('swap') ? 76 : 24);
      $('.menu-pane .products', main).scrollTop = prevMenu;
      const ln = $('#lines', main);
      if (grew) { ln.scrollTop = ln.scrollHeight; ln.lastElementChild?.classList.add('flash'); } else ln.scrollTop = prevLines;
      $$('[data-proxy]', main).forEach((b) => b.addEventListener('click', () => $('#' + b.dataset.proxy, main)?.click()));
      $$('[data-more]', main).forEach((b) => b.addEventListener('click', () => ed.classList.toggle('more')));
    }
    $$('[data-mt]', main).forEach((b) => b.addEventListener('click', () => { POS.mobileTab = b.dataset.mt; App.render(); main.scrollTop = 0; }));
    const s = $('#psearch', main);
    s.addEventListener('input', () => { POS.search = s.value; const pos = s.selectionStart; App.render(); const n = $('#psearch'); n.focus(); n.setSelectionRange(pos, pos); });
    s.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const first = $('.prod'); if (first) first.click(); } });
    $$('[data-cat]', main).forEach((b) => b.addEventListener('click', () => { POS.catFilter = b.dataset.cat || null; POS.search = ''; App.render(); $('.menu-pane .products')?.scrollTo(0, 0); }));
    $$('[data-p]', main).forEach((b) => {
      let t = null, long = false;
      b.addEventListener('pointerdown', () => { long = false; t = setTimeout(() => { long = true; navigator.vibrate?.(15); POS.addProduct(Store.byId('products', b.dataset.p), { ask: true }); }, 480); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, () => clearTimeout(t)));
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      b.addEventListener('click', () => { if (long) return; POS.addProduct(Store.byId('products', b.dataset.p)); });
    });
    $$('[data-line]', main).forEach((b) => b.addEventListener('click', (e) => {
      const qb = e.target.closest('[data-lq]');
      if (qb) {
        const i = o.items.find((x) => x.id === b.dataset.line); if (!i || i.sent) return;
        i.qty += Number(qb.dataset.lq);
        if (i.qty <= 0) o.items = o.items.filter((x) => x !== i);
        Store.save(); App.render(); return;
      }
      POS.selLine = POS.selLine === b.dataset.line ? null : b.dataset.line; App.render();
    }));
    POS.bindLineTools(main);
    $('#send', main).addEventListener('click', () => POS.send(o));
    $('#pay', main).addEventListener('click', () => POS.pay(o));
    $('#precuenta', main).addEventListener('click', () => POS.precuenta(o));
    $('#discount', main).addEventListener('click', () => POS.discount(o));
    $('#split', main).addEventListener('click', () => POS.split(o));
    $('#move', main)?.addEventListener('click', () => POS.moveTable(o));
    $('#guests', main)?.addEventListener('click', async () => { const v = await UI.prompt('Comensales', 'Número de personas', o.guests, 'number'); if (v) { o.guests = Math.max(1, Number(v)); Store.save(); App.render(); } });
    $('#customer', main)?.addEventListener('click', () => POS.editCustomer(o));
    $('#waiter', main).addEventListener('click', () => POS.changeWaiter(o));
    $('#fire', main)?.addEventListener('click', () => POS.fireNext(o));
    $('#visor', main).addEventListener('click', () => Visor.open());
    Visor.publish(o);
    $('#cancel', main).addEventListener('click', () => POS.cancelOrder(o));
  },

  lineHTML(i) {
    const st = (i.cancelled ? '<em class="st cancel">Cancelado</em>' : !i.sent ? '<em class="st new">Nuevo</em>' : `<em class="st ${i.kds}">${{ pendiente: 'En cola', preparando: 'Preparando', listo: 'Listo', entregado: 'Entregado', retenido: 'En espera' }[i.kds]}</em>`)
      + (i.course ? ` <em class="st course">${i.course}º tiempo</em>` : '')
      + (i.promo ? ` <em class="st promo">${esc(i.promo.name)}</em>` : '')
      + (i.courtesy ? ' <em class="st promo">Cortesía</em>' : '') + (i.disc ? ` <em class="st promo">-${i.disc}%</em>` : '');
    return `<div class="line ${i.cancelled ? 'cancelled' : ''} ${POS.selLine === i.id ? 'sel' : ''}" data-line="${i.id}">
      ${!i.sent && !i.cancelled ? `<span class="qx"><button data-lq="-1" aria-label="Uno menos">−</button><b>${i.qty}</b><button data-lq="1" aria-label="Uno más">+</button></span>` : `<span class="q">${i.qty}</span>`}
      <div class="d"><b>${esc(i.name)}</b>${i.mods?.length ? `<small>${esc(modsText(i.mods, true))}</small>` : ''}${i.notes ? `<small class="note">“${esc(i.notes)}”</small>` : ''}${i.seat ? `<small>Comensal ${i.seat}</small>` : ''}${st}</div>
      <span class="a">${Calc.lineTotal(i) !== Calc.lineGross(i) && !i.cancelled ? `<s>${money(Calc.lineGross(i))}</s><br>` : ''}${money(i.cancelled ? Calc.lineGross(i) : Calc.lineTotal(i))}</span></div>`;
  },

  lineToolsHTML() {
    const i = POS.order().items.find((x) => x.id === POS.selLine);
    if (!i || i.cancelled) return '';
    return `<div class="linetools">
      ${!i.sent ? '<button class="btn sm" data-lt="minus">−</button><button class="btn sm" data-lt="plus">+</button>' : ''}
      <button class="btn sm" data-lt="note">Nota</button>
      ${!i.sent && Store.byId('products', i.productId)?.modGroups?.length ? '<button class="btn sm" data-lt="mods">Cambiar opciones</button>' : ''}<button class="btn sm" data-lt="dup">Repetir</button>
      <button class="btn sm" data-lt="seat">Comensal</button>
      ${Store.db.config.courses && (!i.sent || i.kds === 'retenido') ? '<button class="btn sm" data-lt="course">Tiempo</button>' : ''}
      <button class="btn sm" data-lt="disc">Desc. %</button>
      <button class="btn sm" data-lt="courtesy">${i.courtesy ? 'Quitar cortesía' : 'Cortesía'}</button>
      ${i.kds === 'listo' ? '<button class="btn sm success" data-lt="served">Entregado</button>' : ''}
      <button class="btn sm danger" data-lt="del">${i.sent ? 'Cancelar' : 'Quitar'}</button></div>`;
  },

  bindLineTools(main) {
    const o = POS.order();
    $$('[data-lt]', main).forEach((b) => b.addEventListener('click', async () => {
      const i = o.items.find((x) => x.id === POS.selLine);
      if (!i) return;
      const act = b.dataset.lt;
      if (act === 'plus') i.qty += 1;
      if (act === 'minus') { i.qty -= 1; if (i.qty <= 0) { o.items = o.items.filter((x) => x !== i); POS.selLine = null; } }
      if (act === 'note') { const n = await POS.noteDialog(i.notes || ''); if (n === null) return; i.notes = n; }
      if (act === 'seat') { const n = await UI.prompt('Asignar comensal', `Número de comensal (1–${o.guests})`, i.seat || '', 'number'); if (n === null) return; i.seat = Number(n) || null; }
      if (act === 'mods') { const r = await POS.chooseMods(Store.byId('products', i.productId), i.mods, { qty: i.qty, notes: i.notes || '' }); if (!r) return; Object.assign(i, { mods: r.mods, qty: r.qty, notes: r.notes }); }
      if (act === 'served') i.kds = 'entregado';
      if (act === 'dup') { o.items.push({ ...i, id: uid('l'), qty: 1, sent: false, kds: null, sentAt: undefined, cancelled: false, courtesy: false, disc: 0, mods: (i.mods || []).map((m) => ({ ...m })) }); POS.selLine = null; }
      if (act === 'course') {
        const v = await UI.form('Tiempo de servicio', [{ key: 'course', label: 'Cuándo sale de cocina', type: 'select', options: [{ value: 0, label: 'Inmediato' }, { value: 1, label: '1er tiempo' }, { value: 2, label: '2º tiempo' }, { value: 3, label: '3er tiempo' }] }], { course: i.course || 0 });
        if (!v) return;
        i.course = Number(v.course);
        if (i.kds === 'retenido' && i.course <= (o.firedCourse || 1)) { i.kds = 'pendiente'; i.sentAt = nowISO(); }
      }
      if (act === 'disc' || act === 'courtesy') {
        if (!(await POS.authorize(act === 'disc' ? 'descuento en producto' : 'cortesía'))) return;
        if (act === 'disc') { const v = await UI.prompt('Descuento en este producto', 'Porcentaje (0 lo quita)', i.disc || 10, 'number'); if (v === null) return; i.disc = Math.min(100, Math.max(0, Number(v) || 0)); }
        else i.courtesy = !i.courtesy;
        Store.audit(App.user.id, act, `Folio ${o.folio}: ${i.name} ${act === 'disc' ? i.disc + '%' : i.courtesy ? 'cortesía' : 'sin cortesía'}`);
      }
      if (act === 'del') {
        if (!i.sent) { o.items = o.items.filter((x) => x !== i); POS.selLine = null; }
        else {
          if (!(await POS.authorize('cancelar un producto enviado'))) return;
          const r = await UI.prompt('Motivo de cancelación', 'Motivo', ''); if (r === null) return;
          i.cancelled = true; i.cancelReason = r || 'Sin motivo'; i.cancelledAt = nowISO();
          Store.audit(App.user.id, 'cancelar_producto', `Folio ${o.folio}: ${i.qty} ${i.name} (${i.cancelReason})`);
          POS.selLine = null;
        }
      }
      Store.save(); App.render();
    }));
  },

  outOfStock(p) {
    return (p.recipe || []).some((r) => { const ins = Store.byId('insumos', r.insumoId); return ins && ins.stock < r.qty; });
  },

  /* Agotado manual: contador de porciones disponibles (null = sin límite). */
  available(p, o) {
    if (p.limit === null || p.limit === undefined) return Infinity;
    const reserved = (o?.items || []).filter((i) => !i.sent && !i.cancelled && i.productId === p.id).reduce((n, i) => n + i.qty, 0);
    return p.limit - reserved;
  },
  async addProduct(p, opts = {}) {
    const o = POS.order();
    if (POS.available(p, o) <= 0) return UI.toast(`${p.name} está agotado`, 'err');
    let mods = [], qty = 1, notes = '';
    if (p.modGroups?.length || opts.ask) {
      const r = await POS.chooseMods(p, [], { qty: 1, notes: '' });
      if (!r) return;
      ({ mods, qty, notes } = r);
    }
    const promo = Promo.match(p);
    const course = Store.db.config.courses ? (Store.byId('categories', p.catId)?.course ?? 2) : 0;
    const same = o.items.find((i) => !i.sent && !i.cancelled && !i.courtesy && !i.disc && i.productId === p.id && (i.notes || '') === notes && i.course === course && (i.promo?.id || null) === (promo?.id || null) && JSON.stringify(i.mods) === JSON.stringify(mods));
    if (same) same.qty += qty;
    else {
      const line = { id: uid('l'), productId: p.id, name: p.name, price: p.price, qty, mods, notes, sent: false, kds: null, cancelled: false, seat: null, course, promo, disc: 0, courtesy: false };
      o.items.push(line);
    }
    POS.selLine = null;
    Store.save(); App.render();
  },

  /* Hoja de opciones: chips grandes, varias selecciones por grupo, cantidades por opción,
     notas rápidas y el precio al momento. Devuelve { mods, qty, notes } o null. */
  chooseMods(p, current = [], extra = null) {
    return new Promise((res) => {
      const groups = (p.modGroups || []).map((id) => Store.byId('modGroups', id)).filter(Boolean);
      const R = Object.fromEntries(groups.map((g) => [g.id, QrCore.rules(p, g)]));
      // Selección: por grupo, lista ordenada de { name, qty }
      const sel = Object.fromEntries(groups.map((g) => [g.id, current.filter((m) => m.group === g.id).map((m) => ({ name: m.name, qty: m.qty || 1 }))]));
      const st = { qty: extra?.qty || 1, notes: extra?.notes || '' };
      const quick = Store.db.config.quickNotes || [];
      const count = (gid) => sel[gid].reduce((n, x) => n + x.qty, 0);
      const priced = () => { try { return groups.flatMap((g) => QrCore.priceGroup(p, g, sel[g.id])); } catch { return null; } };
      const unit = () => { const m = priced(); return p.price + (m ? m.reduce((s, x) => s + x.price, 0) : groups.reduce((s, g) => { try { return s; } catch { return s; } }, 0)); };
      const partial = () => p.price + groups.reduce((s, g) => { let n = 0; const r = R[g.id]; return s + sel[g.id].reduce((t, pk) => { const opt = g.options.find((x) => x.name === pk.name); let v = 0; for (let k = 0; k < pk.qty; k++, n++) v += (opt?.price || 0) + (n >= r.free ? r.extra : 0); return t + v; }, 0); }, 0);
      const chipHTML = (g, opt, k) => {
        const pk = sel[g.id].find((x) => x.name === opt.name); const r = R[g.id];
        if (opt.off) return `<span class="chip off">${esc(opt.name)}<small>agotado</small></span>`;
        return `<button type="button" class="chip ${pk ? 'on' : ''}" data-g="${g.id}" data-o="${k}" aria-pressed="${pk ? 'true' : 'false'}">${esc(opt.name)}${opt.price ? `<small>+${money(opt.price)}</small>` : ''}${pk && r.repeat ? `<span class="cq"><i data-dec="${g.id}|${k}" role="button" aria-label="Quitar uno">−</i><b>${pk.qty}</b><i data-inc="${g.id}|${k}" role="button" aria-label="Uno más">+</i></span>` : ''}</button>`;
      };
      const groupHTML = (g) => {
        const r = R[g.id]; const n = count(g.id); const ok = n >= r.min && (!r.max || n <= r.max);
        const extraTxt = r.extra && r.free !== Infinity ? ` · ${r.free ? `${r.free} incluido${r.free > 1 ? 's' : ''}, ` : ''}extra +${money(r.extra)}` : '';
        return `<section class="mgp ${r.min && !ok ? 'need' : ''}" data-mg="${g.id}"><h4>${esc(g.name)} <span class="lim ${ok && r.min ? 'ok' : ''}">${QrCore.limitText(r)}${extraTxt}</span>${r.max !== 1 ? `<span class="cnt">${n}${r.max ? '/' + r.max : ''}</span>` : ''}</h4>
          <div class="chips">${g.options.map((opt, k) => chipHTML(g, opt, k)).join('')}</div></section>`;
      };
      const body = `<div class="picker">
        ${groups.map(groupHTML).join('')}
        <section class="mgp"><h4>Notas para cocina</h4>
          ${quick.length ? `<div class="chips qn">${quick.map((t) => `<button type="button" class="chip sm ${st.notes.split(', ').includes(t) ? 'on' : ''}" data-qn="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
          <input class="pk-note" placeholder="Otra indicación…" value="${esc(st.notes)}" maxlength="120"></section>
        </div>`;
      let out = null;
      const m = UI.modal({ title: `${p.name} · ${money(p.price)}`, body, onClose: () => res(out), actions: [
        { label: 'Cancelar' },
        { label: 'Agregar', kind: 'primary', onClick: () => {
          const bad = groups.find((g) => { const n = count(g.id), r = R[g.id]; return n < r.min || (r.max && n > r.max); });
          if (bad) { UI.toast(`${bad.name}: ${QrCore.limitText(R[bad.id]).toLowerCase()}`, 'err'); m.el.querySelector(`[data-mg="${bad.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return false; }
          const mods = priced(); if (!mods) return false;
          out = { mods, qty: st.qty, notes: st.notes.trim() };
        } },
      ] });
      m.el.classList.add('sheet-picker');
      const foot = m.el.querySelector('footer');
      foot.insertAdjacentHTML('afterbegin', `<div class="qstep" aria-label="Cantidad"><button type="button" data-q="-1" aria-label="Menos">−</button><b id="pk-q">${st.qty}</b><button type="button" data-q="1" aria-label="Más">+</button></div>`);
      const addBtn = foot.querySelector('.primary');
      const refresh = (focusG) => {
        groups.forEach((g) => { const el = m.el.querySelector(`[data-mg="${g.id}"]`); el.outerHTML = groupHTML(g); });
        bindChips();
        $('#pk-q', m.el).textContent = st.qty;
        addBtn.textContent = `Agregar ${st.qty > 1 ? st.qty + ' · ' : ''}${money(partial() * st.qty)}`;
        if (focusG) {
          const g = groups.find((x) => x.id === focusG); const r = R[focusG];
          if (r.max === 1 || (r.max && count(focusG) >= r.max)) {
            const next = groups.find((x) => groups.indexOf(x) > groups.indexOf(g) && count(x.id) < R[x.id].min);
            if (next) m.el.querySelector(`[data-mg="${next.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }
      };
      const bindChips = () => {
        $$('.chip[data-g]', m.el).forEach((b) => b.addEventListener('click', (e) => {
          const g = groups.find((x) => x.id === b.dataset.g); const opt = g.options[Number(b.dataset.o)]; const r = R[g.id]; const list = sel[g.id];
          const inc = e.target.closest('[data-inc]'), dec = e.target.closest('[data-dec]');
          const pk = list.find((x) => x.name === opt.name);
          if (inc && pk) { if (r.max && count(g.id) >= r.max) return UI.toast(`Máximo ${r.max} en ${g.name}`, 'err'); pk.qty++; }
          else if (dec && pk) { pk.qty--; if (!pk.qty) list.splice(list.indexOf(pk), 1); }
          else if (pk) list.splice(list.indexOf(pk), 1);
          else if (r.max === 1) { list.length = 0; list.push({ name: opt.name, qty: 1 }); }
          else { if (r.max && count(g.id) >= r.max) return UI.toast(`Máximo ${r.max} en ${g.name}. Quita uno primero.`, 'err'); list.push({ name: opt.name, qty: 1 }); }
          refresh(g.id);
        }));
      };
      $$('[data-q]', foot).forEach((b) => b.addEventListener('click', () => { st.qty = Math.max(1, Math.min(50, st.qty + Number(b.dataset.q))); refresh(); }));
      const note = $('.pk-note', m.el);
      note.addEventListener('input', () => { st.notes = note.value; });
      $$('[data-qn]', m.el).forEach((b) => b.addEventListener('click', () => {
        const t = b.dataset.qn; const parts = st.notes.split(',').map((x) => x.trim()).filter(Boolean);
        const i = parts.indexOf(t); if (i >= 0) parts.splice(i, 1); else parts.push(t);
        st.notes = parts.join(', '); note.value = st.notes; b.classList.toggle('on', i < 0);
      }));
      refresh();
    });
  },

  /* Nota con atajos: toca «sin cebolla», «bien dorada»… o escribe. */
  noteDialog(current = '') {
    return new Promise((res) => {
      const quick = Store.db.config.quickNotes || [];
      let val = current; let out = null;
      const m = UI.modal({ title: 'Nota para cocina', body: `${quick.length ? `<div class="chips qn">${quick.map((t) => `<button type="button" class="chip sm ${current.split(', ').includes(t) ? 'on' : ''}" data-qn="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}<label class="fld">Indicación<input id="nd-in" value="${esc(current)}" maxlength="120" placeholder="Ej. sin cebolla"></label>`, onClose: () => res(out), actions: [
        { label: 'Cancelar' }, { label: 'Guardar', kind: 'primary', onClick: () => { out = $('#nd-in', m.el).value.trim(); } }] });
      const inp = $('#nd-in', m.el);
      $$('[data-qn]', m.el).forEach((b) => b.addEventListener('click', () => {
        const parts = inp.value.split(',').map((x) => x.trim()).filter(Boolean); const t = b.dataset.qn; const i = parts.indexOf(t);
        if (i >= 0) parts.splice(i, 1); else parts.push(t); inp.value = parts.join(', '); b.classList.toggle('on', i < 0);
      }));
      val = inp.value;
    });
  },

  send(o) {
    const pend = o.items.filter((i) => !i.sent && !i.cancelled);
    if (!pend.length) return;
    const at = nowISO();
    const fire = o.firedCourse || 1;
    let held = 0;
    pend.forEach((i) => {
      const p = Store.byId('products', i.productId);
      i.sent = true; i.sentAt = at;
      i.kds = Store.db.config.courses && i.course > fire ? 'retenido' : 'pendiente';
      if (i.kds === 'retenido') held += i.qty;
      i.station = Store.byId('categories', p?.catId)?.station || 'cocina';
      if (p && p.limit !== null && p.limit !== undefined) p.limit = Math.max(0, p.limit - i.qty);
    });
    o.firedCourse = fire;
    Store.audit(App.user.id, 'enviar_comanda', `Folio ${o.folio}: ${pend.length} productos`);
    Store.save();
    if (Store.db.config.printKitchenTickets) POS.printKitchen(o, pend.filter((i) => i.kds === 'pendiente'));
    UI.toast(held ? `Enviado. ${held} producto(s) esperan su tiempo` : `${pend.length} producto(s) enviados a cocina/barra`);
    POS.selLine = null;
    App.render();
  },

  /* Marcha el siguiente tiempo retenido (2º, 3º…). */
  fireNext(o) {
    const held = o.items.filter((i) => i.kds === 'retenido' && !i.cancelled);
    if (!held.length) return;
    const next = Math.min(...held.map((i) => i.course));
    const at = nowISO();
    const items = held.filter((i) => i.course === next);
    items.forEach((i) => { i.kds = 'pendiente'; i.sentAt = at; });
    o.firedCourse = next;
    Store.audit(App.user.id, 'marchar_tiempo', `Folio ${o.folio}: ${next}º tiempo`);
    Store.save();
    if (Store.db.config.printKitchenTickets) POS.printKitchen(o, items);
    UI.toast(`${next}º tiempo marchando a cocina`);
    App.render();
  },

  printKitchen(o, items) {
    if (!items.length) return;
    const by = {};
    items.forEach((i) => { (by[i.station] = by[i.station] || []).push(i); });
    UI.printHTML(Object.entries(by).map(([st, list]) => `<div class="tk"><h3>${esc(st.toUpperCase())}</h3><p><b>${esc(POS.tableLabel(o))}</b> · Folio ${o.folio}<br>${fmtDateTime(nowISO())} · ${esc(Store.byId('users', o.waiterId)?.name || '')}</p>
      <table>${list.map((i) => `<tr><td><b>${i.qty}</b></td><td><b>${esc(i.name)}</b>${i.mods?.length ? `<br>${i.mods.map((m) => esc(modName(m))).join(', ')}` : ''}${i.notes ? `<br>** ${esc(i.notes)} **` : ''}</td></tr>`).join('')}</table></div>`).join('<div style="page-break-after:always"></div>'));
  },

  async authorize(reason) {
    if (!Store.db.config.requireSupervisorForCancel || App.isManager()) return App.user;
    const u = await UI.supervisor(reason);
    if (!u) UI.toast('Autorización rechazada', 'err');
    return u;
  },

  async discount(o) {
    if (!(await POS.authorize('aplicar descuento'))) return;
    const v = await UI.form('Descuento a la cuenta', [
      { key: 'type', label: 'Tipo', type: 'select', options: [{ value: '%', label: 'Porcentaje (%)' }, { value: '$', label: 'Monto fijo ($)' }] },
      { key: 'value', label: 'Valor (0 quita el descuento)', type: 'number', step: '0.01' },
      { key: 'reason', label: 'Motivo (cortesía, cliente frecuente…)' },
    ], o.discount || { type: '%', value: 10 });
    if (!v) return;
    if (v.type === '%' && v.value > 100) return UI.toast('El porcentaje no puede pasar de 100', 'err');
    o.discount = v.value > 0 ? v : null;
    Store.audit(App.user.id, 'descuento', `Folio ${o.folio}: ${v.type}${v.value} ${v.reason}`);
    Store.save(); App.render();
  },

  split(o) {
    const items = o.items.filter((i) => !i.cancelled);
    if (items.length < 2 && !(items[0]?.qty > 1)) return UI.toast('No hay suficientes productos para separar', 'err');
    const body = `<p class="muted">Elige cuántas unidades de cada producto pasan a una cuenta nueva.</p>
      ${o.guests > 1 ? `<div class="row gap"><span>Por comensal:</span>${Array.from({ length: o.guests }, (_, k) => `<button class="btn sm" data-seat="${k + 1}">${k + 1}</button>`).join('')}</div>` : ''}
      <table class="tbl"><tr><th>Producto</th><th>Cant.</th><th>Pasar</th></tr>${items.map((i) => `<tr><td>${esc(i.name)}${i.seat ? ` <small>(com. ${i.seat})</small>` : ''}</td><td>${i.qty}</td><td><input type="number" min="0" max="${i.qty}" value="0" data-split="${i.id}" class="num"></td></tr>`).join('')}</table>`;
    const m = UI.modal({ title: 'Separar cuenta', body, wide: true, actions: [
      { label: 'Cancelar' },
      { label: 'Crear cuenta nueva', kind: 'primary', onClick: (w) => {
        const moves = $$('[data-split]', w).map((inp) => ({ item: o.items.find((x) => x.id === inp.dataset.split), n: Math.min(Number(inp.value) || 0, Number(inp.max)) })).filter((x) => x.n > 0);
        const remainingUnits = items.reduce((s, i) => s + i.qty, 0) - moves.reduce((s, x) => s + x.n, 0);
        if (!moves.length) { UI.toast('Selecciona al menos un producto', 'err'); return false; }
        if (remainingUnits <= 0) { UI.toast('La cuenta original no puede quedar vacía', 'err'); return false; }
        const n = POS.newOrder(o.type, { tableId: o.tableId, guests: 1, waiterId: o.waiterId, customer: o.customer });
        moves.forEach(({ item, n: k }) => {
          if (k === item.qty) { o.items = o.items.filter((x) => x !== item); n.items.push(item); }
          else { item.qty -= k; n.items.push({ ...item, id: uid('l'), qty: k }); }
        });
        Store.audit(App.user.id, 'separar_cuenta', `Folio ${o.folio} → ${n.folio}`);
        Store.save(); UI.toast(`Cuenta nueva: folio ${n.folio}`); App.render();
      } },
    ] });
    $$('[data-seat]', m.el).forEach((b) => b.addEventListener('click', () => {
      $$('[data-split]', m.el).forEach((inp) => { const it = o.items.find((x) => x.id === inp.dataset.split); inp.value = String(it.seat) === b.dataset.seat ? it.qty : 0; });
    }));
  },

  moveTable(o) {
    const free = Store.db.tables.filter((t) => t.id !== o.tableId);
    const m = UI.modal({ title: 'Cambiar o juntar mesa', wide: true, body: `<p class="muted">Si eliges una mesa ocupada, las cuentas se juntan.</p><div class="table-pick">${free.map((t) => `<button class="btn ${POS.openOrdersFor(t.id).length ? 'warn' : ''}" data-t="${t.id}">${esc(t.name)}<small>${esc(Store.byId('areas', t.areaId)?.name || '')}</small></button>`).join('')}</div>` });
    $$('[data-t]', m.el).forEach((b) => b.addEventListener('click', () => {
      const dest = POS.openOrdersFor(b.dataset.t)[0];
      const from = Store.byId('tables', o.tableId)?.name;
      if (dest) {
        dest.items.push(...o.items); dest.guests += o.guests;
        dest.payments.push(...o.payments);
        o.status = 'cancelada'; o.closedAt = nowISO(); o.cancelReason = 'Unida a folio ' + dest.folio; o.items = []; o.payments = [];
        POS.activeOrderId = dest.id;
        Store.audit(App.user.id, 'juntar_mesas', `${o.folio} → ${dest.folio}`);
      } else {
        o.tableId = b.dataset.t;
        Store.audit(App.user.id, 'cambiar_mesa', `Folio ${o.folio}: ${from} → ${Store.byId('tables', b.dataset.t).name}`);
      }
      m.close(); Store.save(); App.render();
    }));
  },

  changeWaiter(o) {
    const ws = Store.db.users.filter((u) => u.active && u.role !== 'cocina');
    const m = UI.modal({ title: 'Asignar mesero', body: `<div class="list">${ws.map((u) => `<button class="list-item ${u.id === o.waiterId ? 'on' : ''}" data-u="${u.id}"><b>${esc(u.name)}</b><span>${ROLES[u.role]}</span></button>`).join('')}</div>` });
    $$('[data-u]', m.el).forEach((b) => b.addEventListener('click', () => { o.waiterId = b.dataset.u; m.close(); Store.save(); App.render(); }));
  },

  async cancelOrder(o) {
    const sent = o.items.some((i) => i.sent && !i.cancelled);
    if (Calc.paid(o) > 0) return UI.toast('La cuenta tiene pagos registrados', 'err');
    if (sent && !(await POS.authorize('cancelar la cuenta'))) return;
    const r = await UI.prompt('Cancelar cuenta', 'Motivo de cancelación', o.items.length ? '' : 'Mesa abierta por error');
    if (r === null) return;
    o.status = 'cancelada'; o.closedAt = nowISO(); o.cancelReason = r || 'Sin motivo';
    o.items.forEach((i) => { if (!i.cancelled && i.sent) { i.cancelled = true; i.cancelReason = 'Cuenta cancelada'; } });
    Store.audit(App.user.id, 'cancelar_cuenta', `Folio ${o.folio}: ${o.cancelReason}`);
    Store.save(); UI.toast('Cuenta cancelada'); POS.closeEditor();
  },

  /* ---------- Cobro ---------- */
  async pay(o) {
    if (!o.items.some((i) => !i.cancelled)) return UI.toast('La cuenta está vacía', 'err');
    if (!App.isManager()) return UI.toast('Pide a caja que cobre esta cuenta', 'err');
    if (!App.currentShift()) {
      if (!(await UI.confirm('Caja cerrada', 'No hay turno abierto. ¿Abrir caja ahora?', 'Abrir caja'))) return;
      if (!(await Caja.openShift())) return;
    }
    if (o.items.some((i) => !i.sent && !i.cancelled)) POS.send(o);
    const draft = { tipPct: 0, method: 'efectivo', payments: [] };
    const methods = [['efectivo', 'Efectivo'], ['tarjeta', 'Tarjeta'], ['transferencia', 'Transferencia'], ['vales', 'Vales'], ['puntos', 'Monedero'], ['credito', 'Crédito'], ['plataforma', 'Pagado en app']];
    const cust = o.customerId ? Store.byId('customers', o.customerId) : null;
    const tipBase = Calc.grandTotal(o);
    const due = () => round2(Calc.grandTotal(o) - Calc.paid(o) - draft.payments.reduce((s, p) => s + p.amount, 0));
    const tipTotal = () => round2(tipBase * draft.tipPct / 100);

    const m = UI.modal({ title: `Cobrar folio ${o.folio}`, wide: true, body: '<div id="paybox"></div>', actions: [] });
    const draw = () => {
      const box = $('#paybox', m.el);
      const rest = due();
      box.innerHTML = `<div class="pay">
        <div class="pay-left">
          <div class="bigtotal"><span>Por cobrar</span><b>${money(Math.max(0, rest))}</b><small>Total ${money(Calc.grandTotal(o))}</small></div>
          <div class="fld">Propina<div class="row gap">${Store.db.config.tipOptions.map((t) => `<button class="btn ${draft.tipPct === t ? 'primary' : ''}" data-tip="${t}">${t}%</button>`).join('')}<button class="btn" data-tip="otro">Otra</button></div>
            <small class="muted">Propina: ${money(tipTotal())} (se registra aparte de la venta)</small></div>
          <div class="fld">Forma de pago<div class="row gap">${methods.map(([k, l]) => `<button class="btn ${draft.method === k ? 'primary' : ''}" data-m="${k}">${l}</button>`).join('')}</div></div>
          <label class="fld">Monto recibido<input id="amt" type="number" step="0.01" min="0" value="${Math.max(0, rest) + (draft.payments.length ? 0 : tipTotal())}"></label>
          <div class="row gap"><button class="btn" data-split-n="2">÷2</button><button class="btn" data-split-n="3">÷3</button><button class="btn" data-split-n="4">÷4</button><button class="btn" data-split-n="otro">÷N</button>
            ${[100, 200, 500, 1000].map((b) => `<button class="btn ghost" data-bill="${b}">${money(b)}</button>`).join('')}</div>
          <button class="btn primary big" id="addpay" ${rest <= 0 ? 'disabled' : ''}>Registrar pago</button>
        </div>
        <div class="pay-right">
          <h4>Pagos</h4>
          ${[...o.payments, ...draft.payments].map((p, k) => `<div class="payrow"><span>${esc(methods.find((x) => x[0] === p.method)?.[1] || p.method)}</span><b>${money(p.amount)}</b>${p.tip ? `<small>+ propina ${money(p.tip)}</small>` : ''}${k >= o.payments.length ? `<button class="icon-btn" data-rm="${k - o.payments.length}">✕</button>` : ''}</div>`).join('') || '<p class="empty">Sin pagos</p>'}
          ${draft.change ? `<div class="change">Cambio: <b>${money(draft.change)}</b></div>` : ''}
          <button class="btn success big" id="finish" ${rest > 0 ? 'disabled' : ''}>Cerrar cuenta</button>
          <label class="chk"><input type="checkbox" id="printtk" checked> Imprimir ticket</label>
          <label class="chk"><input type="checkbox" id="invoice" ${o.invoice ? 'checked' : ''}> El cliente pide factura</label>
          ${cust ? `<p class="muted">Cliente: <b>${esc(cust.name)}</b> · Monedero ${money(cust.points)} · Crédito disponible ${money(cust.creditLimit - cust.credit)}</p>` : ''}
        </div></div>`;
      $$('[data-tip]', box).forEach((b) => b.addEventListener('click', async () => {
        if (b.dataset.tip === 'otro') { const v = await UI.prompt('Propina', 'Porcentaje', draft.tipPct, 'number'); if (v === null) return; draft.tipPct = Math.max(0, Number(v)); }
        else draft.tipPct = Number(b.dataset.tip);
        draw();
      }));
      $$('[data-m]', box).forEach((b) => b.addEventListener('click', () => { draft.method = b.dataset.m; draw(); }));
      $$('[data-bill]', box).forEach((b) => b.addEventListener('click', () => { $('#amt', box).value = b.dataset.bill; }));
      $$('[data-split-n]', box).forEach((b) => b.addEventListener('click', async () => {
        let n = b.dataset.splitN;
        if (n === 'otro') { n = await UI.prompt('Dividir en partes iguales', 'Número de personas', 2, 'number'); if (!n) return; }
        $('#amt', box).value = round2(Calc.grandTotal(o) / Number(n) + tipTotal() / Number(n));
      }));
      $$('[data-rm]', box).forEach((b) => b.addEventListener('click', () => { draft.payments.splice(Number(b.dataset.rm), 1); draft.change = 0; draw(); }));
      $('#addpay', box).addEventListener('click', () => {
        const received = round2(Number($('#amt', box).value));
        if (!(received > 0)) return UI.toast('Monto inválido', 'err');
        const restNow = due();
        const tipLeft = round2(tipTotal() - draft.payments.reduce((s, p) => s + (p.tip || 0), 0) - o.payments.reduce((s, p) => s + (p.tip || 0), 0));
        // Se aplica primero a la cuenta y el excedente a la propina pendiente; lo que sobre es cambio (solo efectivo).
        const toBill = Math.min(received, restNow);
        let extra = round2(received - toBill);
        const tip = Math.max(0, Math.min(extra, tipLeft));
        extra = round2(extra - tip);
        if (extra > 0 && draft.method !== 'efectivo') return UI.toast('Con ' + draft.method + ' el monto no puede exceder la cuenta + propina', 'err');
        const usedBy = (m) => draft.payments.filter((p) => p.method === m).reduce((s, p) => s + p.amount, 0);
        if ((draft.method === 'puntos' || draft.method === 'credito') && !cust) return UI.toast('Asigna un cliente a la cuenta para usar monedero o crédito', 'err');
        if (draft.method === 'puntos' && toBill + usedBy('puntos') > cust.points) return UI.toast(`Saldo de monedero insuficiente (${money(cust.points)})`, 'err');
        if (draft.method === 'credito' && cust.credit + usedBy('credito') + toBill > cust.creditLimit) return UI.toast(`Excede el límite de crédito (${money(cust.creditLimit)}, usado ${money(cust.credit)})`, 'err');
        draft.payments.push({ method: draft.method, amount: round2(toBill), tip: round2(tip), at: nowISO() });
        draft.change = extra;
        draw();
      });
      $('#finish', box).addEventListener('click', () => {
        o.payments.push(...draft.payments);
        const print = $('#printtk', box).checked;
        o.invoice = $('#invoice', box).checked;
        if (o.invoice && !cust?.rfc) UI.toast('Factura pendiente: captura los datos fiscales del cliente en Clientes', 'err');
        POS.closeOrder(o);
        m.close();
        if (draft.change) UI.toast(`Cambio a entregar: ${money(draft.change)}`);
        if (print) POS.printTicket(o);
      });
    };
    draw();
  },

  closeOrder(o) {
    o.status = 'pagada'; o.closedAt = nowISO(); o.shiftId = App.currentShift()?.id; o.cashierId = App.user.id;
    o.items.forEach((i) => { if (!i.cancelled && i.kds !== 'entregado' && o.type === 'mesa') i.kds = 'entregado'; });
    if (o.type === 'domicilio' && !o.deliveryStatus) o.deliveryStatus = 'preparando';
    Inventory.consume(o);
    Customers.onPaid(o);
    Store.audit(App.user.id, 'cobrar', `Folio ${o.folio}: ${money(Calc.grandTotal(o))}`);
    Store.save();
    UI.toast(`Folio ${o.folio} cobrado`);
    POS.activeOrderId = null;
    App.render();
  },

  precuenta(o) {
    o.precuentaAt = nowISO(); Store.save();
    POS.printTicket(o, true);
  },

  ticketHTML(o, pre = false) {
    const c = Store.db.config, bd = Calc.breakdown(o);
    const w = Store.byId('users', o.waiterId);
    return `<div class="tk"><h3>${esc(c.businessName)}</h3><p>${[esc(c.address), [c.rfc && 'RFC ' + esc(c.rfc), c.phone && 'Tel. ' + esc(c.phone)].filter(Boolean).join(' · ')].filter(Boolean).join('<br>')}</p>
      <p><b>${pre ? 'PRECUENTA' : 'TICKET DE VENTA'}</b><br>Folio ${o.folio} · ${esc(POS.tableLabel(o))}<br>${fmtDateTime(o.closedAt || nowISO())} · Atendió: ${esc(w?.name || '')}</p>
      ${o.customer?.address ? `<p>Entregar en: ${esc(o.customer.address)}<br>Tel. ${esc(o.customer.phone || '')}</p>` : ''}
      <table>${o.items.filter((i) => !i.cancelled).map((i) => `<tr><td>${i.qty}</td><td>${esc(i.name)}${i.mods?.length ? `<br><small>${i.mods.map((m) => esc(modName(m))).join(', ')}</small>` : ''}</td><td class="r">${money(Calc.lineTotal(i))}</td></tr>`).join('')}</table>
      <hr><table>
        <tr><td>Subtotal</td><td class="r">${money(Calc.subtotal(o))}</td></tr>
        ${o.discount?.value ? `<tr><td>Descuento</td><td class="r">-${money(Calc.discountAmount(o))}</td></tr>` : ''}
        ${o.type === 'domicilio' ? `<tr><td>Envío</td><td class="r">${money(Calc.deliveryFee(o))}</td></tr>` : ''}
        <tr><td>Base</td><td class="r">${money(bd.base)}</td></tr><tr><td>IVA ${Math.round(c.ivaRate * 100)}%</td><td class="r">${money(bd.iva)}</td></tr>
        <tr><td><b>TOTAL</b></td><td class="r"><b>${money(bd.total)}</b></td></tr>
        ${pre ? c.tipOptions.filter((t) => t).map((t) => `<tr><td><small>Propina sugerida ${t}%</small></td><td class="r"><small>${money(bd.total * t / 100)}</small></td></tr>`).join('') : o.payments.map((p) => `<tr><td>${esc(p.method)}</td><td class="r">${money(p.amount)}${p.tip ? ` + ${money(p.tip)}` : ''}</td></tr>`).join('')}
      </table><p>${esc(c.ticketFooter)}</p>${pre ? '' : '<p><small>Este ticket no es un comprobante fiscal. Solicite su factura.</small></p>'}</div>`;
  },
  printTicket(o, pre = false) { UI.printHTML(POS.ticketHTML(o, pre)); },

  /* ---------- Para llevar / domicilio ---------- */
  renderLlevar(main) {
    if (POS.activeOrderId && POS.order() && POS.order().type !== 'mesa') return POS.renderEditor(main);
    POS.activeOrderId = null;
    const open = Store.db.orders.filter((o) => o.status === 'abierta' && o.type !== 'mesa');
    const today = todayStr();
    const deliveries = Store.db.orders.filter((o) => o.status === 'pagada' && o.type === 'domicilio' && o.deliveryStatus !== 'entregado' && todayStr(new Date(o.closedAt)) === today);
    const card = (o) => `<div class="ocard" data-o="${o.id}"><header><b>${o.type === 'llevar' ? '🥡 Llevar' : '🛵 Domicilio'} · ${o.folio}</b><span>${minutesSince(o.openedAt)} min</span></header>
      <p>${esc(o.customer?.name || 'Sin nombre')}${o.customer?.phone ? ' · ' + esc(o.customer.phone) : ''}</p>
      <p class="muted">${o.items.filter((i) => !i.cancelled).length} productos · ${money(Calc.grandTotal(o))}</p></div>`;
    main.innerHTML = `<div class="topbar"><h2>Para llevar y domicilio</h2><div class="spacer"></div>
      <button class="btn primary" id="new-llevar">+ Para llevar</button><button class="btn primary" id="new-dom">+ Domicilio</button></div>
      <h3 class="sec">Cuentas abiertas</h3><div class="cards">${open.map(card).join('') || '<p class="empty">No hay pedidos abiertos.</p>'}</div>
      <h3 class="sec">Seguimiento de entregas (cobradas hoy)</h3>
      <table class="tbl"><tr><th>Folio</th><th>Cliente</th><th>Dirección</th><th>Repartidor</th><th>Total</th><th>Estado</th><th></th></tr>
      ${deliveries.map((o) => `<tr><td>${o.folio}</td><td>${esc(o.customer?.name || '')}<br><small>${esc(o.customer?.phone || '')}</small></td><td>${esc(o.customer?.address || '')}</td>
        <td><input class="inline" data-driver="${o.id}" value="${esc(o.driver || '')}" placeholder="Nombre"></td><td>${money(Calc.grandTotal(o))}</td>
        <td><span class="st ${o.deliveryStatus}">${{ preparando: 'Preparando', 'en camino': 'En camino' }[o.deliveryStatus] || o.deliveryStatus}</span></td>
        <td>${o.deliveryStatus === 'preparando' ? `<button class="btn sm" data-ds="${o.id}" data-v="en camino">Salió</button>` : ''}<button class="btn sm success" data-ds="${o.id}" data-v="entregado">Entregado</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">Sin entregas pendientes.</td></tr>'}</table>`;
    $$('.ocard', main).forEach((c) => c.addEventListener('click', () => POS.openEditor(Store.byId('orders', c.dataset.o), 'llevar')));
    $('#new-llevar', main).addEventListener('click', async () => {
      const v = await UI.form('Pedido para llevar', [{ key: 'name', label: 'Nombre del cliente' }, { key: 'phone', label: 'Teléfono', type: 'tel' }, POS.channelField()]);
      if (!v) return;
      const c = v.phone ? Customers.upsert({ name: v.name, phone: v.phone }) : null;
      POS.openEditor(POS.newOrder('llevar', { customer: { name: v.name, phone: v.phone }, customerId: c?.id || null, channel: v.channel }), 'llevar');
    });
    $('#new-dom', main).addEventListener('click', async () => {
      const ch = await UI.form('Canal del pedido', [POS.channelField()]);
      if (!ch) return;
      const c = await POS.customerForm();
      if (!c) return;
      POS.openEditor(POS.newOrder('domicilio', { customer: c, customerId: c.id, channel: ch.channel, deliveryFee: ch.channel === 'propio' ? Store.db.config.deliveryFee : 0 }), 'llevar');
    });
    $$('[data-driver]', main).forEach((i) => i.addEventListener('change', () => { Store.byId('orders', i.dataset.driver).driver = i.value; Store.save(false); }));
    $$('[data-ds]', main).forEach((b) => b.addEventListener('click', () => { const o = Store.byId('orders', b.dataset.ds); o.deliveryStatus = b.dataset.v; if (b.dataset.v === 'entregado') o.deliveredAt = nowISO(); Store.save(); App.render(); }));
  },

  /* Cliente con búsqueda por teléfono: reutiliza datos de pedidos anteriores. */
  customerForm(current = {}) {
    return new Promise((res) => {
      let out = null;
      const m = UI.modal({ title: 'Cliente a domicilio', body: `<form class="grid-form">
        <label class="fld">Teléfono<input name="phone" type="tel" required value="${esc(current.phone || '')}" list="cust-list" autocomplete="off"></label>
        <datalist id="cust-list">${Store.db.customers.map((c) => `<option value="${esc(c.phone)}">${esc(c.name)}</option>`).join('')}</datalist>
        <label class="fld">Nombre<input name="name" required value="${esc(current.name || '')}"></label>
        <label class="fld">Dirección<textarea name="address" rows="2" required>${esc(current.address || '')}</textarea></label>
        <label class="fld">Referencias<input name="refs" value="${esc(current.refs || '')}"></label></form>`, onClose: () => res(out), actions: [
        { label: 'Cancelar' },
        { label: 'Continuar', kind: 'primary', onClick: (w) => {
          const f = $('form', w); if (!f.reportValidity()) return false;
          out = { phone: f.phone.value.trim(), name: f.name.value.trim(), address: f.address.value.trim(), refs: f.refs.value.trim() };
          out.id = Customers.upsert(out).id;
          Store.save(false);
        } },
      ] });
      const f = $('form', m.el);
      f.phone.addEventListener('change', () => {
        const c = Store.db.customers.find((x) => x.phone === f.phone.value.trim());
        if (c) { f.name.value = c.name; f.address.value = c.address; f.refs.value = c.refs || ''; UI.toast('Cliente encontrado'); }
      });
    });
  },

  async editCustomer(o) {
    const c = o.type === 'domicilio' ? await POS.customerForm(o.customer || {}) : await Customers.pick();
    if (!c) return;
    const full = Store.byId('customers', c.id) || c;
    o.customerId = full.id;
    o.customer = { name: full.name, phone: full.phone || '', address: full.address || '', refs: full.refs || '' };
    Store.save(); App.render();
  },
  channelField() {
    return { key: 'channel', label: 'Canal', type: 'select', options: Store.db.config.channels.map((c) => ({ value: c.id, label: c.name + (c.commission ? ` (comisión ${c.commission}%)` : '') })) };
  },
};

App.register('mesas', (m) => POS.renderMesas(m));
App.register('llevar', (m) => POS.renderLlevar(m));
