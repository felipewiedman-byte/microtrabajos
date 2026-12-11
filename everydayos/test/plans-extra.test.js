'use strict';
const assert = require('assert');
const menus = require('../lib/menus');
const packs = require('../lib/packs');
const X = require('../lib/plans-extra');
let fails = 0;
const t = (n, f) => { try { f(); console.log('ok   ' + n); } catch (e) { fails++; console.log('FAIL ' + n + ' — ' + e.message); } };
t('hora válida', () => { assert.ok(X.validTime('07:30') && X.validTime('23:59')); assert.ok(!X.validTime('24:00') && !X.validTime('7:30') && !X.validTime('abc')); });
t('los 3 planes de comida traen ingredientes cada día', () => {
  ['menu-economico-14-dias', 'control-calorias-30', 'desayunos-saludables-14'].forEach((k) => { const p = packs.get(k), q = packs.resolveParams(p, {}); for (let n = 1; n <= p.days; n++) assert.ok(p.day(n, q).foods.length, k + ' ' + n); });
});
t('lista de compras suma y nombra', () => {
  const p = packs.get('menu-economico-14-dias'), q = packs.resolveParams(p, {});
  const l = menus.shopping([1, 2, 3, 4, 5, 6, 7].map((n) => p.day(n, q).foods));
  assert.ok(l.length >= 8); l.forEach((i) => assert.ok(i.name && /\d/.test(i.quantity), JSON.stringify(i)));
  assert.strictEqual(new Set(l.map((i) => i.name)).size, l.length);
});
process.exit(fails ? 1 : 0);
