// Cambia la contraseña de una cuenta desde el servidor: node scripts/clave.js correo@dominio.com
// Pide la clave nueva por la terminal (no queda en el historial ni se envía a ningún lado).
const readline = require('readline');
const bcrypt = require('bcryptjs');
const db = require('../lib/db');
const email = (process.argv[2] || '').toLowerCase().trim();
if (!email) { console.log('Uso: node scripts/clave.js correo@dominio.com'); process.exit(1); }
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
rl._writeToOutput = function (s) { if (s.includes('Clave nueva')) rl.output.write(s); };
rl.question('Clave nueva (mínimo 8 caracteres, no se verá al escribir): ', async (p) => {
  rl.close(); console.log('');
  if (p.length < 8) { console.log('Muy corta.'); process.exit(1); }
  const [r] = await db.query('UPDATE users SET password_hash=?, disabled=0 WHERE email=?', [await bcrypt.hash(p, 11), email]);
  console.log(r.affectedRows ? 'Listo: contraseña cambiada y cuenta activa.' : 'No existe una cuenta con ese correo.');
  process.exit(0);
});
