/* Supremesa POS — cambios incrementales entre equipos (compartido por navegador y servidor) */
'use strict';
(function (root) {
  const COLLS = ['users', 'areas', 'tables', 'categories', 'products', 'modGroups', 'insumos', 'customers', 'orders', 'shifts', 'promotions', 'reservations', 'waitlist', 'suppliers', 'purchases', 'attendance', 'qrRequests'];
  const LOGS = ['audit', 'invLog'];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /* Calcula lo que cambió en `cur` respecto a `base`. Las existencias se mandan como diferencia
     para que dos ventas simultáneas en equipos distintos descuenten las dos. */
  function diff(base, cur) {
    const p = { colls: {}, append: {} };
    let empty = true;
    for (const c of COLLS) {
      const bm = new Map((base[c] || []).map((x) => [x.id, x]));
      const cm = new Set();
      const up = [], del = [];
      for (const it of cur[c] || []) {
        cm.add(it.id);
        const b = bm.get(it.id);
        if (b && same(b, it)) continue;
        const item = { ...it };
        if (c === 'insumos' && b) item._dstock = Math.round((it.stock - b.stock) * 1000) / 1000;
        up.push(item);
      }
      for (const id of bm.keys()) if (!cm.has(id)) del.push(id);
      if (up.length || del.length) { p.colls[c] = { up, del }; empty = false; }
    }
    for (const l of LOGS) {
      const seen = new Set((base[l] || []).map((x) => x.id));
      const add = (cur[l] || []).filter((x) => x.id && !seen.has(x.id));
      if (add.length) { p.append[l] = add; empty = false; }
    }
    if (!same(base.config, cur.config)) { p.config = cur.config; empty = false; }
    if (!same(base.counters, cur.counters)) { p.counters = cur.counters; empty = false; }
    return empty ? null : p;
  }

  /* Aplica un cambio sobre `db` (lo modifica). En el servidor `server=true` resuelve folios repetidos. */
  function apply(db, p, server = false) {
    let adjusted = 0;
    if (!p) return adjusted;
    if (p.counters) for (const [k, v] of Object.entries(p.counters)) db.counters[k] = Math.max(db.counters[k] || 0, v);
    for (const [c, ch] of Object.entries(p.colls || {})) {
      if (!COLLS.includes(c)) continue;
      const arr = db[c] = db[c] || [];
      const idx = new Map(arr.map((x, i) => [x.id, i]));
      for (const raw of ch.up || []) {
        const it = { ...raw };
        const d = it._dstock; delete it._dstock;
        const i = idx.get(it.id);
        if (i !== undefined) {
          if (c === 'insumos' && typeof d === 'number') it.stock = Math.round((arr[i].stock + d) * 1000) / 1000;
          arr[i] = it;
        } else {
          if (server && c === 'orders' && arr.some((o) => o.folio === it.folio)) { it.folio = ++db.counters.folio; adjusted++; }
          idx.set(it.id, arr.length); arr.push(it);
        }
      }
      if (ch.del?.length) { const del = new Set(ch.del); db[c] = db[c].filter((x) => !del.has(x.id)); }
    }
    for (const [l, items] of Object.entries(p.append || {})) {
      if (!LOGS.includes(l)) continue;
      const arr = db[l] = db[l] || [];
      const seen = new Set(arr.map((x) => x.id));
      items.forEach((x) => { if (!seen.has(x.id)) arr.push(x); });
      if (arr.length > 20000) arr.splice(0, arr.length - 15000);
    }
    if (p.config) db.config = p.config;
    return adjusted; // cuántos datos tuvo que corregir el servidor
  }

  const api = { diff, apply, COLLS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Patch = api;
})(typeof window !== 'undefined' ? window : globalThis);
