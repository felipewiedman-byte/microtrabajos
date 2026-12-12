// Aplica las migraciones pendientes de /migrations (en orden). Seguro de repetir.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

(async () => {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USER,
    password: process.env.DB_PASSWORD, database: process.env.DB_NAME, multipleStatements: true,
  });
  await conn.query('CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(100) PRIMARY KEY, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
  const dir = path.join(__dirname, '..', 'migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const [done] = await conn.query('SELECT name FROM schema_migrations');
  const applied = new Set(done.map((r) => r.name));
  // Instalaciones anteriores aplicaron el esquema base a mano: se marca como hecho.
  if (!applied.size) {
    const [t] = await conn.query("SHOW TABLES LIKE 'users'");
    if (t.length) { await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [files[0]]); applied.add(files[0]); }
  }
  for (const f of files) {
    if (applied.has(f)) continue;
    await conn.query(fs.readFileSync(path.join(dir, f), 'utf8'));
    await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [f]);
    console.log('Aplicada', f);
  }
  console.log('Base al día.');
  await conn.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
