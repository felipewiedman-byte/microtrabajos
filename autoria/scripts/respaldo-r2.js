// Respaldos cifrados en tu Cloudflare R2 (carpeta respaldos/ del mismo bucket).
//   node scripts/respaldo-r2.js subir  <archivo.sql.gz>     cifra y sube; deja en R2 solo la copia más reciente (COPIAS_R2, por defecto 1)
//   node scripts/respaldo-r2.js listar                       muestra los respaldos guardados
//   node scripts/respaldo-r2.js bajar  <nombre> > salida.sql.gz   descarga y descifra
// El cifrado (AES-256-GCM) usa SECRETS_KEY del .env: guarda esa clave aparte, sin ella no se puede abrir el respaldo.
require('dotenv').config();
const crypto = require('crypto'); const fs = require('fs');
const MAGIC = Buffer.from('ARB1');
const llave = (salt) => crypto.scryptSync(process.env.SECRETS_KEY || process.env.SESSION_SECRET || '', salt, 32);

function cifrar(buf) {
  if (!(process.env.SECRETS_KEY || process.env.SESSION_SECRET)) throw new Error('Falta SECRETS_KEY en el .env');
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', llave(salt), iv);
  const ct = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), ct]);
}
function descifrar(buf) {
  if (!buf.subarray(0, 4).equals(MAGIC)) throw new Error('Este archivo no es un respaldo de Autoría');
  const d = crypto.createDecipheriv('aes-256-gcm', llave(buf.subarray(4, 20)), buf.subarray(20, 32));
  d.setAuthTag(buf.subarray(32, 48));
  try { return Buffer.concat([d.update(buf.subarray(48)), d.final()]); }
  catch { throw new Error('No se pudo descifrar: la clave SECRETS_KEY no coincide o el archivo está dañado'); }
}

async function main(r2) {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'subir') {
    const nombre = require('path').basename(arg || '');
    if (!arg || !fs.existsSync(arg)) throw new Error('Indica el archivo a subir');
    const key = 'respaldos/' + nombre + '.enc';
    const dato = cifrar(fs.readFileSync(arg));
    await r2.putBuffer(key, dato, 'application/octet-stream');
    // Solo se borran las copias viejas cuando la nueva está confirmada con su tamaño completo
    const h = await r2.head(key);
    if (!h || Number(h.ContentLength) !== dato.length) throw new Error('La subida no quedó confirmada en R2: se conservan las copias anteriores');
    const guardar = Math.max(1, Number(process.env.COPIAS_R2 || 1));
    const todos = (await r2.list('respaldos/')).sort((a, b) => new Date(b.LastModified) - new Date(a.LastModified));
    const sobran = todos.filter((o, i) => i >= guardar && o.Key !== key);
    for (const o of sobran) await r2.remove(o.Key);
    console.log(`R2: respaldo guardado cifrado (${key}). Copias en la nube: ${todos.length - sobran.length}${sobran.length ? ` (se borraron ${sobran.length} viejas)` : ''}.`);
  } else if (cmd === 'listar') {
    const todos = (await r2.list('respaldos/')).sort((a, b) => new Date(b.LastModified) - new Date(a.LastModified));
    if (!todos.length) console.log('No hay respaldos en R2.');
    for (const o of todos) console.log(`${o.Key.replace('respaldos/', '')}  ${(o.Size / 1048576).toFixed(2)} MB  ${new Date(o.LastModified).toISOString()}`);
  } else if (cmd === 'bajar') {
    const out = await r2.getObject('respaldos/' + require('path').basename(arg || ''));
    const chunks = []; for await (const c of out.Body) chunks.push(c);
    process.stdout.write(descifrar(Buffer.concat(chunks)));
  } else throw new Error('Uso: subir <archivo> | listar | bajar <nombre>');
}
module.exports = { cifrar, descifrar, main };
if (require.main === module) main(require('../lib/r2')).catch((e) => { console.error('Error:', e.message); process.exit(1); });
