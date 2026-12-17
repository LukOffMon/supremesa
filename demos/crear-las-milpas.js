/* Genera un respaldo de demostración para el prospecto Las Milpas (taquería, Jesús María, Ags.).
   Solo usa nombres de platillos y precios públicos de su menú para la prueba; recetas y existencias son de ejemplo.
   Uso: node demos/crear-las-milpas.js  →  demos/las-milpas.json  (Configuración → Restaurar respaldo) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = { console, localStorage: undefined, indexedDB: undefined };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/js/store.js'), 'utf8') + '\nthis.seedData = seedData;', ctx);
const db = ctx.seedData();

const cat = (id, name, color, station, course) => ({ id, name, color, station, course });
db.categories = [
  cat('c_cla', 'Los clásicos', '#ef4444', 'plancha', 0),
  cat('c_arr', 'Arrachera', '#b45309', 'plancha', 0),
  cat('c_bir', 'Birria y menudo', '#dc2626', 'cocina', 0),
  cat('c_gor', 'Gorditas y quesadillas', '#f59e0b', 'comal', 0),
  cat('c_beb', 'Bebidas', '#06b6d4', 'barra', 0),
  cat('c_vas', 'Vasos preparados', '#10b981', 'barra', 0),
  cat('c_pos', 'Postres', '#ec4899', 'barra', 0),
];

const opts = (names, price = 0) => names.map((name) => ({ name, price }));
db.modGroups = [
  { id: 'm_carne', name: 'Carne', min: 1, max: 1, options: opts(['Barbacoa', 'Birria', 'Bistec', 'Macho', 'Chorizo', 'Hígado', 'Planchados', 'Mixto']) },
  { id: 'm_queso10', name: 'Con queso', min: 0, max: 1, options: opts(['Con queso'], 10) },
  { id: 'm_queso4', name: 'Con queso', min: 0, max: 1, options: opts(['Con queso'], 4) },
  { id: 'm_queso3', name: 'Con queso', min: 0, max: 1, options: opts(['Con queso'], 3) },
  { id: 'm_coccion', name: 'Preparación', min: 1, max: 1, options: opts(['De comal', 'Frita']) },
  { id: 'm_guisado', name: 'Guisado', min: 1, max: 1, repeat: true, options: opts(['Chicharrón prensado verde', 'Chicharrón prensado rojo', 'Frijoles', 'Arroz', 'Trocito', 'Buche', 'Chicharrón duro', 'Nopales', 'Queso', 'Huevo', 'Deshebrada', 'Papas', 'Rajas']) },
  { id: 'm_guisado3', name: 'Tres guisados', min: 3, max: 3, options: opts(['Chicharrón prensado verde', 'Chicharrón prensado rojo', 'Frijoles', 'Arroz', 'Trocito', 'Buche', 'Chicharrón duro', 'Nopales', 'Deshebrada', 'Papas', 'Rajas']) },
  { id: 'm_agua', name: 'Sabor', min: 1, max: 1, options: opts(['Limón', 'Jamaica', 'Rompope', 'Horchata', 'Taro']) },
  { id: 'm_salsa', name: 'Salsa', min: 0, max: 1, options: opts(['Verde', 'Roja', 'Sin salsa']) },
];

db.insumos = [
  ['i_tort', 'Tortilla de maíz', 'pz', 600, 150, 0.6],
  ['i_masa', 'Masa (kg)', 'kg', 25, 6, 22],
  ['i_carne', 'Carne surtida', 'kg', 30, 8, 180],
  ['i_arr', 'Arrachera', 'kg', 10, 3, 330],
  ['i_bir', 'Birria', 'kg', 20, 5, 210],
  ['i_men', 'Menudo (litro)', 'l', 15, 4, 60],
  ['i_ques', 'Queso', 'kg', 8, 2, 150],
  ['i_bol', 'Bolillo', 'pz', 60, 15, 3],
  ['i_ref', 'Refresco 600 ml', 'pz', 72, 24, 14],
  ['i_cerv', 'Cerveza media', 'pz', 96, 24, 17],
].map(([id, name, unit, stock, min, cost]) => ({ id, name, unit, stock, min, cost }));

const P = (id, name, catId, price, modGroups = [], recipe = []) => ({ id, name, catId, price, modGroups, recipe, active: true, limit: null });
const tortilla = (n) => [{ insumoId: 'i_tort', qty: n }];
db.products = [
  P('p_taco', 'Taco', 'c_cla', 22, ['m_carne', 'm_salsa'], [...tortilla(1), { insumoId: 'i_carne', qty: 0.04 }]),
  P('p_bqo', 'Barbiquezo', 'c_cla', 28, ['m_carne', 'm_salsa'], [...tortilla(1), { insumoId: 'i_carne', qty: 0.05 }]),
  P('p_bqa', 'Barbiqueza', 'c_cla', 38, ['m_carne', 'm_salsa'], [...tortilla(1), { insumoId: 'i_carne', qty: 0.07 }]),
  P('p_torta', 'Torta', 'c_cla', 50, ['m_carne', 'm_queso10'], [{ insumoId: 'i_bol', qty: 1 }, { insumoId: 'i_carne', qty: 0.1 }]),
  P('p_tarr', 'Taco de arrachera', 'c_arr', 30, ['m_salsa'], [...tortilla(1), { insumoId: 'i_arr', qty: 0.05 }]),
  P('p_bqoarr', 'Barbiquezo de arrachera', 'c_arr', 38, ['m_salsa'], [...tortilla(1), { insumoId: 'i_arr', qty: 0.06 }]),
  P('p_bqaarr', 'Barbiqueza de arrachera', 'c_arr', 45, ['m_salsa'], [...tortilla(1), { insumoId: 'i_arr', qty: 0.08 }]),
  P('p_tortarr', 'Torta de arrachera', 'c_arr', 60, ['m_queso10'], [{ insumoId: 'i_bol', qty: 1 }, { insumoId: 'i_arr', qty: 0.12 }]),
  P('p_birm', 'Birria mediana', 'c_bir', 110, [], [{ insumoId: 'i_bir', qty: 0.3 }]),
  P('p_birg', 'Birria grande', 'c_bir', 120, [], [{ insumoId: 'i_bir', qty: 0.4 }]),
  P('p_bir1k', 'Birria-barbacoa 1 kg (para llevar)', 'c_bir', 650, [], [{ insumoId: 'i_bir', qty: 1 }]),
  P('p_menc', 'Menudo chico (domingo)', 'c_bir', 95, [], [{ insumoId: 'i_men', qty: 0.4 }]),
  P('p_menm', 'Menudo mediano (domingo)', 'c_bir', 110, [], [{ insumoId: 'i_men', qty: 0.55 }]),
  P('p_meng', 'Menudo grande (domingo)', 'c_bir', 120, [], [{ insumoId: 'i_men', qty: 0.7 }]),
  P('p_gor', 'Gordita', 'c_gor', 28, ['m_coccion', 'm_guisado', 'm_queso4'], [{ insumoId: 'i_masa', qty: 0.09 }]),
  P('p_gorc', 'Gordita con carne', 'c_gor', 35, ['m_coccion', 'm_carne', 'm_queso3'], [{ insumoId: 'i_masa', qty: 0.09 }, { insumoId: 'i_carne', qty: 0.05 }]),
  P('p_ques', 'Quesadilla', 'c_gor', 38, ['m_coccion', 'm_guisado', 'm_carne'], [{ insumoId: 'i_masa', qty: 0.12 }, { insumoId: 'i_ques', qty: 0.04 }]),
  P('p_quesc', 'Quesadilla con carne', 'c_gor', 48, ['m_coccion', 'm_carne'], [{ insumoId: 'i_masa', qty: 0.12 }, { insumoId: 'i_ques', qty: 0.04 }, { insumoId: 'i_carne', qty: 0.06 }]),
  P('p_ttg', 'Taco torteado de guisado', 'c_gor', 25, ['m_guisado'], [{ insumoId: 'i_masa', qty: 0.07 }]),
  P('p_ttc', 'Taco torteado de carne', 'c_gor', 48, ['m_carne'], [{ insumoId: 'i_masa', qty: 0.07 }, { insumoId: 'i_carne', qty: 0.06 }]),
  P('p_tcol', 'Taco de colores', 'c_gor', 15, ['m_guisado'], [{ insumoId: 'i_masa', qty: 0.05 }]),
  P('p_bol', 'Bolillo', 'c_gor', 35, ['m_guisado'], [{ insumoId: 'i_bol', qty: 1 }]),
  P('p_plato', 'Plato 3 guisados', 'c_gor', 55, ['m_guisado3']),
  P('p_tortt', 'Tortilla torteada', 'c_gor', 5, [], [{ insumoId: 'i_masa', qty: 0.05 }]),
  P('p_cafe', 'Café de olla', 'c_beb', 30),
  P('p_cafe1', 'Café de olla 1 L', 'c_beb', 55),
  P('p_refr', 'Refresco retornable', 'c_beb', 30),
  P('p_ref6', 'Refresco 600 ml', 'c_beb', 35, [], [{ insumoId: 'i_ref', qty: 1 }]),
  P('p_te', 'Té helado', 'c_beb', 35),
  P('p_nect', 'Néctar', 'c_beb', 28),
  P('p_chico', 'Refresco o jugo chico', 'c_beb', 17),
  P('p_aguan', 'Agua natural', 'c_beb', 25),
  P('p_suero', 'Suero', 'c_beb', 40),
  P('p_agua1', 'Agua de sabor 1 L', 'c_beb', 50, ['m_agua']),
  P('p_agua5', 'Agua de sabor ½ L', 'c_beb', 30, ['m_agua']),
  P('p_cerv', 'Cerveza media', 'c_beb', 35, [], [{ insumoId: 'i_cerv', qty: 1 }]),
  P('p_gringa', 'Gringa (vaso preparado)', 'c_vas', 30),
  P('p_mich', 'Michelada (vaso preparado)', 'c_vas', 25),
  P('p_chel', 'Chelada (vaso preparado)', 'c_vas', 20),
  P('p_dur', 'Duraznos en almíbar', 'c_pos', 45),
  P('p_chong', 'Chongos zamoranos', 'c_pos', 50),
  P('p_arroz', 'Arroz con leche', 'c_pos', 30),
  P('p_churro', 'Churro de azúcar', 'c_pos', 10),
  P('p_churrr', 'Churro relleno', 'c_pos', 12),
];

// Reglas por platillo: la misma lista de guisados sirve para todos, pero la quesadilla admite
// combinar hasta 3 guisados y sumar carne (+$10 c/u, como la diferencia con la quesadilla con carne).
// Precios de ejemplo: se confirman con el negocio.
const byId = (id) => db.products.find((p) => p.id === id);
byId('p_ques').modCfg = { m_guisado: { min: 0, max: 3 }, m_carne: { min: 0, max: 2, free: 0, extra: 10 } };
byId('p_bol').modCfg = { m_guisado: { max: 2 } };
db.config.quickNotes = ['Sin cebolla', 'Sin cilantro', 'Sin salsa', 'Salsa aparte', 'Bien dorada', 'Para llevar'];

// Menudo solo los domingos: se apaga entre semana desde Menú → Disponibles. La demo lo deja activo.
db.areas = [{ id: 'a_salon', name: 'Salón' }, { id: 'a_most', name: 'Mostrador' }];
db.tables = [];
for (let i = 1; i <= 10; i++) db.tables.push({ id: 't_' + i, name: String(i), areaId: 'a_salon', seats: 4, x: ((i - 1) % 5) * 130 + 20, y: Math.floor((i - 1) / 5) * 130 + 20, shape: i % 2 ? 'round' : 'rect' });
for (let i = 1; i <= 4; i++) db.tables.push({ id: 't_M' + i, name: 'M' + i, areaId: 'a_most', seats: 1, x: (i - 1) * 110 + 20, y: 40, shape: 'round' });

db.users = [
  { id: 'u_admin', name: 'Dueño', pin: '1234', role: 'admin', active: true },
  { id: 'u_caja', name: 'Caja', pin: '2222', role: 'cajero', active: true },
  { id: 'u_m1', name: 'Mesero 1', pin: '1111', role: 'mesero', active: true },
  { id: 'u_m2', name: 'Mesero 2', pin: '3333', role: 'mesero', active: true },
  { id: 'u_coc', name: 'Cocina', pin: '4444', role: 'cocina', active: true },
];

Object.assign(db.config, {
  businessName: 'Las Milpas (demo)',
  rfc: 'XAXX010101000',
  address: 'Av. Alejandro de la Cruz Saucedo 700, Local 1, Jesús María, Ags.',
  phone: '449 265 7985',
  deliveryFee: 0,
  courses: false,
  ticketFooter: '¡Gracias! Pide por WhatsApp 449 265 7985',
  channels: [
    { id: 'propio', name: 'Propio', commission: 0 },
    { id: 'whatsapp', name: 'WhatsApp', commission: 0 },
    { id: 'telefono', name: 'Teléfono', commission: 0 },
  ],
});
db.promotions = [];
db.suppliers = [{ id: 'sp_carn', name: 'Proveedor de carne (ejemplo)', contact: '', phone: '', email: '', notes: '' }];

// Historial de EJEMPLO (14 días) para que Inicio, Reportes y Cortes muestren datos desde el primer
// minuto. Todo va marcado como ejemplo y las fechas se recorren al día de hoy cuando se carga la demo.
// En Ajustes → «Borrar ventas de ejemplo» se limpia antes de usarla en serio.
let seed = 20261217;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const base = new Date(); base.setHours(0, 0, 0, 0);
const at = (day, h, m) => new Date(base.getTime() - day * 864e5 + (h * 60 + m) * 6e4).toISOString();
const popular = ['p_gor', 'p_gor', 'p_gorc', 'p_ques', 'p_taco', 'p_taco', 'p_tarr', 'p_birm', 'p_torta', 'p_agua5', 'p_agua1', 'p_refr', 'p_cafe', 'p_cerv', 'p_churro', 'p_arroz']
  .filter((id) => db.products.some((p) => p.id === id));
const pool = popular.length >= 6 ? popular : db.products.map((p) => p.id);
const meseros = ['u_m1', 'u_m2'];
const metodos = ['efectivo', 'efectivo', 'efectivo', 'tarjeta', 'transferencia'];
let folio = 1000, lid = 0;
db.orders = []; db.shifts = [];
for (let day = 14; day >= 1; day--) {
  const d = new Date(base.getTime() - day * 864e5);
  const dom = d.getDay() === 0;
  const sid = 's_ej' + day;
  const n = (dom ? 55 : 32) + Math.floor(rnd() * 14);
  for (let k = 0; k < n; k++) {
    const h = 8 + Math.floor(rnd() * 8), m = Math.floor(rnd() * 60);
    const items = [];
    const lines = 1 + Math.floor(rnd() * 4);
    for (let j = 0; j < lines; j++) {
      const pid = dom && j === 0 && rnd() < 0.4 ? 'p_menm' : pick(pool);
      const p = db.products.find((x) => x.id === pid);
      if (!p) throw new Error('producto ' + pid);
      const it = items.find((i) => i.productId === p.id);
      if (it) { it.qty++; continue; }
      items.push({ id: 'l_ej' + (++lid), productId: p.id, name: p.name, price: p.price, qty: 1 + (rnd() < 0.25 ? 1 : 0), mods: [], notes: '', sent: true, kds: 'entregado', cancelled: false, seat: null, course: 0, promo: null, disc: 0, courtesy: false, sentAt: at(day, h, m) });
    }
    const total = items.reduce((s, i) => s + i.price * i.qty, 0);
    const mesa = rnd() < 0.7;
    const close = at(day, h, Math.min(m + 25 + Math.floor(rnd() * 20), 59 + 60));
    const tip = mesa && rnd() < 0.5 ? Math.round(total * 0.1) : 0;
    db.orders.push({
      id: 'o_ej' + (++folio), folio, type: mesa ? 'mesa' : 'llevar', status: 'pagada', sample: true,
      tableId: mesa ? pick(db.tables).id : null, guests: mesa ? 1 + Math.floor(rnd() * 4) : 1, waiterId: pick(meseros),
      items, discount: null, payments: [{ method: pick(metodos), amount: total, tip, at: close }],
      openedAt: at(day, h, m), closedAt: close, customer: mesa ? null : { name: 'Para llevar', phone: '' },
      deliveryFee: 0, deliveryStatus: null, driver: '', precuentaAt: null, notes: '', shiftId: sid, cashierId: 'u_caja',
      channel: mesa ? undefined : pick(['propio', 'whatsapp', 'telefono']),
    });
  }
  db.shifts.push({ id: sid, sample: true, openedAt: at(day, 7, 30), openedBy: 'u_caja', initialCash: 1000, movements: [], closedAt: at(day, 18, 30), closedBy: 'u_caja', countedCash: null, notes: 'Corte de ejemplo' });
}
db.counters.folio = folio;
db.config.demo = { id: 'las-milpas', base: base.toISOString(), hint: 'Demo Las Milpas: Dueño 1234 · Caja 2222 · Mesero 1111 / 3333 · Cocina 4444' };

fs.writeFileSync(path.join(__dirname, 'las-milpas.json'), JSON.stringify(db, null, 1));
console.log('historial de ejemplo:', db.orders.length, 'ventas en', db.shifts.length, 'cortes');
console.log('demos/las-milpas.json:', db.products.length, 'productos,', db.tables.length, 'mesas');
