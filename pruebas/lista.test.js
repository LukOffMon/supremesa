'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = vm.createContext({ round2: (n) => Math.round(n * 100) / 100, uid: (() => { let i = 0; return (p) => p + ++i; })() });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/js/bienvenida.js'), 'utf8') + ';this.Lista=Lista;', ctx);
const leer = (t) => ctx.Lista.leer(t).map((x) => [x.cat, x.name, x.price]);

test('lee listas como las escribe la gente', () => {
  assert.deepEqual(leer('TACOS:\n- Taco de pastor ..... $25\nTaco de bistec $28.50\n\n# Bebidas\nAgua 1 L 30\nCoca-Cola 600 ml - 32 pesos\nParrillada para 4, 1,250.00'), [
    ['TACOS', 'Taco de pastor', 25], ['TACOS', 'Taco de bistec', 28.5], ['Bebidas', 'Agua 1 L', 30], ['Bebidas', 'Coca-Cola 600 ml', 32], ['Bebidas', 'Parrillada para 4', 1250]]);
});
test('no inventa platillos', () => { assert.deepEqual(leer('\n  \n25\n---\nHorario'), []); });
test('repetir la lista solo cambia precios', () => {
  const db = { categories: [], products: [] };
  ctx.Lista.agregar(db, ctx.Lista.leer('Tacos\nPastor 25'));
  const r = ctx.Lista.agregar(db, ctx.Lista.leer('tacos\npastor 27'));
  assert.deepEqual([r.nuevos, r.cambiados, db.products.length, db.products[0].price], [0, 1, 1, 27]);
});
