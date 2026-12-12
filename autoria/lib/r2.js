// Cloudflare R2 (API compatible con S3). Nada se guarda en el disco del servidor.
const crypto = require('crypto');
const { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand, ListObjectsV2Command } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

const BUCKET = process.env.R2_BUCKET;
const client = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID || '', secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '' },
});

const newKey = (userId) => `obras/${userId}/${crypto.randomBytes(16).toString('hex')}`;
const ownsKey = (userId, key) => typeof key === 'string' && new RegExp(`^obras/${userId}/[0-9a-f]{32}$`).test(key);

// El navegador sube directo a R2 con esta URL (válida 15 min)
const presignPut = (key) => getSignedUrl(client, new PutObjectCommand({ Bucket: BUCKET, Key: key }), { expiresIn: 900 });
// Descarga solo para el dueño (válida 5 min)
const presignGet = (key, filename) => getSignedUrl(client, new GetObjectCommand({
  Bucket: BUCKET, Key: key,
  ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
}), { expiresIn: 300 });

const head = (key) => client.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key })).catch(() => null);
const remove = (key) => client.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key })).catch(() => {});

// Calcula el SHA-256 leyendo el objeto en streaming (sin tocar disco)
async function hashObject(key) {
  const out = await client.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
  const h = crypto.createHash('sha256');
  for await (const chunk of out.Body) h.update(chunk);
  return h.digest('hex');
}

const presignPutKey = (key) => getSignedUrl(client, new PutObjectCommand({ Bucket: BUCKET, Key: key }), { expiresIn: 900 });
const putBuffer = (key, body, type) => client.send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: body, ContentType: type }));
const getObject = (key) => client.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));

// Lista objetos de un prefijo (hasta 1000), para la retención de respaldos
const list = async (prefix) => (await client.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: prefix }))).Contents || [];

module.exports = { list, putBuffer, presignPutKey, getObject, newKey, ownsKey, presignPut, presignGet, head, remove, hashObject };
