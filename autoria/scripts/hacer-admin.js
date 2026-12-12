// Uso: node scripts/hacer-admin.js correo@ejemplo.com   (la cuenta debe existir)
require('dotenv').config();
const db = require('../lib/db');
(async () => {
  const email = (process.argv[2] || '').toLowerCase().trim();
  const [r] = await db.query('UPDATE users SET is_admin=1 WHERE email=?', [email]);
  console.log(r.affectedRows ? `${email} ahora es administrador.` : 'No existe una cuenta con ese correo. Créala primero en /crear-cuenta.');
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
