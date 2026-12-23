/* Supremesa POS — menú, reportes, usuarios y configuración */
'use strict';

/* ---------- Menú: productos, categorías, modificadores ---------- */
const Catalog = {
  tab: 'productos',
  render(main) {
    const db = Store.db;
    const tabs = [['productos', 'Productos'], ['categorias', 'Categorías'], ['modificadores', 'Modificadores y paquetes'], ['promociones', 'Promociones']];
    let body = '';
    if (Catalog.tab === 'productos') {
      body = `<p class="muted">“Disponibles” controla los agotados: escribe cuántas porciones quedan (0 = agotado) o déjalo vacío para no limitar.</p><table class="tbl"><tr><th>Producto</th><th>Categoría</th><th class="r">Precio</th><th class="r">Costo receta</th><th class="r">Margen</th><th>Disponibles</th><th>Activo</th><th></th></tr>
        ${db.products.map((p) => {
          const c = Store.byId('categories', p.catId); const cost = Catalog.recipeCost(p); const mg = p.price ? Math.round((1 - cost / (p.price / (1 + db.config.ivaRate))) * 100) : 0;
          return `<tr class="${p.active ? '' : 'off'}"><td>${esc(p.name)}</td><td><i class="dot" style="background:${c?.color}"></i> ${esc(c?.name || '—')}</td><td class="r">${money(p.price)}</td><td class="r">${money(cost)}</td><td class="r ${mg < 60 ? 'neg' : ''}">${cost ? mg + '%' : '—'}</td><td><input class="num ${p.limit === 0 ? 'zero' : ''}" type="number" min="0" placeholder="∞" value="${p.limit ?? ''}" data-lim="${p.id}" aria-label="Disponibles de ${esc(p.name)}"></td><td>${p.active ? 'Sí' : 'No'}</td><td><button class="btn sm" data-ep="${p.id}">Editar</button></td></tr>`;
        }).join('')}</table>`;
    } else if (Catalog.tab === 'promociones') {
      const dn = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
      body = `<p class="muted">Se aplican solas al agregar el producto dentro del día y horario indicados. El ticket y la pantalla del cliente muestran el ahorro.</p><table class="tbl"><tr><th>Promoción</th><th>Tipo</th><th>Aplica a</th><th>Días</th><th>Horario</th><th>Activa</th><th></th></tr>${(db.promotions || []).map((pr) => `<tr class="${pr.active ? '' : 'off'}"><td><b>${esc(pr.name)}</b></td><td>${pr.type === '2x1' ? '2x1' : pr.value + '% de descuento'}</td><td>${[...pr.catIds.map((id) => Store.byId('categories', id)?.name), ...pr.productIds.map((id) => Store.byId('products', id)?.name)].filter(Boolean).map(esc).join(', ')}</td><td>${pr.days.map((d) => dn[d]).join(' ')}</td><td>${pr.from}–${pr.to}</td><td>${pr.active ? 'Sí' : 'No'}</td><td><button class="btn sm" data-epr="${pr.id}">Editar</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">Sin promociones.</td></tr>'}</table>`;
    } else if (Catalog.tab === 'categorias') {
      body = `<table class="tbl"><tr><th>Categoría</th><th>Área de preparación</th><th>Productos</th><th></th></tr>${db.categories.map((c) => `<tr><td><i class="dot" style="background:${c.color}"></i> ${esc(c.name)}</td><td>${c.station}</td><td>${db.products.filter((p) => p.catId === c.id).length}</td><td><button class="btn sm" data-ec="${c.id}">Editar</button></td></tr>`).join('')}</table>`;
    } else {
      body = `<table class="tbl"><tr><th>Grupo</th><th>Reglas</th><th>Opciones</th><th></th></tr>${db.modGroups.map((g) => `<tr><td>${esc(g.name)}</td><td>${esc(QrCore.limitText(QrCore.rules(null, g)))}${g.repeat ? ' · repetibles' : ''}${g.extra && g.free !== undefined ? ` · ${g.free} incl., extra +${money(g.extra)}` : ''}</td><td>${g.options.map((o) => (o.off ? '<s>' : '') + esc(o.name) + (o.price ? ` (+${money(o.price)})` : '') + (o.off ? '</s>' : '')).join(', ')}</td><td><button class="btn sm" data-em="${g.id}">Editar</button></td></tr>`).join('')}</table>`;
    }
    main.innerHTML = `<div class="topbar"><h2>Menú</h2><div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${Catalog.tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div><div class="spacer"></div>${Catalog.tab === 'productos' ? '<button class="btn" id="pegar">Pegar lista</button>' : ''}<button class="btn primary" id="new">+ Nuevo</button></div>${body}`;
    $('#pegar', main)?.addEventListener('click', () => Lista.dialogo());
    $$('[data-tab]', main).forEach((b) => b.addEventListener('click', () => { Catalog.tab = b.dataset.tab; App.render(); }));
    $('#new', main).addEventListener('click', () => (Catalog.tab === 'productos' && !db.categories.length) ? UI.toast('Primero crea una categoría', 'err') : ({ productos: Catalog.editProduct, categorias: Catalog.editCategory, modificadores: Catalog.editMods, promociones: Catalog.editPromo })[Catalog.tab](null));
    $$('[data-epr]', main).forEach((b) => b.addEventListener('click', () => Catalog.editPromo(Store.byId('promotions', b.dataset.epr))));
    $$('[data-lim]', main).forEach((inp) => inp.addEventListener('change', () => { const p = Store.byId('products', inp.dataset.lim); p.limit = inp.value === '' ? null : Math.max(0, Math.round(Number(inp.value))); Store.save(); UI.toast(p.limit === 0 ? `${p.name}: agotado` : p.limit === null ? `${p.name}: sin límite` : `${p.name}: quedan ${p.limit}`); }));
    $$('[data-ep]', main).forEach((b) => b.addEventListener('click', () => Catalog.editProduct(Store.byId('products', b.dataset.ep))));
    $$('[data-ec]', main).forEach((b) => b.addEventListener('click', () => Catalog.editCategory(Store.byId('categories', b.dataset.ec))));
    $$('[data-em]', main).forEach((b) => b.addEventListener('click', () => Catalog.editMods(Store.byId('modGroups', b.dataset.em))));
  },
  async editPromo(pr) {
    const db = Store.db, dn = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const m = UI.modal({ title: pr ? 'Editar promoción' : 'Nueva promoción', wide: true, body: `<form class="grid-form">
      <label class="fld">Nombre (se ve en ticket)<input name="name" required value="${esc(pr?.name || '')}"></label>
      <label class="fld">Tipo<select name="type"><option value="2x1" ${pr?.type === '2x1' ? 'selected' : ''}>2x1</option><option value="pct" ${pr?.type === 'pct' ? 'selected' : ''}>% de descuento</option></select></label>
      <label class="fld">Porcentaje (solo para % de descuento)<input name="value" type="number" min="0" max="100" value="${pr?.value ?? 15}"></label>
      <label class="chk"><input type="checkbox" name="active" ${pr?.active !== false ? 'checked' : ''}> Activa</label>
      <label class="fld">Desde<input name="from" type="time" value="${pr?.from || '00:00'}"></label><label class="fld">Hasta<input name="to" type="time" value="${pr?.to || '23:59'}"></label>
      <fieldset class="span2"><legend>Días</legend>${dn.map((d, k) => `<label class="chk"><input type="checkbox" name="day" value="${k}" ${!pr || pr.days.includes(k) ? 'checked' : ''}> ${d}</label>`).join('')}</fieldset>
      <fieldset class="span2"><legend>Categorías completas</legend>${db.categories.map((c) => `<label class="chk"><input type="checkbox" name="cat" value="${c.id}" ${pr?.catIds.includes(c.id) ? 'checked' : ''}> ${esc(c.name)}</label>`).join('')}</fieldset>
      <fieldset class="span2"><legend>O productos específicos</legend><div class="chkgrid">${db.products.map((p) => `<label class="chk"><input type="checkbox" name="prod" value="${p.id}" ${pr?.productIds.includes(p.id) ? 'checked' : ''}> ${esc(p.name)}</label>`).join('')}</div></fieldset></form>`, actions: [
      ...(pr ? [{ label: 'Eliminar', kind: 'danger', onClick: () => { db.promotions = db.promotions.filter((x) => x !== pr); Store.save(); App.render(); } }] : []),
      { label: 'Cancelar' },
      { label: 'Guardar', kind: 'primary', onClick: (w) => {
        const f = $('form', w); if (!f.reportValidity()) return false;
        const data = { name: f.name.value.trim(), type: f.type.value, value: Math.min(100, Math.max(0, Number(f.value.value) || 0)), active: f.active.checked, from: f.from.value, to: f.to.value,
          days: $$('[name=day]:checked', f).map((x) => Number(x.value)), catIds: $$('[name=cat]:checked', f).map((x) => x.value), productIds: $$('[name=prod]:checked', f).map((x) => x.value) };
        if (!data.days.length || (!data.catIds.length && !data.productIds.length)) { UI.toast('Elige al menos un día y a qué aplica', 'err'); return false; }
        if (pr) Object.assign(pr, data); else db.promotions.push({ id: uid('pr'), ...data });
        Store.save(); App.render();
      } },
    ] });
  },
  recipeCost(p) { return round2((p.recipe || []).reduce((s, r) => s + (Store.byId('insumos', r.insumoId)?.cost || 0) * r.qty, 0)); },

  editProduct(p) {
    const db = Store.db;
    const recipe = (p?.recipe || []).map((r) => ({ ...r }));
    const m = UI.modal({ title: p ? 'Editar producto' : 'Nuevo producto', wide: true, body: `<form class="grid-form">
      <label class="fld">Nombre<input name="name" required value="${esc(p?.name || '')}"></label>
      <label class="fld">Precio (${db.config.pricesIncludeIva ? 'con IVA' : 'sin IVA'})<input name="price" type="number" step="0.01" min="0" required value="${p?.price ?? ''}"></label>
      <label class="fld">Categoría<select name="catId">${db.categories.map((c) => `<option value="${c.id}" ${p?.catId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label class="chk"><input type="checkbox" name="active" ${p?.active !== false ? 'checked' : ''}> Activo (visible en la comanda)</label>
      <fieldset class="span2"><legend>Opciones del platillo</legend>
        <p class="muted small">Marca los grupos que aplican. Si este platillo necesita otras reglas que el grupo (p. ej. la quesadilla lleva hasta 3 guisados y la gordita 1), escríbelas aquí; vacío = como el grupo.</p>
        <div class="mgcfg">${db.modGroups.map((g) => { const c = p?.modCfg?.[g.id] || {}; const on = p?.modGroups?.includes(g.id); return `<div class="mgrow ${on ? 'on' : ''}"><label class="chk"><input type="checkbox" name="mg" value="${g.id}" ${on ? 'checked' : ''}> <b>${esc(g.name)}</b> <small class="muted">${esc(QrCore.limitText(QrCore.rules(null, g)))} · ${g.options.length} opciones</small></label>
          <div class="ov"><label>Mín<input type="number" min="0" data-ov="${g.id}|min" value="${c.min ?? ''}" placeholder="${g.min}"></label><label>Máx<input type="number" min="0" data-ov="${g.id}|max" value="${c.max ?? ''}" placeholder="${g.max || '∞'}"></label><label>Incluidos<input type="number" min="0" data-ov="${g.id}|free" value="${c.free ?? ''}" placeholder="${g.free ?? 'todos'}"></label><label>Extra $<input type="number" min="0" step="0.5" data-ov="${g.id}|extra" value="${c.extra ?? ''}" placeholder="${g.extra || 0}"></label></div></div>`; }).join('')}</div></fieldset>
      <fieldset class="span2"><legend>Receta (descuenta inventario al vender)</legend><div id="rec"></div>
        <div class="row gap"><select id="rins">${db.insumos.map((i) => `<option value="${i.id}">${esc(i.name)} (${esc(i.unit)})</option>`).join('')}</select><input id="rqty" type="number" step="0.001" placeholder="Cantidad" class="num"><button type="button" class="btn sm" id="radd">Agregar</button></div></fieldset>
      </form>`, actions: [
      ...(p ? [{ label: 'Eliminar', kind: 'danger', onClick: () => {
        if (db.orders.some((o) => o.status === 'abierta' && o.items.some((i) => i.productId === p.id))) { UI.toast('Está en cuentas abiertas; mejor desactívalo', 'err'); return false; }
        db.products = db.products.filter((x) => x.id !== p.id); Store.save(); App.render();
      } }] : []),
      { label: 'Cancelar' },
      { label: 'Guardar', kind: 'primary', onClick: (w) => {
        const f = $('form', w); if (!f.reportValidity()) return false;
        const modGroups = $$('[name=mg]:checked', f).map((x) => x.value);
        const modCfg = {};
        $$('[data-ov]', f).forEach((x) => { const [gid, k] = x.dataset.ov.split('|'); if (!modGroups.includes(gid) || x.value === '') return; (modCfg[gid] = modCfg[gid] || {})[k] = Math.max(0, Number(x.value)); });
        const data = { name: f.name.value.trim(), price: round2(Number(f.price.value)), catId: f.catId.value, active: f.active.checked, modGroups, modCfg, recipe };
        if (p) Object.assign(p, data); else db.products.push({ id: uid('p'), ...data });
        Store.save(); App.render();
      } },
    ] });
    $$('[name=mg]', m.el).forEach((x) => x.addEventListener('change', () => x.closest('.mgrow').classList.toggle('on', x.checked)));
    const draw = () => {
      $('#rec', m.el).innerHTML = recipe.length ? `<table class="tbl">${recipe.map((r, k) => { const i = Store.byId('insumos', r.insumoId); return `<tr><td>${esc(i?.name || '?')}</td><td class="r">${r.qty} ${esc(i?.unit || '')}</td><td class="r">${money((i?.cost || 0) * r.qty)}</td><td><button type="button" class="icon-btn" data-rr="${k}">✕</button></td></tr>`; }).join('')}</table>` : '<p class="muted">Sin receta</p>';
      $$('[data-rr]', m.el).forEach((b) => b.addEventListener('click', () => { recipe.splice(Number(b.dataset.rr), 1); draw(); }));
    };
    $('#radd', m.el).addEventListener('click', () => {
      const qty = Number($('#rqty', m.el).value); if (!(qty > 0)) return UI.toast('Cantidad inválida', 'err');
      const id = $('#rins', m.el).value; const ex = recipe.find((r) => r.insumoId === id);
      if (ex) ex.qty = qty; else recipe.push({ insumoId: id, qty });
      $('#rqty', m.el).value = ''; draw();
    });
    draw();
  },

  async editCategory(c) {
    const v = await UI.form(c ? 'Editar categoría' : 'Nueva categoría', [
      { key: 'name', label: 'Nombre', required: true },
      { key: 'color', label: 'Color', type: 'color', default: '#3b82f6' },
      { key: 'station', label: 'Se prepara en', type: 'select', options: [{ value: 'cocina', label: 'Cocina' }, { value: 'barra', label: 'Barra' }] },
      ...(c ? [{ key: 'delete', label: 'Eliminar categoría (solo si no tiene productos)', type: 'checkbox' }] : []),
    ], c || {});
    if (!v) return;
    if (c && v.delete) {
      if (Store.db.products.some((p) => p.catId === c.id)) return UI.toast('La categoría tiene productos', 'err');
      Store.db.categories = Store.db.categories.filter((x) => x.id !== c.id);
    } else { delete v.delete; if (c) Object.assign(c, v); else Store.db.categories.push({ id: uid('c'), ...v }); }
    Store.save(); App.render();
  },

  async editMods(g) {
    const optTxt = (o) => `${o.name} = ${o.price || 0}${o.productId ? ' > ' + (Store.byId('products', o.productId)?.name || '') : ''}${o.off ? ' (agotado)' : ''}`;
    const v = await UI.form(g ? 'Editar grupo de opciones' : 'Nuevo grupo de opciones', [
      { key: 'name', label: 'Nombre del grupo (lo ve el mesero: Guisado, Carne, Salsa…)', required: true },
      { key: 'min', label: 'Mínimo a elegir (0 = opcional, 1 = obligatorio)', type: 'number', default: 0 },
      { key: 'max', label: 'Máximo a elegir (0 = sin límite)', type: 'number', default: 1 },
      { key: 'repeat', label: 'Se puede repetir una opción (doble papas)', type: 'checkbox' },
      { key: 'free', label: 'Incluidos en el precio (vacío = todos)', type: 'number', blank: true },
      { key: 'extra', label: 'Costo de cada uno extra', type: 'number', default: 0 },
      { key: 'options', label: 'Opciones, una por línea: Nombre = precio. Agrega «(agotado)» para ocultarla hoy. Para paquetes: > nombre exacto del producto (descuenta su receta).', type: 'textarea' },
    ], g ? { ...g, free: g.free ?? '', options: g.options.map(optTxt).join('\n') } : {});
    if (!v) return;
    let missing = '';
    const AG = /\(agotado\)/ig;
    const options = String(v.options || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const off = AG.test(l); AG.lastIndex = 0; l = l.replace(AG, '').trim();
      const [left, link] = l.split('>'); const [n, pr] = left.split('=');
      const opt = { name: n.trim(), price: round2(Number(pr) || 0) };
      if (off) opt.off = true;
      if (link?.trim()) { const p = Store.db.products.find((x) => x.name.toLowerCase() === link.trim().toLowerCase()); if (p) opt.productId = p.id; else missing = link.trim(); }
      return opt;
    });
    if (missing) return UI.toast(`No existe el producto “${missing}”`, 'err');
    if (!options.length) return UI.toast('Agrega al menos una opción', 'err');
    const min = Math.max(0, Number(v.min) || 0), max = Math.max(0, Number(v.max) || 0);
    const data = { name: v.name, min, max: max && max < min ? min : max, repeat: !!v.repeat, extra: Math.max(0, Number(v.extra) || 0), options };
    const hasFree = v.free !== '' && v.free !== null && v.free !== undefined && !isNaN(Number(v.free));
    if (g) { Object.assign(g, data); if (hasFree) g.free = Math.max(0, Number(v.free)); else delete g.free; }
    else Store.db.modGroups.push({ id: uid('m'), ...data, ...(hasFree ? { free: Math.max(0, Number(v.free)) } : {}) });
    Store.save(); App.render();
  },
};

/* ---------- Reportes ---------- */
const Reports = {
  from: null, to: null,
  /* Promedio de minutos entre envío y listo, por platillo, más lentos primero. */
  prepTimes(fromDay, toDay) {
    const m = {};
    Store.db.orders.forEach((o) => o.items.forEach((i) => {
      if (!i.readyAt || !i.sentAt) return;
      const d = todayStr(new Date(i.readyAt)); if (d < fromDay || d > toDay) return;
      const min = (new Date(i.readyAt) - new Date(i.sentAt)) / 60000;
      m[i.name] = m[i.name] || { n: 0, sum: 0 }; m[i.name].n++; m[i.name].sum += min;
    }));
    return Object.entries(m).map(([k, v]) => [k, { n: v.n, avg: v.sum / v.n }]).sort((a, b) => b[1].avg - a[1].avg);
  },
  /* Clasificación clásica: popularidad (vs. 70% del promedio) y margen unitario (vs. promedio ponderado). */
  engineering(paid) {
    const rate = Store.db.config.ivaRate, inc = Store.db.config.pricesIncludeIva;
    const m = {};
    paid.forEach((o) => o.items.filter((i) => !i.cancelled).forEach((i) => {
      const p = Store.byId('products', i.productId); if (!p) return;
      const net = Calc.lineTotal(i) / (inc ? 1 + rate : 1);
      m[p.id] = m[p.id] || { name: p.name, qty: 0, rev: 0, cost: 0 };
      m[p.id].qty += i.qty; m[p.id].rev += net; m[p.id].cost += Catalog.recipeCost(p) * i.qty;
    }));
    const list = Object.values(m).filter((x) => x.qty > 0);
    if (!list.length) return [];
    const totalQty = list.reduce((s, x) => s + x.qty, 0);
    const popLine = (totalQty / list.length) * 0.7;
    const avgMargin = list.reduce((s, x) => s + (x.rev - x.cost), 0) / totalQty;
    return list.map((x) => {
      const unitMargin = round2((x.rev - x.cost) / x.qty), pop = x.qty >= popLine, prof = unitMargin >= avgMargin;
      return { ...x, unitMargin, cls: pop && prof ? 'estrella' : pop ? 'caballo' : prof ? 'rompecabezas' : 'perro' };
    }).sort((a, b) => b.qty - a.qty);
  },
  render(main) {
    Reports.from = Reports.from || todayStr(); Reports.to = Reports.to || todayStr();
    const from = new Date(Reports.from + 'T00:00:00'), to = new Date(Reports.to + 'T23:59:59.999');
    const inRange = (iso) => { const d = new Date(iso); return d >= from && d <= to; };
    const paid = Store.db.orders.filter((o) => o.status === 'pagada' && inRange(o.closedAt));
    const canc = Store.db.orders.filter((o) => o.status === 'cancelada' && o.items.length && inRange(o.closedAt));
    const sales = round2(paid.reduce((s, o) => s + Calc.grandTotal(o), 0));
    const guests = paid.reduce((s, o) => s + (o.type === 'mesa' ? o.guests : 1), 0);
    const agg = (keyFn) => { const m = {}; paid.forEach((o) => o.items.filter((i) => !i.cancelled).forEach((i) => { const k = keyFn(i, o); m[k] = m[k] || { qty: 0, amt: 0 }; m[k].qty += i.qty; m[k].amt += Calc.lineTotal(i); })); return Object.entries(m).sort((a, b) => b[1].amt - a[1].amt); };
    const byProd = agg((i) => i.name);
    const byCat = agg((i) => Store.byId('categories', Store.byId('products', i.productId)?.catId)?.name || 'Sin categoría');
    const byWaiter = {}; paid.forEach((o) => { const n = Store.byId('users', o.waiterId)?.name || '?'; byWaiter[n] = byWaiter[n] || { n: 0, amt: 0, tips: 0 }; byWaiter[n].n++; byWaiter[n].amt += Calc.grandTotal(o); byWaiter[n].tips += Calc.tips(o); });
    const byMethod = {}; paid.forEach((o) => o.payments.forEach((p) => { byMethod[p.method] = (byMethod[p.method] || 0) + p.amount; }));
    const byHour = Array(24).fill(0); paid.forEach((o) => { byHour[new Date(o.closedAt).getHours()] += Calc.grandTotal(o); });
    const byType = {}; paid.forEach((o) => { byType[o.type] = (byType[o.type] || 0) + Calc.grandTotal(o); });
    const maxH = Math.max(1, ...byHour);
    const cancItems = []; Store.db.orders.forEach((o) => o.items.filter((i) => i.cancelled && i.cancelledAt && inRange(i.cancelledAt)).forEach((i) => cancItems.push({ o, i })));
    const tbl = (rows, head) => `<table class="tbl"><tr>${head.map((h, k) => `<th class="${k ? 'r' : ''}">${h}</th>`).join('')}</tr>${rows.join('') || `<tr><td colspan="${head.length}" class="empty">Sin datos</td></tr>`}</table>`;
    Reports.last = { byProd, paid };
    // Periodo anterior de la misma duración, para comparar.
    const span = to - from + 1;
    const pFrom = new Date(from.getTime() - span), pTo = new Date(from.getTime() - 1);
    const prev = Store.db.orders.filter((o) => o.status === 'pagada' && new Date(o.closedAt) >= pFrom && new Date(o.closedAt) <= pTo);
    const prevSales = prev.reduce((s, o) => s + Calc.grandTotal(o), 0);
    const vs = (a, b) => b ? `<small class="${a >= b ? 'pos' : 'neg'}">${a >= b ? '▲' : '▼'} ${Math.abs(Math.round(((a - b) / b) * 100))}% vs. periodo anterior</small>` : '';
    const eng = Reports.engineering(paid);
    const chan = {}; paid.filter((o) => o.type !== 'mesa').forEach((o) => { const c = Store.db.config.channels.find((x) => x.id === (o.channel || 'propio')) || { name: o.channel || 'Propio', commission: 0 }; chan[c.name] = chan[c.name] || { n: 0, amt: 0, com: 0 }; chan[c.name].n++; chan[c.name].amt += Calc.grandTotal(o); chan[c.name].com += Calc.grandTotal(o) * c.commission / 100; });
    const prep = Reports.prepTimes(Reports.from, Reports.to);
    const toInvoice = Store.db.orders.filter((o) => o.status === 'pagada' && o.invoice && inRange(o.closedAt));
    const promoSaved = paid.reduce((s, o) => s + Calc.promoSavings(o), 0);

    main.innerHTML = `<div class="topbar"><h2>Reportes</h2>
      <label class="inline-lbl">Del <input type="date" id="from" value="${Reports.from}"></label><label class="inline-lbl">al <input type="date" id="to" value="${Reports.to}"></label>
      <button class="btn sm" data-range="hoy">Hoy</button><button class="btn sm" data-range="7">7 días</button><button class="btn sm" data-range="30">30 días</button>
      <div class="spacer"></div><button class="btn" id="csv">Exportar ventas CSV</button><button class="btn" id="csvp">Exportar productos CSV</button></div>
      <div class="kpis">
        <div class="kpi"><span>Venta neta</span><b>${money(sales)}</b>${vs(sales, prevSales)}</div>
        <div class="kpi"><span>Cuentas</span><b>${paid.length}</b>${vs(paid.length, prev.length)}</div>
        <div class="kpi"><span>Promociones y cortesías</span><b>${money(promoSaved)}</b></div>
        <div class="kpi"><span>Ticket promedio</span><b>${money(paid.length ? sales / paid.length : 0)}</b></div>
        <div class="kpi"><span>Comensales</span><b>${guests}</b></div>
        <div class="kpi"><span>Promedio por comensal</span><b>${money(guests ? sales / guests : 0)}</b></div>
        <div class="kpi"><span>Descuentos</span><b>${money(paid.reduce((s, o) => s + Calc.discountAmount(o), 0))}</b></div>
        <div class="kpi"><span>Propinas</span><b>${money(paid.reduce((s, o) => s + Calc.tips(o), 0))}</b></div>
        <div class="kpi"><span>Cancelaciones</span><b>${canc.length} cuentas · ${cancItems.length} prod.</b></div>
      </div>
      <div class="panel"><h3>Venta por hora</h3><div class="bars">${byHour.map((v, h) => `<div class="bar" title="${h}:00 · ${money(v)}"><i style="height:${(v / maxH) * 100}%"></i><small>${h}</small></div>`).join('')}</div></div>
      <div class="two">
        <div class="panel"><h3>Productos más vendidos</h3>${tbl(byProd.slice(0, 15).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r">${v.qty}</td><td class="r">${money(v.amt)}</td></tr>`), ['Producto', 'Cant.', 'Importe'])}</div>
        <div class="panel"><h3>Por categoría</h3>${tbl(byCat.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r">${v.qty}</td><td class="r">${money(v.amt)}</td></tr>`), ['Categoría', 'Cant.', 'Importe'])}
          <h3>Por tipo de servicio</h3>${tbl(Object.entries(byType).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r">${money(v)}</td></tr>`), ['Servicio', 'Venta'])}</div>
        <div class="panel"><h3>Por mesero</h3>${tbl(Object.entries(byWaiter).sort((a, b) => b[1].amt - a[1].amt).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r">${v.n}</td><td class="r">${money(v.amt)}</td><td class="r">${money(v.tips)}</td></tr>`), ['Mesero', 'Cuentas', 'Venta', 'Propinas'])}</div>
        <div class="panel"><h3>Por forma de pago</h3>${tbl(Object.entries(byMethod).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r">${money(v)}</td></tr>`), ['Forma', 'Importe'])}</div>
      </div>
      <div class="panel"><h3>Ingeniería de menú</h3><p class="muted">Cruza popularidad y ganancia por platillo. Estrellas: cuídalas. Caballos: se venden mucho y dejan poco, sube precio o baja costo. Rompecabezas: dejan mucho y se venden poco, promuévelos. Perros: revisa si se quedan.</p>
        ${eng.length ? `<div class="quad">${[['estrella', 'Estrellas'], ['caballo', 'Caballos de batalla'], ['rompecabezas', 'Rompecabezas'], ['perro', 'Perros']].map(([k, l]) => `<div class="q ${k}"><b>${l}</b>${eng.filter((e) => e.cls === k).map((e) => `<span>${esc(e.name)} <small>${e.qty} · ${money(e.unitMargin)} c/u</small></span>`).join('') || '<small class="muted">—</small>'}</div>`).join('')}</div>` : '<p class="empty">Se necesitan ventas con receta para calcularlo.</p>'}</div>
      <div class="two">
        <div class="panel"><h3>Tiempo de preparación por platillo</h3>${tbl(prep.slice(0, 12).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r">${v.n}</td><td class="r ${v.avg >= 20 ? 'neg' : ''}">${Math.round(v.avg)} min</td></tr>`), ['Platillo', 'Veces', 'Promedio'])}</div>
        <div class="panel"><h3>Canales de pedido</h3>${tbl(Object.entries(chan).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r">${v.n}</td><td class="r">${money(v.amt)}</td><td class="r neg">-${money(v.com)}</td><td class="r">${money(v.amt - v.com)}</td></tr>`), ['Canal', 'Pedidos', 'Venta', 'Comisión', 'Neto'])}</div>
      </div>
      <div class="panel"><h3>Solicitudes de factura</h3><div class="row gap" style="margin-bottom:8px"><button class="btn sm" id="invcsv">Exportar para facturar (CSV)</button></div>${tbl(toInvoice.map((o) => { const c = Store.byId('customers', o.customerId); return `<tr><td>${o.folio}</td><td class="r">${esc(c?.rfc || 'SIN RFC')}</td><td class="r">${esc(c?.razon || c?.name || '')}</td><td class="r">${money(Calc.grandTotal(o))}</td><td class="r">${o.invoiced ? 'Facturado' : `<button class="btn sm" data-inv="${o.id}">Marcar facturado</button>`}</td></tr>`; }), ['Folio', 'RFC', 'Razón social', 'Total', 'Estado'])}</div>
      <div class="panel"><h3>Cancelaciones</h3>${tbl([...canc.map((o) => `<tr><td>Cuenta folio ${o.folio}</td><td class="r">${esc(o.cancelReason || '')}</td><td class="r">${fmtDateTime(o.closedAt)}</td></tr>`), ...cancItems.map(({ o, i }) => `<tr><td>${i.qty}× ${esc(i.name)} (folio ${o.folio})</td><td class="r">${esc(i.cancelReason || '')}</td><td class="r">${fmtDateTime(i.cancelledAt)}</td></tr>`)], ['Concepto', 'Motivo', 'Fecha'])}</div>`;

    $$('[data-inv]', main).forEach((b) => b.addEventListener('click', () => { Store.byId('orders', b.dataset.inv).invoiced = true; Store.save(); App.render(); }));
    $('#invcsv', main).addEventListener('click', () => UI.downloadFile(`por_facturar_${Reports.from}_${Reports.to}.csv`, '\ufeff' + csv([['Folio', 'Fecha', 'RFC', 'Razón social', 'Régimen', 'CP', 'Uso CFDI', 'Base', 'IVA', 'Total', 'Forma de pago'], ...toInvoice.map((o) => { const c = Store.byId('customers', o.customerId) || {}; const bd = Calc.breakdown(o); return [o.folio, fmtDateTime(o.closedAt), c.rfc || '', c.razon || c.name || '', c.regimen || '', c.cp || '', c.usoCfdi || '', bd.base, bd.iva, bd.total, o.payments.map((p) => p.method).join(' ')]; })]), 'text/csv'));
    const setRange = () => { Reports.from = $('#from').value; Reports.to = $('#to').value; App.render(); };
    $('#from', main).addEventListener('change', setRange); $('#to', main).addEventListener('change', setRange);
    $$('[data-range]', main).forEach((b) => b.addEventListener('click', () => {
      const d = new Date(); Reports.to = todayStr(d);
      if (b.dataset.range !== 'hoy') d.setDate(d.getDate() - Number(b.dataset.range) + 1);
      Reports.from = todayStr(d); App.render();
    }));
    const csv = (rows) => rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    $('#csv', main).addEventListener('click', () => UI.downloadFile(`ventas_${Reports.from}_${Reports.to}.csv`, '\ufeff' + csv([['Folio', 'Fecha', 'Tipo', 'Origen', 'Mesero', 'Subtotal', 'Descuento', 'Total', 'IVA', 'Propina', 'Formas de pago'],
      ...paid.map((o) => [o.folio, fmtDateTime(o.closedAt), o.type, POS.tableLabel(o), Store.byId('users', o.waiterId)?.name || '', Calc.subtotal(o), Calc.discountAmount(o), Calc.grandTotal(o), Calc.breakdown(o).iva, Calc.tips(o), o.payments.map((p) => `${p.method}:${p.amount}`).join(' ')])]), 'text/csv'));
    $('#csvp', main).addEventListener('click', () => UI.downloadFile(`productos_${Reports.from}_${Reports.to}.csv`, '\ufeff' + csv([['Producto', 'Cantidad', 'Importe'], ...byProd.map(([k, v]) => [k, v.qty, round2(v.amt)])]), 'text/csv'));
  },
};

/* ---------- Usuarios ---------- */
const Users = {
  render(main) {
    main.innerHTML = `<div class="topbar"><h2>Usuarios</h2><div class="spacer"></div><button class="btn" id="audit">Bitácora</button><button class="btn primary" id="new">+ Usuario</button></div>
      <table class="tbl"><tr><th>Nombre</th><th>Rol</th><th>Activo</th><th></th></tr>${Store.db.users.map((u) => `<tr class="${u.active ? '' : 'off'}"><td>${esc(u.name)}</td><td>${ROLES[u.role]}</td><td>${u.active ? 'Sí' : 'No'}</td><td><button class="btn sm" data-u="${u.id}">Editar</button></td></tr>`).join('')}</table>
      <div class="panel"><h3>Permisos por rol</h3><table class="tbl"><tr><th>Rol</th><th>Puede</th></tr>
        <tr><td>Administrador</td><td>Todo: menú, inventario, usuarios, configuración, reportes y caja.</td></tr>
        <tr><td>Cajero</td><td>Mesas, cobro, caja y cortes, reportes. Autoriza cancelaciones y descuentos.</td></tr>
        <tr><td>Mesero</td><td>Abrir mesas, tomar comandas, enviar a cocina, precuenta. Cancelar o descontar requiere supervisor.</td></tr>
        <tr><td>Cocina</td><td>Solo la pantalla de cocina.</td></tr></table></div>`;
    $('#new', main).addEventListener('click', () => Users.edit(null));
    $$('[data-u]', main).forEach((b) => b.addEventListener('click', () => Users.edit(Store.byId('users', b.dataset.u))));
    $('#audit', main).addEventListener('click', () => {
      const rows = Store.db.audit.slice(-300).reverse();
      UI.modal({ title: 'Bitácora de operaciones', wide: true, body: `<table class="tbl"><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Detalle</th></tr>${rows.map((r) => `<tr><td>${fmtDateTime(r.at)}</td><td>${esc(Store.byId('users', r.userId)?.name || '?')}</td><td>${esc(r.action)}</td><td>${esc(r.detail)}</td></tr>`).join('')}</table>` });
    });
  },
  async edit(u) {
    const v = await UI.form(u ? 'Editar usuario' : 'Nuevo usuario', [
      { key: 'name', label: 'Nombre', required: true },
      { key: 'role', label: 'Rol', type: 'select', options: Object.entries(ROLES).map(([value, label]) => ({ value, label })) },
      { key: 'pin', label: 'PIN (4 a 8 dígitos)', required: true, type: 'password' },
      { key: 'active', label: 'Activo', type: 'checkbox', default: true },
    ], u || { active: true });
    if (!v) return;
    if (!/^\d{4,8}$/.test(v.pin)) return UI.toast('El PIN debe tener de 4 a 8 dígitos', 'err');
    if (Store.db.users.some((x) => x.pin === v.pin && x !== u)) return UI.toast('Ese PIN ya lo usa otro usuario', 'err');
    if (u && u.role === 'admin' && (v.role !== 'admin' || !v.active) && Store.db.users.filter((x) => x.role === 'admin' && x.active).length < 2) return UI.toast('Debe quedar al menos un administrador activo', 'err');
    if (u) Object.assign(u, v); else Store.db.users.push({ id: uid('u'), ...v });
    Store.save(); App.render();
  },
};

/* ---------- Configuración ---------- */
const Settings = {
  devicesHTML() {
    const installed = Instalar.puesta();
    const install = installed ? '<p class="muted">Ya estás usando Supremesa como app instalada.</p>'
      : Sync.mode === 'servidor' && !App.installEvent ? '' : '<button class="btn" id="install">Instalar en este equipo</button>';
    const branches = Object.values(Cloud.saved().list);
    if (Sync.mode === 'nube') {
      const st = { online: 'en línea', offline: 'sin conexión (cada equipo sigue trabajando y manda sus cambios al volver)', revocado: 'este equipo fue desvinculado' }[Sync.status] || Sync.status;
      return `<p><b>Modo: nube.</b> Restaurante <b>${esc(Cloud.cfg.nombre)}</b> · este equipo: ${esc(Cloud.cfg.equipo || '')} · <span class="sync ${Sync.status}" style="display:inline">${st}</span></p>
        <div class="row gap wrap" style="margin:10px 0"><button class="btn primary" id="pair">${Icon('qr')} Vincular otro equipo</button><button class="btn" id="resync">Sincronizar ahora</button><button class="btn" id="addbranch">Agregar otra sucursal</button><button class="btn danger" id="leave">Desconectar este equipo</button></div>
        ${branches.length > 1 ? `<p class="muted">Sucursales en este equipo:</p><div class="row gap wrap">${branches.map((b) => `<button class="btn sm ${b.local === Cloud.cfg.local ? 'primary' : ''}" data-branch="${esc(b.local)}">${esc(b.nombre)}</button>`).join('')}</div>` : ''}
        <h4 style="margin-top:14px">Equipos vinculados</h4><div id="devlist"></div>${install}`;
    }
    if (!Sync.enabled) return `<p><b>Modo: solo este equipo.</b> Los datos se guardan en este navegador y funciona sin internet.</p>
      <p class="muted">Para compartir mesas y cuentas entre varios equipos tienes dos caminos: <b>servidor en la PC de caja</b> (funciona sin internet: instala el programa para Windows en la caja) o <b>nube</b> (con internet, sin PC encendida, gratis con Supabase).</p>
      <div class="row gap wrap" style="margin:10px 0"><button class="btn primary" id="connect">Conectar a la nube</button>${branches.length ? branches.map((b) => `<button class="btn" data-branch="${esc(b.local)}">Volver a ${esc(b.nombre)}</button>`).join('') : ''}</div>${install}`;
    const urls = (Sync.info?.urls || []).map((u) => `<code>${esc(u)}</code>`).join('');
    return `<p><b>Modo: servidor compartido.</b> Estado: <span class="sync ${Sync.status}" style="display:inline">${{ online: 'en línea', offline: 'sin conexión (los cambios se guardan y se envían al volver)' }[Sync.status] || Sync.status}</span></p>
      <p class="muted">Esta PC guarda los datos y los demás equipos se conectan a ella por el wifi del local, con o sin internet.</p>
      ${urls ? `<p class="muted">Dirección en la red: ${urls}</p>` : ''}
      <div class="row gap" style="margin-top:12px"><button class="btn primary" id="pairlan">${Icon('qr')} Vincular celular o cocina</button><button class="btn" id="resync">Sincronizar ahora</button></div>${install}`;
  },
  /* QR para sumar un equipo al servidor del local: lleva la dirección y la clave. */
  async pairLan() {
    let r;
    try { const x = await fetch('api/clave', { headers: Sync.headers(), cache: 'no-store' }); if (!x.ok) throw new Error(); r = await x.json(); } catch { return UI.toast('No hay conexión con la PC del local', 'err'); }
    if (!r.urls.length) return UI.toast('Esta PC no está conectada a una red. Conéctala al wifi o al módem del local.', 'err');
    Store.db.config.vinculo = true; Store.save(false);
    const link = (u) => `${u}/${r.clave ? '#clave=' + encodeURIComponent(r.clave) : ''}`;
    const m = UI.modal({ title: 'Vincular celular o cocina', wide: true, body: `<div class="pair"><div class="qr" id="lanqr"></div><div>
      <ol class="pasos"><li>Conecta el celular o la tableta al wifi del local.</li><li>Escanea este código con la cámara.</li><li>En el menú del navegador elige «Agregar a pantalla de inicio».</li></ol>
      ${r.urls.length > 1 ? `<label class="fld">Si no abre, prueba otra dirección<select id="lanurl">${r.urls.map((u) => `<option>${esc(u)}</option>`).join('')}</select></label>` : ''}
      <p class="muted">También puedes escribir <code id="lantxt">${esc(r.urls[0])}</code>${r.clave ? ` y la clave <code>${esc(r.clave)}</code>` : ''}. No la compartas con clientes.</p></div></div>`, actions: [{ label: 'Listo', kind: 'primary' }] });
    const draw = async (u) => { $('#lantxt', m.el).textContent = u; if (await Cloud.loadQR()) Cloud.drawQR($('#lanqr', m.el), link(u), 220); };
    $('#lanurl', m.el)?.addEventListener('change', (e) => draw(e.target.value));
    draw(r.urls[0]);
  },
  versionHTML() {
    return `<p>Versión ${esc(SUPREMESA.version)}${SUPREMESA.build ? `, del ${new Date(SUPREMESA.build * 1000).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}. Se actualiza sola: la versión nueva se descarga en segundo plano y entra cuando nadie está usando el equipo.</p><button class="btn" id="updcheck">Buscar actualización</button>`;
  },
  async restaurar(file) {
    try {
      const data = JSON.parse(await file.text());
      if (!data.config || !Array.isArray(data.orders) || !Array.isArray(data.users) || !data.users.some((u) => u.active && u.role === 'admin')) throw new Error('formato');
      if (!(await UI.confirm('Restaurar respaldo', 'Se reemplazarán todos los datos actuales.', 'Restaurar', 'danger'))) return false;
      Store.db = migrate(data); delete Store.db.config.nuevo; Store.save(); UI.toast('Respaldo restaurado'); return true;
    } catch { UI.toast('El archivo no es un respaldo válido', 'err'); return false; }
  },
  bindDevices(main) {
    $('#connect', main)?.addEventListener('click', () => Cloud.connectDialog());
    $('#addbranch', main)?.addEventListener('click', () => Cloud.connectDialog());
    $('#pairlan', main)?.addEventListener('click', () => Settings.pairLan());
    $('#pair', main)?.addEventListener('click', () => Cloud.pairDialog());
    $('#leave', main)?.addEventListener('click', async () => {
      if (!(await UI.confirm('Desconectar este equipo', 'Este equipo deja de sincronizar con la nube. Los datos de la nube no se borran; podrás volver a unirte con un código nuevo.', 'Desconectar', 'danger'))) return;
      Cloud.leave();
    });
    $$('[data-branch]', main).forEach((b) => b.addEventListener('click', () => Cloud.switchTo(b.dataset.branch)));
    const dl = $('#devlist', main); if (dl) Cloud.devicesPanel(dl);
  },
  render(main) {
    const c = Store.db.config;
    main.innerHTML = `<div class="topbar"><h2>Configuración</h2></div>
      <form class="panel grid-form" id="cfg">
        <label class="fld">Nombre del negocio<input name="businessName" value="${esc(c.businessName)}"></label>
        <label class="fld">RFC<input name="rfc" value="${esc(c.rfc)}"></label>
        <label class="fld">Dirección<input name="address" value="${esc(c.address)}"></label>
        <label class="fld">Teléfono<input name="phone" value="${esc(c.phone)}"></label>
        <label class="fld">Tasa de IVA (%)<input name="iva" type="number" step="0.01" value="${round2(c.ivaRate * 100)}"></label>
        <label class="fld">Propinas sugeridas (%) separadas por coma<input name="tips" value="${c.tipOptions.join(', ')}"></label>
        <label class="fld">Costo de envío a domicilio<input name="deliveryFee" type="number" step="0.01" value="${c.deliveryFee}"></label>
        <label class="fld">Pie del ticket<input name="ticketFooter" value="${esc(c.ticketFooter)}"></label>
        <label class="chk"><input type="checkbox" name="pricesIncludeIva" ${c.pricesIncludeIva ? 'checked' : ''}> Los precios del menú ya incluyen IVA</label>
        <label class="chk"><input type="checkbox" name="requireSupervisorForCancel" ${c.requireSupervisorForCancel ? 'checked' : ''}> Pedir supervisor para cancelaciones y descuentos de meseros</label>
        <label class="fld">Monedero electrónico: % de cada consumo que regresa al cliente<input name="loyalty" type="number" step="0.1" min="0" value="${round2((c.loyaltyRate || 0) * 100)}"></label>
        <label class="fld">Canales de pedido, uno por línea: Nombre = % comisión<textarea name="channels" rows="4">${c.channels.map((x) => `${x.name} = ${x.commission}`).join('\n')}</textarea></label>
        <label class="chk"><input type="checkbox" name="courses" ${c.courses ? 'checked' : ''}> Usar tiempos de servicio (entradas, fuertes y postres salen por tiempos)</label>
        <label class="chk"><input type="checkbox" name="kdsSound" ${c.kdsSound ? 'checked' : ''}> Sonido en cocina y en solicitudes de mesa</label>
        <label class="chk"><input type="checkbox" name="printKitchenTickets" ${c.printKitchenTickets ? 'checked' : ''}> Imprimir comanda por área al enviar</label>
        <label class="chk"><input type="checkbox" name="qrOrdering" ${c.qrOrdering ? 'checked' : ''}> Permitir pedidos desde el menú QR de la mesa</label>
        <h4 class="span2" style="margin:8px 0 0">Comanda del mesero</h4>
        <label class="chk"><input type="checkbox" name="askGuests" ${c.askGuests !== false ? 'checked' : ''}> Preguntar cuántas personas al abrir una mesa</label>
        <label class="chk"><input type="checkbox" name="topSellers" ${c.topSellers !== false ? 'checked' : ''}> Mostrar primero «★ Más pedidos» (lo más vendido en 14 días)</label>
        <label class="fld span2">Notas rápidas para cocina, separadas por coma (aparecen como botones al pedir)<input name="quickNotes" value="${esc((c.quickNotes || []).join(', '))}" placeholder="Sin cebolla, Sin chile, Bien dorada, Para llevar"></label>
        <div class="span2"><button class="btn primary">Guardar configuración</button></div>
      </form>
      <div class="panel"><h3>Equipos y app</h3>${Settings.devicesHTML()}</div>
      <div class="panel"><h3>Versión</h3>${Settings.versionHTML()}</div>
      <div class="panel"><h3>Respaldo de datos</h3><p class="muted">La información se guarda en este equipo y funciona sin internet. Descarga respaldos con frecuencia.</p>
        <div class="row gap"><button class="btn" id="backup">Descargar respaldo</button><label class="btn">Restaurar respaldo<input type="file" id="restore" accept="application/json" hidden></label>${Store.db.orders.some((o) => o.sample) ? '<button class="btn warn" id="clearsample">Borrar ventas de ejemplo</button>' : ''}<button class="btn danger" id="reset">Borrar todo y empezar de nuevo</button></div></div>
      <div class="panel"><h3>Menú QR en mesas</h3><p class="muted">Cada mesa tiene su código: el cliente ve el menú con fotos de categoría, precios y promociones, pide desde su celular, llama al mesero o pide la cuenta. El pedido llega a Mesas para que el mesero lo acepte.</p><button class="btn" id="qrsheet">${Icon('qr')} Ver e imprimir códigos QR</button></div>
      <div class="panel"><h3>Facturación electrónica (CFDI 4.0)</h3><p class="muted">Para timbrar facturas se necesita contratar un PAC autorizado por el SAT. Esta versión deja listos los datos de venta (base, IVA y folio) para exportarlos a tu sistema de facturación.</p></div>`;
    $('#cfg', main).addEventListener('submit', (e) => {
      e.preventDefault(); const f = e.target;
      const tips = f.tips.value.split(',').map((x) => Number(x.trim())).filter((x) => !isNaN(x) && x >= 0);
      Object.assign(c, { businessName: f.businessName.value.trim(), rfc: f.rfc.value.trim().toUpperCase(), address: f.address.value.trim(), phone: f.phone.value.trim(), ivaRate: Math.max(0, Number(f.iva.value)) / 100, tipOptions: tips.length ? tips : [0], deliveryFee: Math.max(0, Number(f.deliveryFee.value)), ticketFooter: f.ticketFooter.value, pricesIncludeIva: f.pricesIncludeIva.checked, requireSupervisorForCancel: f.requireSupervisorForCancel.checked,
        loyaltyRate: Math.max(0, Number(f.loyalty.value) || 0) / 100, courses: f.courses.checked, kdsSound: f.kdsSound.checked, printKitchenTickets: f.printKitchenTickets.checked, qrOrdering: f.qrOrdering.checked,
        askGuests: f.askGuests.checked, topSellers: f.topSellers.checked, quickNotes: f.quickNotes.value.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 24),
        channels: (() => { const list = f.channels.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const [n, cm] = l.split('='); const name = n.trim(); const old = c.channels.find((x) => x.name.toLowerCase() === name.toLowerCase()); return { id: old?.id || name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '') || uid('ch'), name, commission: Math.max(0, Number(cm) || 0) }; }); if (!list.some((x) => x.id === 'propio')) list.unshift({ id: 'propio', name: 'Propio', commission: 0 }); return list; })() });
      Store.save(); UI.toast('Configuración guardada');
    });
    $('#install', main)?.addEventListener('click', () => Instalar.ya());
    $('#updcheck', main).addEventListener('click', async (e) => {
      const b = e.target; b.disabled = true; b.textContent = 'Buscando…';
      try { UI.toast((await Actualiza.buscar(true)) ? 'Hay versión nueva: toca «Actualizar ahora»' : 'Ya tienes la versión más reciente'); } catch { UI.toast('No se pudo buscar: revisa el internet', 'err'); }
      b.disabled = false; b.textContent = 'Buscar actualización';
    });
    $('#resync', main)?.addEventListener('click', async () => { UI.toast((await Sync.pull()) ? 'Sincronizado' : 'Sin conexión', Sync.status === 'online' ? 'ok' : 'err'); });
    Settings.bindDevices(main);
    $('#qrsheet', main).addEventListener('click', () => Plus.qrSheet());
    $('#backup', main).addEventListener('click', () => { c.respaldoAt = nowISO(); Store.save(false); UI.downloadFile(`supremesa_respaldo_${todayStr()}.json`, JSON.stringify(Store.db, null, 1), 'application/json'); });
    $('#restore', main).addEventListener('change', async (e) => { if (e.target.files[0] && await Settings.restaurar(e.target.files[0])) App.showLogin(); });
    $('#clearsample', main)?.addEventListener('click', async () => {
      if (!(await UI.confirm('Borrar ventas de ejemplo', 'Se quitan las ventas y cortes de ejemplo. Menú, mesas, usuarios e insumos se quedan.', 'Borrar ejemplo', 'danger'))) return;
      Store.db.orders = Store.db.orders.filter((o) => !o.sample);
      Store.db.shifts = Store.db.shifts.filter((s) => !s.sample);
      if (Store.db.config.demo) Store.db.config.demo.hint = '';
      Store.save(); UI.toast('Ventas de ejemplo borradas'); App.render();
    });
    $('#reset', main).addEventListener('click', async () => {
      if (!(await UI.confirm('Borrar todo', 'Se borran ventas, cortes, menú, mesas y usuarios. Descarga un respaldo antes.', 'Borrar todo', 'danger'))) return;
      Store.reset(); App.showLogin();
    });
  },
};

App.register('catalogo', (m) => Catalog.render(m));
App.register('reportes', (m) => Reports.render(m));
App.register('usuarios', (m) => Users.render(m));
App.register('config', (m) => Settings.render(m));
