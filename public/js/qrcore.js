/* Supremesa POS — menú público y validación de pedidos desde la mesa (compartido por navegador y servidor) */
'use strict';
(function (root) {
  /* ---------- Opciones de platillos ----------
     Un grupo (Guisado, Carne…) define min, max (0 = sin límite), si una opción se puede repetir
     (doble papas), cuántas selecciones van incluidas en el precio (free) y cuánto cuesta cada una
     extra (extra). Cada producto puede ajustar esas reglas para sí mismo en p.modCfg[grupo]:
     la misma lista de guisados sirve para la gordita (1) y para la quesadilla (hasta 3). */
  function rules(p, g) {
    const o = (p && p.modCfg && p.modCfg[g.id]) || {};
    const pick = (k, d) => (o[k] !== undefined && o[k] !== null && o[k] !== '' ? Number(o[k]) : g[k] !== undefined && g[k] !== null && g[k] !== '' ? Number(g[k]) : d);
    const min = Math.max(0, pick('min', 0));
    let max = Math.max(0, pick('max', 1));
    if (max && max < min) max = min;
    const free = pick('free', -1);
    return { min, max, repeat: o.repeat !== undefined ? !!o.repeat : !!g.repeat, free: free < 0 ? Infinity : free, extra: Math.max(0, pick('extra', 0)) };
  }
  function limitText(r) {
    if (r.max === 1) return r.min ? 'Elige 1' : 'Opcional';
    if (r.min && r.min === r.max) return 'Elige ' + r.min;
    if (!r.max) return r.min ? 'Mínimo ' + r.min : 'Los que quieras';
    return (r.min ? r.min + ' a ' : 'Hasta ') + r.max;
  }
  /* picks: [{ name, qty }] en el orden en que se eligieron. Devuelve los modificadores con su
     precio total (opción × cantidad + extras) o lanza un error en español. */
  function priceGroup(p, g, picks) {
    const r = rules(p, g);
    let n = 0;
    const out = [];
    for (const pk of picks) {
      const opt = g.options.find((x) => x.name === pk.name);
      if (!opt || opt.off) throw new Error(`«${pk.name}» ya no está disponible en ${g.name}`);
      const qty = Math.max(1, Math.floor(Number(pk.qty) || 1));
      if (qty > 1 && !r.repeat) throw new Error(`${g.name}: cada opción va una sola vez`);
      let price = 0;
      for (let k = 0; k < qty; k++, n++) price += (opt.price || 0) + (n >= r.free ? r.extra : 0);
      out.push({ group: g.id, name: opt.name, qty, price: Math.round(price * 100) / 100, ...(opt.productId ? { productId: opt.productId } : {}) });
    }
    if (n < r.min) throw new Error(r.max === 1 || r.min === 1 ? `Elige ${g.name.toLowerCase()}` : `Elige al menos ${r.min} en ${g.name}`);
    if (r.max && n > r.max) throw new Error(`Máximo ${r.max} en ${g.name}`);
    return out;
  }
  function modName(m) { return (m.qty > 1 ? m.qty + '× ' : '') + m.name; }

  /* Lo único que ve el comensal: sin PINs, ventas ni clientes. */
  function catalog(state) {
    const c = state.config;
    const groups = new Set();
    const products = state.products.filter((p) => p.active).map((p) => { (p.modGroups || []).forEach((g) => groups.add(g)); return { id: p.id, name: p.name, price: p.price, catId: p.catId, modGroups: p.modGroups || [], ...(p.modCfg ? { modCfg: p.modCfg } : {}), soldOut: p.limit === 0 }; });
    return {
      name: c.businessName, enabled: c.qrOrdering !== false,
      tables: state.tables.map((t) => ({ id: t.id, name: t.name })),
      categories: state.categories.map((x) => ({ id: x.id, name: x.name, color: x.color })),
      products,
      modGroups: state.modGroups.filter((g) => groups.has(g.id)).map((g) => ({ id: g.id, name: g.name, min: g.min, max: g.max, repeat: !!g.repeat, free: g.free, extra: g.extra, options: g.options.filter((o) => !o.off).map((o) => ({ name: o.name, price: o.price })) })),
      promotions: (state.promotions || []).filter((x) => x.active).map((x) => ({ name: x.name, type: x.type, value: x.value, catIds: x.catIds, productIds: x.productIds, days: x.days, from: x.from, to: x.to })),
    };
  }

  function menuFor(state, tableId) {
    const m = catalog(state);
    m.table = m.tables.find((t) => t.id === tableId)?.name || null;
    delete m.tables;
    return m;
  }

  /* Valida una solicitud del comensal contra el menú vigente y la convierte en solicitud para el mesero. */
  function request(state, body, id, at) {
    const kinds = ['pedido', 'mesero', 'cuenta'];
    const table = state.tables.find((t) => t.id === body.tableId);
    if (!table) throw new Error('Mesa no encontrada');
    if (!kinds.includes(body.kind)) throw new Error('Solicitud inválida');
    if (state.config.qrOrdering === false && body.kind === 'pedido') throw new Error('Los pedidos desde la mesa están desactivados');
    const list = state.qrRequests || [];
    if (list.filter((r) => r.tableId === table.id && r.status === 'nuevo').length >= 5) throw new Error('Ya hay solicitudes pendientes en esta mesa; el mesero va en camino');
    const items = [];
    if (body.kind === 'pedido') {
      if (!Array.isArray(body.items) || !body.items.length || body.items.length > 30) throw new Error('El pedido está vacío');
      for (const it of body.items) {
        const p = state.products.find((x) => x.id === it.productId && x.active);
        if (!p || p.limit === 0) throw new Error('Un producto ya no está disponible');
        const qty = Math.floor(Number(it.qty));
        if (!(qty >= 1 && qty <= 20)) throw new Error('Cantidad inválida');
        const mods = [];
        for (const gid of p.modGroups || []) {
          const g = state.modGroups.find((x) => x.id === gid); if (!g) continue;
          const picks = (Array.isArray(it.mods) ? it.mods : []).filter((m) => m && m.group === gid).slice(0, 30).map((m) => ({ name: String(m.name), qty: m.qty }));
          try { mods.push(...priceGroup(p, g, picks)); } catch (e) { throw new Error(`${p.name}: ${e.message}`); }
        }
        items.push({ productId: p.id, name: p.name, qty, mods, notes: String(it.notes || '').slice(0, 120) });
      }
    }
    return { id, at, tableId: table.id, kind: body.kind, items, name: String(body.name || '').slice(0, 40), status: 'nuevo' };
  }

  const api = { catalog, menuFor, request, rules, limitText, priceGroup, modName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QrCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
