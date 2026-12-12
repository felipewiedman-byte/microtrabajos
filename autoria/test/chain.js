const assert = require('assert');
const { GENESIS, entryHash, verifyChain } = require('../lib/chain');

const t = (n) => new Date(Date.UTC(2026, 0, 1, 0, 0, n));
const rows = [];
let prev = GENESIS;
for (let i = 1; i <= 3; i++) {
  const fh = String(i).repeat(64).slice(0, 64);
  const e = entryHash(prev, fh, 7, t(i));
  rows.push({ id: i, file_hash: fh, user_id: 7, prev_hash: prev, entry_hash: e, registered_at: t(i) });
  prev = e;
}
assert.ok(verifyChain(rows).ok, 'cadena válida');
rows[1].file_hash = 'f'.repeat(64);
assert.deepStrictEqual(verifyChain(rows), { ok: false, brokenAt: 2 }, 'detecta manipulación');
console.log('chain OK');
