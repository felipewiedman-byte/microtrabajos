const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DB_PATH = path.join(__dirname, '..', 'data', 'db.json');

function emptyDb() {
  return { users: [], sources: [], events: [], nextId: 1 };
}

function load() {
  if (!fs.existsSync(DB_PATH)) {
    const db = emptyDb();
    save(db);
    return db;
  }
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  if (!raw.trim()) return emptyDb();
  try {
    return JSON.parse(raw);
  } catch {
    return emptyDb();
  }
}

function save(db) {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_PATH);
}

function nextId(db) {
  const id = db.nextId || 1;
  db.nextId = id + 1;
  return String(id);
}

// Serializes writes so concurrent requests never clobber each other.
let writeChain = Promise.resolve();
function withDb(fn) {
  writeChain = writeChain.then(() => {
    const db = load();
    const result = fn(db);
    save(db);
    return result;
  }).catch((err) => {
    // keep the chain alive even if one operation throws
    throw err;
  });
  return writeChain;
}

function readDb() {
  return load();
}

function hashContent(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

module.exports = { load, save, nextId, withDb, readDb, hashContent, DB_PATH };
