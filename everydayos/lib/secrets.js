'use strict';
// Cifrado en reposo de las credenciales guardadas en site_settings (AES-256-GCM).
// La llave sale de SETTINGS_KEY en .env (cualquier texto largo; se deriva con scrypt). Si no está definida
// la app sigue funcionando con valores en claro y avisa al arrancar (nada se rompe, pero no hay protección).
// Formato guardado: enc:v1:<iv>:<tag>:<cifrado> (base64url). Un valor sin ese prefijo se trata como texto en claro.
const crypto = require('crypto');

const PREFIX = 'enc:v1:';
// Ajustes que contienen credenciales: se cifran en la BD y nunca se pintan en el HTML del panel.
const SECRET_KEYS = ['mercadopago_access_token', 'paypal_secret', 'vapid_private_key', 'smtp_pass', 'r2_secret_access_key', 'google_secret'];

let cachedKey; // undefined = aún no calculada, null = sin llave
function key() {
  if (cachedKey !== undefined) return cachedKey;
  const raw = process.env.SETTINGS_KEY;
  cachedKey = raw && raw.length >= 16 ? crypto.scryptSync(raw, 'nexora-settings-v1', 32) : null;
  return cachedKey;
}
const enabled = () => !!key();
const isEncrypted = (v) => typeof v === 'string' && v.startsWith(PREFIX);

function encrypt(plain) {
  const k = key();
  if (!k || plain == null || plain === '' || isEncrypted(plain)) return plain;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const ct = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return PREFIX + [iv, c.getAuthTag(), ct].map((b) => b.toString('base64url')).join(':');
}

// Devuelve el texto en claro; si no se puede descifrar (llave cambiada o dato dañado) devuelve '' y lo registra.
function decrypt(stored) {
  if (!isEncrypted(stored)) return stored;
  const k = key();
  if (!k) { console.error('[seguridad] hay credenciales cifradas pero falta SETTINGS_KEY en .env'); return ''; }
  try {
    const [iv, tag, ct] = stored.slice(PREFIX.length).split(':').map((x) => Buffer.from(x, 'base64url'));
    const d = crypto.createDecipheriv('aes-256-gcm', k, iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
  } catch {
    console.error('[seguridad] no se pudo descifrar una credencial: ¿cambió SETTINGS_KEY?');
    return '';
  }
}

module.exports = { SECRET_KEYS, enabled, isEncrypted, encrypt, decrypt };
