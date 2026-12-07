// Crea un administrador desde la línea de comandos (sin abrir /setup en la web).
//   node scripts/crear-admin.js "Nombre" correo@dominio.com
// La contraseña se pide por la terminal (no queda en el historial). Mínimo 8 caracteres.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const readline = require('readline');
const db = require('../lib/db');
const { createAdmin } = require('../admin/lib/admin-auth');

async function main() {
  const [name, email] = process.argv.slice(2);
  if (!name || !email) throw new Error('Uso: node scripts/crear-admin.js "Nombre" correo@dominio.com');
  await db.ping(); await db.migrate();
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: false });
  const password = await new Promise((r) => rl.question('Contraseña (mínimo 8 caracteres): ', (a) => { rl.close(); r(a.trim()); }));
  const a = await createAdmin({ name, email, password });
  console.log('Administrador creado:', a.email);
}
main().then(() => process.exit(0)).catch((e) => { console.error('Error:', e.message); process.exit(1); });
