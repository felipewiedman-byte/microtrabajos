const crypto = require('crypto');

const GENESIS = '0'.repeat(64);
const sha256Buf = (b) => crypto.createHash('sha256').update(b).digest('hex');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// registeredAt: Date en UTC → texto ISO estable
function entryHash(prevHash, fileHash, userId, registeredAt) {
  return sha256([prevHash, fileHash, userId, new Date(registeredAt).toISOString()].join('|'));
}

// Recorre el libro y devuelve { ok, brokenAt, last }. `from` permite verificar por tandas (hash del último eslabón ya verificado)
function verifyChain(rows, from = GENESIS) {
  let prev = from;
  for (const r of rows) {
    if (r.prev_hash !== prev || r.entry_hash !== entryHash(prev, r.file_hash, r.user_id, r.registered_at)) {
      return { ok: false, brokenAt: r.id };
    }
    prev = r.entry_hash;
  }
  return { ok: true, last: prev };
}

const newCode = () => crypto.randomBytes(8).toString('hex').toUpperCase();

module.exports = { GENESIS, sha256Buf, sha256, entryHash, verifyChain, newCode };
