const crypto = require('crypto');
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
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

// Almacenamiento PRIVADO (documentos del usuario): no se publica ninguna URL; solo el servidor lee el objeto.
// Devuelven null/false si R2 no está configurado (el llamador usa la base de datos como respaldo).
async function privateTarget() {
  const [client, bucket] = await Promise.all([getClient(), settings.getSetting('r2_bucket')]);
  return client && bucket ? { client, bucket } : null;
}
async function putPrivate(key, buffer) {
  const t = await privateTarget(); if (!t) return false;
  await t.client.send(new PutObjectCommand({ Bucket: t.bucket, Key: key, Body: buffer, ContentType: 'application/octet-stream' }));
  return true;
}
async function getPrivate(key) {
  const t = await privateTarget(); if (!t) return null;
  const r = await t.client.send(new GetObjectCommand({ Bucket: t.bucket, Key: key }));
  const chunks = []; for await (const c of r.Body) chunks.push(c);
  return Buffer.concat(chunks);
}
async function deletePrivate(key) {
  const t = await privateTarget(); if (!t) return false;
  await t.client.send(new DeleteObjectCommand({ Bucket: t.bucket, Key: key }));
  return true;
}

module.exports = { uploadBuffer, getClient, putPrivate, getPrivate, deletePrivate };
