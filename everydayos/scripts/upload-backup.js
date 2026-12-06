// Sube un backup a Cloudflare R2 (bucket PRIVADO de backups) y borra de R2 los
// que pasen de KEEP_DAYS. Usa las mismas credenciales R2 de Ajustes
// (site_settings) y el bucket indicado en `r2_backup_bucket` (o la variable
// R2_BACKUP_BUCKET).
//
// Por seguridad se NIEGA a usar el bucket público de imágenes (`r2_bucket`):
// un dump de la base contiene hashes de contraseñas y datos de usuarios.
//
//   node scripts/upload-backup.js /ruta/al/backup.sql.gz
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');

const PREFIX = 'backups/';

// Claves de R2 que ya superaron la retención (función pura, con prueba).
function expiredKeys(objects, keepDays, now = Date.now()) {
  const limit = now - keepDays * 24 * 3600 * 1000;
  return objects
    .filter((o) => o.Key && o.Key.startsWith(PREFIX) && o.LastModified && new Date(o.LastModified).getTime() < limit)
    .map((o) => o.Key);
}

async function main() {
  const file = process.argv[2];
  if (!file || !fs.existsSync(file)) throw new Error('Uso: node scripts/upload-backup.js /ruta/al/backup.sql.gz');
  const keepDays = Number(process.env.KEEP_DAYS_R2 || process.env.KEEP_DAYS || 14);

  const { PutObjectCommand, ListObjectsV2Command, DeleteObjectsCommand } = require('@aws-sdk/client-s3');
  const settings = require('../lib/settings');
  const { getClient } = require('../lib/storage');

  const client = await getClient();
  if (!client) throw new Error('R2 no está configurado en Ajustes (cuenta/claves).');
  const bucket = process.env.R2_BACKUP_BUCKET || (await settings.getSetting('r2_backup_bucket'));
  const publicBucket = await settings.getSetting('r2_bucket');
  if (!bucket) throw new Error('Falta el bucket privado de backups: define r2_backup_bucket en site_settings o R2_BACKUP_BUCKET.');
  if (bucket === publicBucket) throw new Error(`"${bucket}" es el bucket público de imágenes; usa un bucket privado distinto para backups.`);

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
    Bucket: bucket, Key: key, Body: fs.readFileSync(file), ContentType: 'application/gzip',
  }));
  console.log(`R2 OK s3://${bucket}/${key}`);

  const listed = await step('Listado', new ListObjectsV2Command({ Bucket: bucket, Prefix: PREFIX }));
  const old = expiredKeys(listed.Contents || [], keepDays);
  if (old.length) {
    await step('Limpieza', new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: old.map((Key) => ({ Key })) } }));
    console.log(`R2: eliminados ${old.length} backups con más de ${keepDays} días`);
  }
}

module.exports = { expiredKeys };

if (require.main === module) {
  main().then(() => process.exit(0)).catch((e) => { console.error('Error R2:', e.message); process.exit(1); });
}
