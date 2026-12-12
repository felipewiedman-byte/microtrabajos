const crypto = require('crypto');
const fs = require('fs');

const GENESIS = '0'.repeat(64);
const sha256Buf = (b) => crypto.createHash('sha256').update(b).digest('hex');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

function hashFile(filePath) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(filePath).on('data', (d) => h.update(d))
      .on('end', () => resolve(h.digest('hex'))).on('error', reject);
  });
}

// registeredAt: Date en UTC → texto ISO estable
function entryHash(prevHash, fileHash, userId, registeredAt) {
  return sha256([prevHash, fileHash, userId, new Date(registeredAt).toISOString()].join('|'));
}

// Recorre el libro y devuelve { ok, brokenAt }
function verifyChain(rows) {
  let prev = GENESIS;
  for (const r of rows) {
    if (r.prev_hash !== prev || r.entry_hash !== entryHash(prev, r.file_hash, r.user_id, r.registered_at)) {
      return { ok: false, brokenAt: r.id };
    }
    prev = r.entry_hash;
  }
  return { ok: true };
}

const newCode = () => crypto.randomBytes(8).toString('hex').toUpperCase();

module.exports = { GENESIS, sha256Buf, sha256, hashFile, entryHash, verifyChain, newCode };
