const crypto = require('crypto');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const settings = require('./settings');

// Cloudflare R2 es compatible con la API S3, así que se sube con el mismo
// cliente de AWS apuntando al endpoint de la cuenta. Las credenciales se
// guardan en site_settings (mismo patrón que Mercado Pago/PayPal) y se
// editan desde Ajustes del panel de administración.

async function getClient() {
  const [accountId, accessKeyId, secretAccessKey] = await Promise.all([
    settings.getSetting('r2_account_id'),
    settings.getSetting('r2_access_key_id'),
    settings.getSetting('r2_secret_access_key'),
  ]);
  if (!accountId || !accessKeyId || !secretAccessKey) return null;
  return new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
}

function extFromMime(mime) {
  const map = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/x-icon': 'ico', 'image/vnd.microsoft.icon': 'ico', 'image/svg+xml': 'svg' };
  return map[mime] || 'bin';
}

// Sube un buffer (de multer en memoria) a R2 y devuelve la URL pública.
// Lanza un error si R2 no está configurado todavía.
async function uploadBuffer(buffer, mime, folder = 'uploads') {
  const client = await getClient();
  const bucket = await settings.getSetting('r2_bucket');
  const publicUrl = await settings.getSetting('r2_public_url');
  if (!client || !bucket || !publicUrl) {
    throw new Error('Cloudflare R2 no está configurado en Ajustes todavía.');
  }
  const key = `${folder}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${extFromMime(mime)}`;
  await client.send(new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: buffer,
    ContentType: mime,
  }));
  return `${publicUrl.replace(/\/$/, '')}/${key}`;
}

module.exports = { uploadBuffer, getClient };
