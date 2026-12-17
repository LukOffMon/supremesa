/* Supremesa POS — cocina (KDS), caja/cortes e inventario */
'use strict';

/* ---------- Pantalla de cocina ---------- */
const KDS = {
  station: 'todas',
  beep() {
    try {
      const ctx = KDS.ctx || (KDS.ctx = new (window.AudioContext || window.webkitAudioContext)());
      [0, 0.18].forEach((d) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.15, ctx.currentTime + d); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + d + 0.15); o.start(ctx.currentTime + d); o.stop(ctx.currentTime + d + 0.16); });
    } catch { /* sin audio */ }
  },
  /* Minutos promedio de preparación de lo marcado como listo hoy. */
  avgPrep(from = todayStr()) {
    const t = [];
    Store.db.orders.forEach((o) => o.items.forEach((i) => { if (i.readyAt && i.sentAt && todayStr(new Date(i.readyAt)) >= from) t.push((new Date(i.readyAt) - new Date(i.sentAt)) / 60000); }));
    return t.length ? Math.round(t.reduce((a, b) => a + b, 0) / t.length) : 0;
  },
  render(main) {
    const open = Store.db.orders.filter((o) => o.status === 'abierta' || (o.status === 'pagada' && o.type !== 'mesa'));
    const tickets = [];
    open.forEach((o) => {
      const groups = {};
      o.items.filter((i) => i.sent && (i.kds === 'pendiente' || i.kds === 'preparando' || (i.cancelled && i.kds !== 'entregado' && i.kds !== 'listo')))
        .filter((i) => KDS.station === 'todas' || i.station === KDS.station)
        .forEach((i) => { (groups[i.sentAt] = groups[i.sentAt] || []).push(i); });
      Object.entries(groups).forEach(([at, items]) => { if (items.some((i) => !i.cancelled)) tickets.push({ o, at, items }); });
    });
    tickets.sort((a, b) => a.at.localeCompare(b.at));
    // Conteo total por platillo pendiente ("all day") y aviso sonoro de comandas nuevas.
    const allDay = {};
    tickets.forEach((t) => t.items.filter((i) => !i.cancelled && i.kds !== 'listo').forEach((i) => { allDay[i.name] = (allDay[i.name] || 0) + i.qty; }));
    const sig = tickets.map((t) => t.o.id + t.at).join();
    if (KDS.lastSig !== undefined && tickets.length && sig !== KDS.lastSig && tickets.length >= KDS.lastCount && Store.db.config.kdsSound) KDS.beep();
    KDS.lastSig = sig; KDS.lastCount = tickets.length;
    const recent = [];
    open.forEach((o) => o.items.filter((i) => i.kds === 'listo' && !i.cancelled && (KDS.station === 'todas' || i.station === KDS.station)).forEach((i) => recent.push({ o, i })));

    main.innerHTML = `<div class="topbar"><h2>Cocina</h2>
      <div class="tabs">${['todas', 'cocina', 'barra'].map((s) => `<button class="tab ${KDS.station === s ? 'on' : ''}" data-st="${s}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}</div>
      <div class="spacer"></div><span class="pill">${tickets.length} comandas</span><span class="pill">Prom. hoy ${KDS.avgPrep()} min</span></div>
      ${Object.keys(allDay).length ? `<div class="allday"><b>Total por preparar</b>${Object.entries(allDay).sort((a, b) => b[1] - a[1]).map(([n, q]) => `<span><em>${q}</em> ${esc(n)}</span>`).join('')}</div>` : ''}
      <div class="kds">${tickets.map((t) => {
        const mins = minutesSince(t.at);
        const lvl = mins >= 20 ? 'late' : mins >= 10 ? 'warn' : '';
        const allPrep = t.items.every((i) => i.cancelled || i.kds === 'preparando');
        return `<div class="kcard ${lvl}"><header><b>${esc(POS.tableLabel(t.o))}</b><span>${mins} min</span></header>
          <small>Folio ${t.o.folio} · ${fmtTime(t.at)} · ${esc(Store.byId('users', t.o.waiterId)?.name || '')}</small>
          <ul>${t.items.map((i) => `<li class="${i.cancelled ? 'cancelled' : i.kds}" data-ki="${t.o.id}|${i.id}"><b>${i.qty}×</b> ${esc(i.name)}${i.mods?.length ? `<small>${i.mods.map((m) => esc(modName(m))).join(', ')}</small>` : ''}${i.notes ? `<small class="note">${esc(i.notes)}</small>` : ''}${i.cancelled ? '<small class="note">CANCELADO</small>' : ''}</li>`).join('')}</ul>
          <footer>${allPrep ? '' : `<button class="btn" data-kall="${t.o.id}|${t.at}|preparando">Preparando</button>`}<button class="btn success" data-kall="${t.o.id}|${t.at}|listo">Listo</button></footer></div>`;
      }).join('') || '<p class="empty big">Sin comandas pendientes 🎉</p>'}</div>
      ${recent.length ? `<h3 class="sec">Listos para entregar</h3><div class="chips">${recent.map(({ o, i }) => `<button class="chip" data-served="${o.id}|${i.id}">${esc(POS.tableLabel(o))}: ${i.qty}× ${esc(i.name)} ✓</button>`).join('')}</div>` : ''}`;

    // En celular: comandas arriba y «listos para entregar» abajo, cada zona con su desplazamiento.
    if (Split.phone()) {
      const box = document.createElement('div'); box.className = 'vsplit kdsplit';
      const head = document.createElement('div'); head.className = 'vhead';
      head.append(...[$('.topbar', main), $('.allday', main)].filter(Boolean));
      const pa = document.createElement('div'); pa.className = 'pa'; pa.append($('.kds', main));
      const pb = document.createElement('div'); pb.className = 'pb';
      const chips = $('.chips', main);
      $('h3.sec', main)?.remove();
      if (chips) pb.append(chips); else pb.innerHTML = '<p class="empty">Nada listo para entregar.</p>';
      box.append(head, pa);
      box.insertAdjacentHTML('beforeend', Split.gripHTML(`<b>Listos para entregar</b> · ${recent.length}`));
      box.append(pb);
      main.innerHTML = ''; main.append(box); main.classList.add('fit');
      Split.bind(box, 'cocina');
    }
    $$('[data-st]', main).forEach((b) => b.addEventListener('click', () => { KDS.station = b.dataset.st; App.render(); }));
    $$('[data-ki]', main).forEach((li) => li.addEventListener('click', () => {
      const [oid, iid] = li.dataset.ki.split('|');
      const i = Store.byId('orders', oid).items.find((x) => x.id === iid);
      if (i.cancelled) i.kds = 'entregado'; // acuse de cancelación
      else i.kds = i.kds === 'pendiente' ? 'preparando' : 'listo';
      if (i.kds === 'listo') i.readyAt = nowISO();
      Store.save(); App.render();
    }));
    $$('[data-kall]', main).forEach((b) => b.addEventListener('click', () => {
      const [oid, at, st] = b.dataset.kall.split('|');
      Store.byId('orders', oid).items.filter((i) => i.sentAt === at && (KDS.station === 'todas' || i.station === KDS.station)).forEach((i) => {
        if (i.cancelled) { i.kds = 'entregado'; return; }
        if (i.kds === 'pendiente' || i.kds === 'preparando') { i.kds = st; if (st === 'listo') i.readyAt = nowISO(); }
      });
      Store.save(); App.render();
    }));
    $$('[data-served]', main).forEach((b) => b.addEventListener('click', () => {
      const [oid, iid] = b.dataset.served.split('|');
      Store.byId('orders', oid).items.find((x) => x.id === iid).kds = 'entregado';
      Store.save(); App.render();
    }));
  },
};

/* ---------- Caja: turnos, movimientos y cortes ---------- */
const Caja = {
  async openShift() {
    const v = await UI.form('Abrir caja', [{ key: 'initialCash', label: 'Fondo inicial en efectivo', type: 'number', step: '0.01', default: 1000 }]);
    if (!v) return false;
    Store.db.shifts.push({ id: uid('s'), openedAt: nowISO(), openedBy: App.user.id, initialCash: round2(v.initialCash || 0), movements: [], closedAt: null });
    Store.audit(App.user.id, 'abrir_caja', money(v.initialCash));
    Store.save(); UI.toast('Caja abierta'); App.render();
    return true;
  },

  summary(shift) {
    const orders = Store.db.orders.filter((o) => o.shiftId === shift.id && o.status === 'pagada');
    const byMethod = {};
    let tips = 0, gross = 0, disc = 0, iva = 0, cashTips = 0;
    orders.forEach((o) => {
      gross += Calc.subtotal(o); disc += Calc.discountAmount(o); iva += Calc.breakdown(o).iva;
      o.payments.forEach((p) => { byMethod[p.method] = round2((byMethod[p.method] || 0) + p.amount); tips += p.tip || 0; if (p.method === 'efectivo') cashTips += p.tip || 0; });
    });
    const sales = round2(orders.reduce((s, o) => s + Calc.grandTotal(o), 0));
    const inMov = round2(shift.movements.filter((m) => m.type === 'entrada').reduce((s, m) => s + m.amount, 0));
    const outMov = round2(shift.movements.filter((m) => m.type === 'salida').reduce((s, m) => s + m.amount, 0));
    const expectedCash = round2(shift.initialCash + (byMethod.efectivo || 0) + cashTips + inMov - outMov);
    const cancelled = Store.db.orders.filter((o) => o.status === 'cancelada' && o.closedAt >= shift.openedAt && (!shift.closedAt || o.closedAt <= shift.closedAt) && o.items.length);
    return { orders: orders.length, sales, gross: round2(gross), disc: round2(disc), iva: round2(iva), tips: round2(tips), cashTips: round2(cashTips), byMethod, inMov, outMov, expectedCash, cancelled: cancelled.length, avg: orders.length ? round2(sales / orders.length) : 0 };
  },

  reportHTML(shift, s, kind, counted) {
    const c = Store.db.config;
    const row = (l, v) => `<tr><td>${l}</td><td class="r">${v}</td></tr>`;
    return `<div class="tk"><h3>${esc(c.businessName)}</h3><p><b>CORTE ${kind}</b><br>Apertura: ${fmtDateTime(shift.openedAt)}<br>${shift.closedAt ? 'Cierre: ' + fmtDateTime(shift.closedAt) : 'Emitido: ' + fmtDateTime(nowISO())}</p>
      <table>${row('Cuentas cobradas', s.orders)}${row('Venta bruta', money(s.gross))}${row('Descuentos', '-' + money(s.disc))}${row('Venta neta', money(s.sales))}${row('IVA incluido', money(s.iva))}${row('Ticket promedio', money(s.avg))}${row('Propinas', money(s.tips))}${row('Cuentas canceladas', s.cancelled)}</table><hr>
      <table>${Object.entries(s.byMethod).map(([k, v]) => row(k, money(v))).join('')}</table><hr>
      <table>${row('Fondo inicial', money(shift.initialCash))}${row('Entradas', money(s.inMov))}${row('Salidas', '-' + money(s.outMov))}${row('Efectivo esperado', money(s.expectedCash))}
      ${counted != null ? row('Efectivo contado', money(counted)) + row('<b>Diferencia</b>', `<b>${money(counted - s.expectedCash)}</b>`) : ''}</table></div>`;
  },

  render(main) {
    const shift = App.currentShift();
    const past = Store.db.shifts.filter((s) => s.closedAt).slice(-10).reverse();
    past.forEach((s) => { if (!s.z) s.z = Caja.summary(s); if (s.countedCash == null) s.countedCash = s.z.expectedCash; });
    if (!shift) {
      main.innerHTML = `<div class="topbar"><h2>Caja y cortes</h2></div>
        <div class="panel center"><p>La caja está cerrada. Ábrela para empezar a cobrar.</p><button class="btn primary big" id="open">Abrir caja</button></div>
        ${Caja.pastHTML(past)}`;
      $('#open', main).addEventListener('click', () => Caja.openShift());
      Caja.bindPast(main);
      return;
    }
    const s = Caja.summary(shift);
    const openOrders = Store.db.orders.filter((o) => o.status === 'abierta');
    main.innerHTML = `<div class="topbar"><h2>Caja y cortes</h2><span class="pill ok">Turno abierto desde ${fmtTime(shift.openedAt)}</span><div class="spacer"></div>
      <button class="btn" id="in">+ Entrada</button><button class="btn" id="out">− Salida / gasto</button><button class="btn" id="x">Corte X</button><button class="btn danger" id="z">Corte Z (cerrar)</button></div>
      <div class="kpis">
        <div class="kpi"><span>Venta neta</span><b>${money(s.sales)}</b></div>
        <div class="kpi"><span>Cuentas</span><b>${s.orders}</b></div>
        <div class="kpi"><span>Ticket promedio</span><b>${money(s.avg)}</b></div>
        <div class="kpi"><span>Propinas</span><b>${money(s.tips)}</b></div>
        <div class="kpi"><span>Efectivo en caja</span><b>${money(s.expectedCash)}</b></div>
        <div class="kpi"><span>Cuentas abiertas</span><b>${openOrders.length}</b></div>
      </div>
      <div class="two">
        <div class="panel"><h3>Por forma de pago</h3><table class="tbl">${Object.entries(s.byMethod).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r">${money(v)}</td></tr>`).join('') || '<tr><td class="empty">Sin cobros todavía</td></tr>'}</table></div>
        <div class="panel"><h3>Movimientos de efectivo</h3><table class="tbl"><tr><th>Hora</th><th>Tipo</th><th>Concepto</th><th class="r">Monto</th></tr>
          <tr><td>${fmtTime(shift.openedAt)}</td><td>Fondo</td><td>Fondo inicial</td><td class="r">${money(shift.initialCash)}</td></tr>
          ${shift.movements.map((m) => `<tr><td>${fmtTime(m.at)}</td><td>${m.type}</td><td>${esc(m.reason)}</td><td class="r">${m.type === 'salida' ? '-' : ''}${money(m.amount)}</td></tr>`).join('')}</table></div>
      </div>
      <h3 class="sec">Cuentas cobradas en el turno</h3>
      <table class="tbl"><tr><th>Folio</th><th>Origen</th><th>Cierre</th><th>Pago</th><th class="r">Total</th><th></th></tr>
      ${Store.db.orders.filter((o) => o.shiftId === shift.id && o.status === 'pagada').slice().reverse().map((o) => `<tr><td>${o.folio}</td><td>${esc(POS.tableLabel(o))}</td><td>${fmtTime(o.closedAt)}</td><td>${[...new Set(o.payments.map((p) => p.method))].join(', ')}</td><td class="r">${money(Calc.grandTotal(o))}</td><td><button class="btn sm" data-rp="${o.id}">Reimprimir</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Sin cuentas cobradas.</td></tr>'}</table>
      ${Caja.pastHTML(past)}`;

    const mov = (type) => async () => {
      const v = await UI.form(type === 'entrada' ? 'Entrada de efectivo' : 'Salida de efectivo', [{ key: 'amount', label: 'Monto', type: 'number', step: '0.01', required: true }, { key: 'reason', label: 'Concepto', required: true }]);
      if (!v || !(v.amount > 0)) return;
      shift.movements.push({ type, amount: round2(v.amount), reason: v.reason, at: nowISO(), by: App.user.id });
      Store.audit(App.user.id, 'mov_caja', `${type} ${money(v.amount)} ${v.reason}`);
      Store.save(); App.render();
    };
    $('#in', main).addEventListener('click', mov('entrada'));
    $('#out', main).addEventListener('click', mov('salida'));
    $('#x', main).addEventListener('click', () => {
      const html = Caja.reportHTML(shift, s, 'X (parcial)');
      UI.modal({ title: 'Corte X', body: html, actions: [{ label: 'Cerrar' }, { label: 'Imprimir', kind: 'primary', onClick: () => UI.printHTML(html) }] });
    });
    $('#z', main).addEventListener('click', async () => {
      if (openOrders.length) return UI.toast(`Hay ${openOrders.length} cuenta(s) abiertas. Cóbralas o cancélalas antes del corte Z.`, 'err');
      const v = await UI.form('Corte Z: arqueo', [{ key: 'counted', label: `Efectivo contado (esperado ${money(s.expectedCash)})`, type: 'number', step: '0.01', required: true }, { key: 'notes', label: 'Observaciones', type: 'textarea' }]);
      if (!v) return;
      shift.closedAt = nowISO(); shift.closedBy = App.user.id; shift.countedCash = round2(v.counted); shift.notes = v.notes;
      shift.z = Caja.summary(shift);
      Store.audit(App.user.id, 'corte_z', `Esperado ${money(s.expectedCash)} contado ${money(v.counted)}`);
      Store.save();
      const html = Caja.reportHTML(shift, shift.z, 'Z', shift.countedCash);
      UI.modal({ title: 'Corte Z realizado', body: html, actions: [{ label: 'Cerrar' }, { label: 'Imprimir', kind: 'primary', onClick: () => UI.printHTML(html) }] });
      App.render();
    });
    $$('[data-rp]', main).forEach((b) => b.addEventListener('click', () => POS.printTicket(Store.byId('orders', b.dataset.rp))));
    Caja.bindPast(main);
  },

  pastHTML(past) {
    if (!past.length) return '';
    return `<h3 class="sec">Cortes anteriores</h3><table class="tbl"><tr><th>Apertura</th><th>Cierre</th><th class="r">Venta</th><th class="r">Esperado</th><th class="r">Contado</th><th class="r">Diferencia</th><th></th></tr>
      ${past.map((s) => { const d = round2(s.countedCash - s.z.expectedCash); return `<tr><td>${fmtDateTime(s.openedAt)}</td><td>${fmtDateTime(s.closedAt)}</td><td class="r">${money(s.z.sales)}</td><td class="r">${money(s.z.expectedCash)}</td><td class="r">${money(s.countedCash)}</td><td class="r ${d < 0 ? 'neg' : d > 0 ? 'pos' : ''}">${money(d)}</td><td><button class="btn sm" data-z="${s.id}">Ver</button></td></tr>`; }).join('')}</table>`;
  },
  bindPast(main) {
    $$('[data-z]', main).forEach((b) => b.addEventListener('click', () => {
      const s = Store.byId('shifts', b.dataset.z); const html = Caja.reportHTML(s, s.z, 'Z', s.countedCash);
      UI.modal({ title: 'Corte Z', body: html, actions: [{ label: 'Cerrar' }, { label: 'Imprimir', kind: 'primary', onClick: () => UI.printHTML(html) }] });
    }));
  },
};

/* ---------- Inventario ---------- */
const Inventory = {
  filter: '',
  consume(order) {
    const at = nowISO();
    order.items.filter((i) => !i.cancelled).forEach((i) => {
      // Receta del producto más la de cada componente de paquete (modificadores ligados a un producto).
      const recipe = [...(Store.byId('products', i.productId)?.recipe || []), ...(i.mods || []).filter((m) => m.productId).flatMap((m) => (Store.byId('products', m.productId)?.recipe || []).map((r) => ({ ...r, qty: r.qty * (m.qty || 1) })))];
      recipe.forEach((r) => {
        const ins = Store.byId('insumos', r.insumoId);
        if (!ins) return;
        const q = round2(r.qty * i.qty * 1000) / 1000;
        ins.stock = Math.round((ins.stock - q) * 1000) / 1000;
        Store.db.invLog.push({ id: uid('mv'), at, insumoId: ins.id, type: 'venta', qty: -q, ref: 'Folio ' + order.folio, by: App.user.id });
      });
    });
  },
  move(ins, type, qty, ref, cost) {
    ins.stock = Math.round((ins.stock + qty) * 1000) / 1000;
    if (type === 'compra' && cost > 0) ins.cost = cost;
    Store.db.invLog.push({ id: uid('mv'), at: nowISO(), insumoId: ins.id, type, qty, ref, by: App.user.id });
    Store.audit(App.user.id, 'inventario_' + type, `${ins.name} ${qty} ${ins.unit}`);
  },
  render(main) {
    const q = Inventory.filter.toLowerCase();
    const list = Store.db.insumos.filter((i) => i.name.toLowerCase().includes(q));
    const value = Store.db.insumos.reduce((s, i) => s + Math.max(0, i.stock) * i.cost, 0);
    main.innerHTML = `<div class="topbar"><h2>Inventario</h2><input class="inline" id="isearch" placeholder="Buscar insumo…" value="${esc(Inventory.filter)}"><div class="spacer"></div>
      <span class="pill">Valor: ${money(value)}</span><button class="btn" id="kardex">Movimientos</button><button class="btn primary" id="newins">+ Insumo</button></div>
      <table class="tbl"><tr><th>Insumo</th><th>Unidad</th><th class="r">Existencia</th><th class="r">Mínimo</th><th class="r">Costo unitario</th><th></th></tr>
      ${list.map((i) => `<tr class="${i.stock <= i.min ? 'lowrow' : ''}"><td>${esc(i.name)} ${i.stock <= i.min ? '<span class="st late">Reordenar</span>' : ''}</td><td>${esc(i.unit)}</td><td class="r">${i.stock}</td><td class="r">${i.min}</td><td class="r">${money(i.cost)}</td>
        <td class="nowrap"><button class="btn sm" data-in="${i.id}">Entrada</button><button class="btn sm" data-adj="${i.id}">Ajuste</button><button class="btn sm ghost" data-ed="${i.id}">Editar</button></td></tr>`).join('')}</table>`;
    const s = $('#isearch', main);
    s.addEventListener('input', () => { Inventory.filter = s.value; App.render(); const n = $('#isearch'); n.focus(); n.setSelectionRange(s.value.length, s.value.length); });
    $('#newins', main).addEventListener('click', () => Inventory.edit(null));
    $$('[data-ed]', main).forEach((b) => b.addEventListener('click', () => Inventory.edit(Store.byId('insumos', b.dataset.ed))));
    $$('[data-in]', main).forEach((b) => b.addEventListener('click', async () => {
      const ins = Store.byId('insumos', b.dataset.in);
      const v = await UI.form(`Entrada / compra: ${ins.name}`, [{ key: 'qty', label: `Cantidad (${ins.unit})`, type: 'number', step: '0.001', required: true }, { key: 'cost', label: 'Costo unitario', type: 'number', step: '0.01', default: ins.cost }, { key: 'ref', label: 'Proveedor / factura' }]);
      if (!v || !(v.qty > 0)) return;
      Inventory.move(ins, 'compra', v.qty, v.ref || 'Compra', v.cost); Store.save(); App.render();
    }));
    $$('[data-adj]', main).forEach((b) => b.addEventListener('click', async () => {
      const ins = Store.byId('insumos', b.dataset.adj);
      const v = await UI.form(`Ajuste por conteo físico: ${ins.name}`, [{ key: 'real', label: `Existencia real (${ins.unit}). Sistema: ${ins.stock}`, type: 'number', step: '0.001', required: true }, { key: 'ref', label: 'Motivo (merma, conteo, caducidad…)', required: true }]);
      if (!v) return;
      const diff = Math.round((v.real - ins.stock) * 1000) / 1000;
      if (diff) { Inventory.move(ins, 'ajuste', diff, v.ref); Store.save(); App.render(); }
    }));
    $('#kardex', main).addEventListener('click', () => {
      const rows = Store.db.invLog.slice(-300).reverse();
      UI.modal({ title: 'Movimientos de inventario', wide: true, body: `<table class="tbl"><tr><th>Fecha</th><th>Insumo</th><th>Tipo</th><th class="r">Cantidad</th><th>Referencia</th></tr>${rows.map((r) => `<tr><td>${fmtDateTime(r.at)}</td><td>${esc(Store.byId('insumos', r.insumoId)?.name || '—')}</td><td>${r.type}</td><td class="r ${r.qty < 0 ? 'neg' : 'pos'}">${r.qty}</td><td>${esc(r.ref)}</td></tr>`).join('') || '<tr><td class="empty" colspan="5">Sin movimientos</td></tr>'}</table>` });
    });
  },
  async edit(ins) {
    const v = await UI.form(ins ? 'Editar insumo' : 'Nuevo insumo', [
      { key: 'name', label: 'Nombre', required: true },
      { key: 'unit', label: 'Unidad (kg, l, pz…)', required: true, default: 'pz' },
      ...(ins ? [] : [{ key: 'stock', label: 'Existencia inicial', type: 'number', step: '0.001', default: 0 }]),
      { key: 'min', label: 'Existencia mínima', type: 'number', step: '0.001', default: 0 },
      { key: 'cost', label: 'Costo unitario', type: 'number', step: '0.01', default: 0 },
    ], ins || {});
    if (!v) return;
    if (ins) Object.assign(ins, v); else Store.db.insumos.push({ id: uid('i'), ...v });
    Store.save(); App.render();
  },
};

App.register('cocina', (m) => KDS.render(m));
App.register('caja', (m) => Caja.render(m));
App.register('inventario', (m) => Inventory.render(m));
