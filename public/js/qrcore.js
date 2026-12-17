/* Supremesa POS — menú público y validación de pedidos desde la mesa (compartido por navegador y servidor) */
'use strict';
(function (root) {
  /* Lo único que ve el comensal: sin PINs, ventas ni clientes. */
  function catalog(state) {
    const c = state.config;
    const groups = new Set();
    const products = state.products.filter((p) => p.active).map((p) => { (p.modGroups || []).forEach((g) => groups.add(g)); return { id: p.id, name: p.name, price: p.price, catId: p.catId, modGroups: p.modGroups || [], soldOut: p.limit === 0 }; });
    return {
      name: c.businessName, enabled: c.qrOrdering !== false,
      tables: state.tables.map((t) => ({ id: t.id, name: t.name })),
      categories: state.categories.map((x) => ({ id: x.id, name: x.name, color: x.color })),
      products,
      modGroups: state.modGroups.filter((g) => groups.has(g.id)).map((g) => ({ id: g.id, name: g.name, min: g.min, max: g.max, options: g.options.map((o) => ({ name: o.name, price: o.price })) })),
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
          const chosen = (Array.isArray(it.mods) ? it.mods : []).filter((m) => m && m.group === gid).map((m) => g.options.find((o) => o.name === m.name)).filter(Boolean);
          if (chosen.length < g.min || chosen.length > g.max) throw new Error(`Elige ${g.name} en ${p.name}`);
          chosen.forEach((o) => mods.push({ group: gid, name: o.name, price: o.price || 0, ...(o.productId ? { productId: o.productId } : {}) }));
        }
        items.push({ productId: p.id, name: p.name, qty, mods, notes: String(it.notes || '').slice(0, 120) });
      }
    }
    return { id, at, tableId: table.id, kind: body.kind, items, name: String(body.name || '').slice(0, 40), status: 'nuevo' };
  }

  const api = { catalog, menuFor, request };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QrCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
