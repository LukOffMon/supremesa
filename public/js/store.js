/* Supremesa POS — capa de datos (localStorage, offline-first) */
'use strict';

const STORE_KEY = 'supremesa.v1';
const uid = (p = 'id') => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const nowISO = () => new Date().toISOString();
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function seedData() {
  const cat = (id, name, color, station, course) => ({ id, name, color, station, course });
  const categories = [
    cat('c_ent', 'Entradas', '#f59e0b', 'cocina', 1),
    cat('c_taq', 'Tacos', '#ef4444', 'cocina', 2),
    cat('c_fue', 'Platos fuertes', '#8b5cf6', 'cocina', 2),
    cat('c_pos', 'Postres', '#ec4899', 'cocina', 3),
    cat('c_beb', 'Bebidas', '#06b6d4', 'barra', 0),
    cat('c_coc', 'Coctelería', '#10b981', 'barra', 0),
    cat('c_paq', 'Paquetes', '#f97316', 'cocina', 2),
  ];
  const insumos = [
    ['i_tort', 'Tortilla de maíz', 'pz', 400, 100, 0.6],
    ['i_past', 'Carne al pastor', 'kg', 12, 3, 140],
    ['i_res', 'Arrachera', 'kg', 8, 2, 320],
    ['i_poll', 'Pollo', 'kg', 10, 3, 95],
    ['i_ques', 'Queso Oaxaca', 'kg', 5, 1.5, 150],
    ['i_agua', 'Agua de jamaica (litro)', 'l', 20, 5, 12],
    ['i_ref', 'Refresco lata', 'pz', 96, 24, 11],
    ['i_cerv', 'Cerveza botella', 'pz', 120, 24, 16],
    ['i_teq', 'Tequila', 'l', 4, 1, 380],
    ['i_lim', 'Limón', 'kg', 6, 1, 30],
    ['i_agu', 'Aguacate', 'kg', 5, 1, 70],
    ['i_flan', 'Flan (porción)', 'pz', 20, 5, 14],
  ].map(([id, name, unit, stock, min, cost]) => ({ id, name, unit, stock, min, cost }));

  const modGroups = [
    { id: 'm_term', name: 'Término', min: 1, max: 1, options: [{ name: 'Rojo', price: 0 }, { name: 'Medio', price: 0 }, { name: 'Tres cuartos', price: 0 }, { name: 'Bien cocido', price: 0 }] },
    { id: 'm_extra', name: 'Extras', min: 0, max: 3, options: [{ name: 'Queso extra', price: 15 }, { name: 'Guacamole', price: 25 }, { name: 'Cebolla asada', price: 10 }] },
    { id: 'm_salsa', name: 'Salsa', min: 0, max: 1, options: [{ name: 'Verde', price: 0 }, { name: 'Roja', price: 0 }, { name: 'Habanero', price: 0 }] },
    { id: 'm_paq_plato', name: 'Elige tu plato', min: 1, max: 1, options: [{ name: 'Tacos al pastor (3)', price: 0, productId: 'p_tpast' }, { name: 'Enchiladas de mole', price: 0, productId: 'p_enmol' }, { name: 'Arrachera 300 g', price: 60, productId: 'p_arr' }] },
    { id: 'm_paq_beb', name: 'Elige tu bebida', min: 1, max: 1, options: [{ name: 'Agua de jamaica', price: 0, productId: 'p_jam' }, { name: 'Refresco', price: 0, productId: 'p_ref' }, { name: 'Cerveza nacional', price: 15, productId: 'p_cerv' }] },
    { id: 'm_hielo', name: 'Preparación', min: 0, max: 2, options: [{ name: 'Sin hielo', price: 0 }, { name: 'Michelada', price: 20 }, { name: 'Escarchado', price: 5 }] },
  ];

  const P = (id, name, catId, price, modGroups = [], recipe = []) => ({ id, name, catId, price, modGroups, recipe, active: true, limit: null });
  const products = [
    P('p_guac', 'Guacamole con totopos', 'c_ent', 95, [], [{ insumoId: 'i_agu', qty: 0.25 }, { insumoId: 'i_lim', qty: 0.03 }]),
    P('p_queso', 'Queso fundido', 'c_ent', 110, ['m_extra'], [{ insumoId: 'i_ques', qty: 0.2 }, { insumoId: 'i_tort', qty: 4 }]),
    P('p_sopa', 'Sopa de tortilla', 'c_ent', 85, [], [{ insumoId: 'i_tort', qty: 3 }]),
    P('p_tpast', 'Tacos al pastor (3)', 'c_taq', 75, ['m_salsa', 'm_extra'], [{ insumoId: 'i_tort', qty: 3 }, { insumoId: 'i_past', qty: 0.12 }]),
    P('p_tarr', 'Tacos de arrachera (3)', 'c_taq', 120, ['m_salsa', 'm_extra'], [{ insumoId: 'i_tort', qty: 3 }, { insumoId: 'i_res', qty: 0.15 }]),
    P('p_tpoll', 'Tacos de pollo (3)', 'c_taq', 70, ['m_salsa'], [{ insumoId: 'i_tort', qty: 3 }, { insumoId: 'i_poll', qty: 0.12 }]),
    P('p_arr', 'Arrachera 300 g', 'c_fue', 265, ['m_term', 'm_extra'], [{ insumoId: 'i_res', qty: 0.3 }, { insumoId: 'i_tort', qty: 4 }]),
    P('p_enmol', 'Enchiladas de mole', 'c_fue', 145, [], [{ insumoId: 'i_poll', qty: 0.15 }, { insumoId: 'i_tort', qty: 4 }]),
    P('p_poll', 'Pollo a las brasas', 'c_fue', 180, ['m_salsa'], [{ insumoId: 'i_poll', qty: 0.4 }]),
    P('p_flan', 'Flan napolitano', 'c_pos', 60, [], [{ insumoId: 'i_flan', qty: 1 }]),
    P('p_chur', 'Churros con cajeta', 'c_pos', 70),
    P('p_jam', 'Agua de jamaica', 'c_beb', 35, [], [{ insumoId: 'i_agua', qty: 0.5 }]),
    P('p_ref', 'Refresco', 'c_beb', 35, ['m_hielo'], [{ insumoId: 'i_ref', qty: 1 }]),
    P('p_cerv', 'Cerveza nacional', 'c_beb', 55, ['m_hielo'], [{ insumoId: 'i_cerv', qty: 1 }]),
    P('p_caf', 'Café de olla', 'c_beb', 40),
    P('p_marg', 'Margarita', 'c_coc', 120, ['m_hielo'], [{ insumoId: 'i_teq', qty: 0.06 }, { insumoId: 'i_lim', qty: 0.05 }]),
    P('p_palo', 'Paloma', 'c_coc', 110, ['m_hielo'], [{ insumoId: 'i_teq', qty: 0.06 }]),
    P('p_paq1', 'Paquete del día (plato + bebida + postre)', 'c_paq', 189, ['m_paq_plato', 'm_paq_beb'], [{ insumoId: 'i_flan', qty: 1 }]),
  ];

  const areas = [{ id: 'a_salon', name: 'Salón' }, { id: 'a_terr', name: 'Terraza' }, { id: 'a_barra', name: 'Barra' }];
  const tables = [];
  for (let i = 1; i <= 12; i++) tables.push({ id: 't_' + i, name: String(i), areaId: 'a_salon', seats: i % 3 === 0 ? 6 : 4, x: ((i - 1) % 4) * 150 + 20, y: Math.floor((i - 1) / 4) * 130 + 20, shape: i % 3 === 0 ? 'rect' : 'round' });
  for (let i = 1; i <= 6; i++) tables.push({ id: 't_T' + i, name: 'T' + i, areaId: 'a_terr', seats: 4, x: ((i - 1) % 3) * 160 + 20, y: Math.floor((i - 1) / 3) * 140 + 20, shape: 'round' });
  for (let i = 1; i <= 5; i++) tables.push({ id: 't_B' + i, name: 'B' + i, areaId: 'a_barra', seats: 1, x: (i - 1) * 110 + 20, y: 40, shape: 'round' });

  const users = [
    { id: 'u_admin', name: 'Administrador', pin: '1234', role: 'admin', active: true },
    { id: 'u_caja', name: 'Caja', pin: '2222', role: 'cajero', active: true },
    { id: 'u_ana', name: 'Ana (mesera)', pin: '1111', role: 'mesero', active: true },
    { id: 'u_luis', name: 'Luis (mesero)', pin: '3333', role: 'mesero', active: true },
    { id: 'u_coc', name: 'Cocina', pin: '4444', role: 'cocina', active: true },
  ];

  return {
    version: 1,
    config: {
      businessName: 'Mi Restaurante',
      rfc: 'XAXX010101000',
      address: 'Av. Siempre Viva 123, CDMX',
      phone: '55 0000 0000',
      ivaRate: 0.16,
      pricesIncludeIva: true,
      tipOptions: [0, 10, 15, 20],
      ticketFooter: '¡Gracias por su visita!',
      deliveryFee: 30,
      requireSupervisorForCancel: true,
      loyaltyRate: 0.05,
      courses: true,
      kdsSound: true,
      printKitchenTickets: false,
      qrOrdering: true,
      channels: [
        { id: 'propio', name: 'Propio', commission: 0 },
        { id: 'rappi', name: 'Rappi', commission: 25 },
        { id: 'uber', name: 'Uber Eats', commission: 30 },
        { id: 'didi', name: 'DiDi Food', commission: 22 },
      ],
    },
    counters: { folio: 1000 },
    users, areas, tables, categories, products, modGroups, insumos,
    customers: [],
    orders: [],
    shifts: [],
    invLog: [],
    audit: [],
    promotions: [
      { id: 'pr_hh', name: 'Happy hour 2x1 en cerveza', type: '2x1', value: 0, productIds: ['p_cerv'], catIds: [], days: [1, 2, 3, 4, 5], from: '17:00', to: '19:00', active: true },
      { id: 'pr_mar', name: 'Martes de postre -20%', type: 'pct', value: 20, productIds: [], catIds: ['c_pos'], days: [2], from: '00:00', to: '23:59', active: true },
    ],
    reservations: [],
    waitlist: [],
    suppliers: [
      { id: 'sp_carn', name: 'Carnes Selectas del Centro', contact: 'Ventas', phone: '55 1111 2222', email: '', notes: 'Entrega martes y viernes' },
      { id: 'sp_abar', name: 'Abarrotes Mayoreo', contact: 'Mostrador', phone: '55 3333 4444', email: '', notes: '' },
    ],
    purchases: [],
    attendance: [],
    qrRequests: [],
  };
}

/* Completa datos guardados por versiones anteriores sin perder nada. */
function migrate(db) {
  const fresh = seedData();
  for (const k of Object.keys(fresh)) if (db[k] === undefined) db[k] = k === 'promotions' || k === 'suppliers' ? fresh[k] : (Array.isArray(fresh[k]) ? [] : fresh[k]);
  db.config = { ...fresh.config, ...db.config };
  if (!Array.isArray(db.config.quickNotes)) db.config.quickNotes = ['Sin cebolla', 'Sin chile', 'Poca salsa', 'Bien dorada', 'Para llevar', 'Aparte'];
  db.categories.forEach((c) => { if (c.course === undefined) c.course = fresh.categories.find((x) => x.id === c.id)?.course ?? (c.station === 'barra' ? 0 : 2); });
  db.products.forEach((p) => { if (p.limit === undefined) p.limit = null; });
  db.customers.forEach((c) => { c.points = c.points || 0; c.credit = c.credit || 0; c.creditLimit = c.creditLimit || 0; c.visits = c.visits || 0; c.spent = c.spent || 0; });
  db.version = 2;
  return db;
}

/* Almacén del navegador: IndexedDB (cientos de MB) con respaldo en localStorage (5 MB). */
const KV = {
  db: null,
  open() {
    if (this.db !== null) return Promise.resolve(this.db);
    return new Promise((res) => {
      try {
        const r = indexedDB.open('supremesa', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => { this.db = r.result; res(this.db); };
        r.onerror = r.onblocked = () => { this.db = false; res(false); };
      } catch { this.db = false; res(false); }
    });
  },
  tx(mode, fn) {
    return new Promise((res) => {
      if (!this.db) return res(undefined);
      try { const t = this.db.transaction('kv', mode); const q = fn(t.objectStore('kv')); t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => res(undefined); } catch { res(undefined); }
    });
  },
  get(k) { return this.tx('readonly', (s) => s.get(k)); },
  set(k, v) { return this.tx('readwrite', (s) => s.put(v, k)); },
  del(k) { return this.tx('readwrite', (s) => s.delete(k)); },
};

const Store = {
  db: null,
  ns: '',                 // espacio de datos (cada restaurante en la nube guarda aparte)
  listeners: new Set(),
  timer: null,
  bc: typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('supremesa-store') : null,
  key() { return STORE_KEY + (this.ns ? ':' + this.ns : ''); },
  /* Dos copias: localStorage al instante (mientras quepa, ~4 MB) e IndexedDB sin límite práctico.
     Al abrir se usa la más reciente, así un cierre o recarga inmediata no pierde el último cambio. */
  lsFull: false,
  async load() {
    await KV.open();
    let ls = null, lsAt = 0, idb = null;
    try { ls = localStorage.getItem(this.key()); lsAt = Number(localStorage.getItem(this.key() + '.at')) || (ls ? 1 : 0); } catch { /* sin almacenamiento */ }
    if (KV.db) idb = await KV.get(this.key());
    if (idb && !idb.at) idb = { at: 0, db: idb };            // formato anterior
    const raw = idb && idb.at >= lsAt ? idb.db : (ls ? JSON.parse(ls) : idb?.db);
    try {
      this.db = migrate(raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : seedData());
      if (!raw) this.db.config.nuevo = true;               // primer uso: abre la bienvenida
    } catch (e) {
      console.error('Datos dañados, se carga demo', e);
      this.db = seedData();
    }
    this.lsFull = false;
    this.writeLS(Date.now());
    await this.flush();
    return this.db;
  },
  writeLS(at) {
    if (this.lsFull) return;
    try {
      const txt = JSON.stringify(this.db);
      if (txt.length > 4000000) throw new Error('grande');
      localStorage.setItem(this.key(), txt);
      localStorage.setItem(this.key() + '.at', String(at));
    } catch {
      // Ya no cabe: desde aquí solo IndexedDB.
      this.lsFull = true;
      try { localStorage.removeItem(this.key()); localStorage.removeItem(this.key() + '.at'); } catch { /* sin almacenamiento */ }
    }
  },
  /* Guarda sin avisar a la pantalla. */
  cache() {
    const at = Date.now();
    this.writeLS(at);
    clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(at), 250);
  },
  async flush(at = Date.now()) {
    clearTimeout(this.timer); this.timer = null;
    if (!this.db) return;
    if (KV.db) await KV.set(this.key(), { at, db: this.db });
    else if (this.lsFull) console.warn('Sin espacio local: los datos viven solo en esta sesión');
    this.bc?.postMessage(this.key());
  },
  save(notify = true) {
    this.cache();
    if (notify) this.listeners.forEach((fn) => fn());
  },
  /* Tamaño aproximado de los datos, en MB. */
  sizeMB() { try { return JSON.stringify(this.db).length / 1048576; } catch { return 0; } },
  reset() { this.db = migrate(seedData()); this.db.config.nuevo = true; this.save(); },
  onChange(fn) { this.listeners.add(fn); },
  audit(userId, action, detail) {
    this.db.audit.push({ id: uid('ev'), at: nowISO(), userId, action, detail });
  },
  byId(coll, id) { return this.db[coll].find((x) => x.id === id); },
  nextFolio() { this.db.counters.folio += 1; return this.db.counters.folio; },
};

/* Nombre de un modificador para mostrar: «2× Papas». */
const modName = (m) => QrCore.modName(m);
const modsText = (mods, withPrice = false) => (mods || []).map((m) => modName(m) + (withPrice && m.price ? ` +${money(m.price)}` : '')).join(', ');

/* ---------- Cálculos ---------- */
const Calc = {
  lineUnit(item) { return round2(item.price + (item.mods || []).reduce((s, m) => s + (m.price || 0), 0)); },
  /* Importe de la línea con promoción, descuento por producto o cortesía. */
  lineTotal(item) {
    if (item.cancelled || item.courtesy) return 0;
    const u = this.lineUnit(item);
    let t = u * item.qty;
    if (item.promo?.type === '2x1') t = u * (item.qty - Math.floor(item.qty / 2));
    else if (item.promo?.type === 'pct') t *= 1 - item.promo.value / 100;
    if (item.disc) t *= 1 - item.disc / 100;
    return round2(t);
  },
  lineGross(item) { return item.cancelled ? 0 : round2(this.lineUnit(item) * item.qty); },
  promoSavings(order) { return round2(order.items.reduce((s, i) => s + this.lineGross(i) - this.lineTotal(i), 0)); },
  subtotal(order) { return round2(order.items.reduce((s, i) => s + this.lineTotal(i), 0)); },
  discountAmount(order) {
    const sub = this.subtotal(order);
    const d = order.discount;
    if (!d || !d.value) return 0;
    const amt = d.type === '%' ? sub * (d.value / 100) : d.value;
    return round2(Math.min(sub, Math.max(0, amt)));
  },
  deliveryFee(order) { return order.type === 'domicilio' ? round2(order.deliveryFee || 0) : 0; },
  total(order) { return round2(this.subtotal(order) - this.discountAmount(order) + this.deliveryFee(order)); },
  /* Desglose fiscal: si los precios incluyen IVA se extrae; si no, se suma. */
  breakdown(order) {
    const rate = Store.db.config.ivaRate;
    const t = this.total(order);
    if (Store.db.config.pricesIncludeIva) {
      const base = round2(t / (1 + rate));
      return { base, iva: round2(t - base), total: t };
    }
    const iva = round2(t * rate);
    return { base: t, iva, total: round2(t + iva) };
  },
  grandTotal(order) { return this.breakdown(order).total; },
  paid(order) { return round2((order.payments || []).reduce((s, p) => s + p.amount, 0)); },
  tips(order) { return round2((order.payments || []).reduce((s, p) => s + (p.tip || 0), 0)); },
  remaining(order) { return round2(this.grandTotal(order) - this.paid(order)); },
};

const money = (n) => '$' + Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
