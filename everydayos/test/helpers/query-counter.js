// Precarga para pruebas: anota cada consulta SQL de la app en el archivo QCOUNT_FILE.
const Module = require('module');
const fs = require('fs');
const orig = Module._load;
Module._load = function load(req, parent, ...rest) {
  const m = orig.call(this, req, parent, ...rest);
  if (/(^|[\\/])db(\.js)?$/.test(req) && m && typeof m.query === 'function' && !m.__counted) {
    m.__counted = true;
    const q = m.query;
    m.query = function query(sql, ...a) { fs.appendFileSync(process.env.QCOUNT_FILE, String(sql).replace(/\s+/g, ' ').slice(0, 90) + '\n'); return q.call(this, sql, ...a); };
  }
  return m;
};
