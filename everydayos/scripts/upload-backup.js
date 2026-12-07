// Sube un backup a Cloudflare R2 (bucket PRIVADO de backups) y deja en R2 solo
// el último (KEEP_COUNT, por defecto 1). Usa las mismas credenciales R2 de Ajustes
// (site_settings) y el bucket indicado en `r2_backup_bucket` (o la variable
// R2_BACKUP_BUCKET).
//
// Si no hay `r2_backup_bucket`, usa el bucket de imágenes (`r2_bucket`), que es
// PÚBLICO. En ese caso solo acepta archivos cifrados (.enc): un dump en claro
// contiene hashes de contraseñas y datos de usuarios, y nunca debe quedar
// accesible. backup-mysql.sh los cifra con AES-256 antes de subirlos.
//
//   node scripts/upload-backup.js /ruta/al/backup.sql.gz
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');

const PREFIX = 'backups/nexora/';
// Solo se considera "nuestro" (y por tanto borrable) lo que tiene EXACTAMENTE el
// nombre que genera backup-mysql.sh; nunca se toca nada más del bucket.
const OWN_BACKUP = /^backups\/nexora\/[A-Za-z0-9_]+_\d{8}_\d{6}_[0-9a-f]{16}\.(sql|tar)\.gz\.enc$/;

// Claves de R2 de NUESTROS backups que sobran: se conservan solo los `keep`
// más recientes (por defecto 1: siempre queda el último, el resto se borra).
function staleKeys(objects, keep = 1) {
  return objects
    .filter((o) => o.Key && OWN_BACKUP.test(o.Key) && o.LastModified)
    .sort((a, b) => new Date(b.LastModified) - new Date(a.LastModified))
    .slice(Math.max(keep, 1))
    .map((o) => o.Key);
}

// Retención abuelo-padre-hijo: los últimos `daily` días (el más reciente de cada día), las últimas `weekly` semanas y los
// últimos `monthly` meses (el más reciente de cada semana/mes). Con solo `KEEP_COUNT=1` un día malo sobrescribía el único respaldo bueno.
// Las copias de la base (.sql) y de los archivos (.tar) se tratan por separado.
function gfsStale(objects, { daily = 7, weekly = 4, monthly = 3 } = {}) {
  const own = objects.filter((o) => o.Key && OWN_BACKUP.test(o.Key) && o.LastModified);
  const stale = [];
  for (const kind of ['sql', 'tar']) {
    const list = own.filter((o) => o.Key.includes('.' + kind + '.gz.enc')).sort((a, b) => new Date(b.LastModified) - new Date(a.LastModified));
    const keep = new Set();
    const take = (keyOf, max) => { const seen = new Set(); for (const o of list) { const k = keyOf(new Date(o.LastModified)); if (seen.has(k)) continue; if (seen.size >= max) break; seen.add(k); keep.add(o.Key); } };
    const day = (d) => d.toISOString().slice(0, 10);
    const week = (d) => { const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); return day(t); };
    const month = (d) => d.toISOString().slice(0, 7);
    take(day, daily); take(week, weekly); take(month, monthly);
    if (list[0]) keep.add(list[0].Key);
    list.forEach((o) => { if (!keep.has(o.Key)) stale.push(o.Key); });
  }
  return stale;
}

async function main() {
  const file = process.argv[2];
  if (!file || !fs.existsSync(file)) throw new Error('Uso: node scripts/upload-backup.js /ruta/al/backup.sql.gz');
  const keep = Number(process.env.KEEP_COUNT || 1);

  const { PutObjectCommand, ListObjectsV2Command, DeleteObjectsCommand } = require('@aws-sdk/client-s3');
  const settings = require('../lib/settings');
  const { getClient } = require('../lib/storage');

  const client = await getClient();
  if (!client) throw new Error('R2 no está configurado en Ajustes (cuenta/claves).');
  const publicBucket = await settings.getSetting('r2_bucket');
  const bucket = process.env.R2_BACKUP_BUCKET || (await settings.getSetting('r2_backup_bucket')) || publicBucket;
  if (!bucket) throw new Error('R2 no tiene bucket configurado en Ajustes.');
  if (bucket === publicBucket && !file.endsWith('.enc')) {
    throw new Error(`"${bucket}" es un bucket público: solo se suben backups cifrados (.enc).`);
  }

  const key = PREFIX + path.basename(file);
  const step = async (name, cmd) => {
    try { return await client.send(cmd); } catch (e) {
      const code = e.name || e.Code || 'Error';
      const status = e.$metadata && e.$metadata.httpStatusCode;
      const hint = code === 'NoSuchBucket' ? 'el bucket no existe con ese nombre exacto'
        : (status === 403 || code === 'AccessDenied') ? 'el token no tiene permiso Object Read & Write sobre este bucket'
        : (code === 'InvalidAccessKeyId' || code === 'SignatureDoesNotMatch') ? 'Access Key ID o Secret incorrectos'
        : '';
      throw new Error(`${name} en bucket "${bucket}" falló: ${code}${status ? ' (HTTP ' + status + ')' : ''}${hint ? ' — ' + hint : ''}`);
    }
  };
  await step('Subida', new PutObjectCommand({
    Bucket: bucket, Key: key, Body: fs.readFileSync(file), ContentType: 'application/octet-stream',
  }));
  console.log(`R2 OK s3://${bucket}/${key}`);

  const listed = await step('Listado', new ListObjectsV2Command({ Bucket: bucket, Prefix: PREFIX }));
  // KEEP_COUNT explícito => comportamiento antiguo (conservar solo N); si no, retención 7 diarios + 4 semanales + 3 mensuales.
  const old = process.env.KEEP_COUNT ? staleKeys(listed.Contents || [], keep) : gfsStale(listed.Contents || []);
  if (old.length) {
    await step('Limpieza', new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: old.map((Key) => ({ Key })) } }));
    console.log(`R2: eliminados ${old.length} backups anteriores (retención: ${process.env.KEEP_COUNT ? keep + ' más recientes' : '7 diarios, 4 semanales, 3 mensuales'})`);
  }
}

module.exports = { staleKeys, gfsStale };

if (require.main === module) {
  main().then(() => process.exit(0)).catch((e) => { console.error('Error R2:', e.message); process.exit(1); });
}
