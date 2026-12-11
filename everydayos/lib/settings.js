const db = require('./db');
const secrets = require('./secrets');

const DEFAULTS = {
  site_name: 'NEXORA',
  logo_url: '',
  logo_wide_url: '',
  logo_height: '',
  free_limit_tasks: '7',
  free_limit_habits: '2',
  free_limit_goals: '1',
  favicon_url: '',
  seo_title: 'NEXORA — Tu vida organizada en un solo lugar',
  seo_description: 'Tareas, calendario, finanzas, hábitos, alimentación y más en una sola app.',
  seo_keywords: 'organizador personal, tareas, habitos, finanzas personales',
  seo_image: '',
  brand_color: '#246bfd',
  mercadopago_public_key: '',
  mercadopago_access_token: '',
  paypal_client_id: '',
  paypal_secret: '',
  paypal_mode: 'sandbox',
  reminder_minutes_before: '30',
  nudge_on: '1',
  coach_msgs: '',
  coach_msgs_plan: '',
  coach_msgs_tareas: '',
  coach_msgs_habitos: '',
  coach_msgs_ahorro: '',
  coach_msgs_estudio: '',
  coach_msgs_fitness: '',
  coach_msgs_fechas: '',
  vapid_public_key: '',
  vapid_private_key: '',
  site_url: '',
  cert_signer: '',
  cert_signer_role: 'Director',
  google_client_id: '',
  google_secret: '',
  google_on: '0',
  smtp_host: '',
  smtp_port: '587',
  smtp_user: '',
  smtp_pass: '',
  smtp_from: '',
  mail_from_name: '',
  r2_account_id: '',
  r2_access_key_id: '',
  r2_secret_access_key: '',
  r2_bucket: '',
  r2_public_url: '',
  r2_backup_bucket: '',
};

// Caché en memoria (15 s): getAllSettings se pedía en CADA petición. Se invalida al guardar.
// El panel admin corre en otro proceso: ve el cambio como máximo 15 s después.
let cache = { at: 0, map: null };
const TTL_MS = 15000;

async function getAllSettings() {
  if (cache.map && Date.now() - cache.at < TTL_MS) return cache.map;
  const rows = await db.query('SELECT setting_key, setting_value FROM site_settings');
  const map = { ...DEFAULTS };
  rows.forEach((r) => { map[r.setting_key] = secrets.SECRET_KEYS.includes(r.setting_key) ? secrets.decrypt(r.setting_value ?? '') : (r.setting_value ?? ''); });
  cache = { at: Date.now(), map };
  return map;
}

// Lista blanca de lo que una vista puede ver (marca, SEO, logos y la llave pública de avisos push).
// Contraseñas, tokens y llaves privadas NUNCA llegan a las vistas: las rutas que las necesitan
// (pagos, correo) llaman a getAllSettings() directamente.
const PUBLIC_KEYS = ['site_name', 'logo_url', 'logo_wide_url', 'logo_height', 'favicon_url', 'seo_title', 'seo_description', 'seo_keywords', 'seo_image', 'brand_color', 'vapid_public_key', 'google_on'];
async function getPublicSettings() {
  const all = await getAllSettings();
  const out = {};
  for (const k of PUBLIC_KEYS) out[k] = all[k] ?? '';
  return out;
}

async function getSetting(key) {
  const all = await getAllSettings();
  return all[key] ?? DEFAULTS[key] ?? '';
}

async function setSetting(key, value) {
  cache = { at: 0, map: null };
  await db.query(
    'INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)',
    [key, secrets.SECRET_KEYS.includes(key) ? secrets.encrypt(value == null ? '' : String(value)) : (value == null ? '' : String(value))]
  );
}

async function setSettings(obj) {
  for (const [key, value] of Object.entries(obj)) {
    await setSetting(key, value);
  }
}

// Cifra las credenciales que aún están en claro (se llama al arrancar; idempotente y sin efecto si no hay SETTINGS_KEY).
async function encryptExisting() {
  if (!secrets.enabled()) {
    console.warn('[seguridad] SETTINGS_KEY no está definida en .env: las credenciales (pagos, correo, R2) se guardan SIN cifrar.');
    return 0;
  }
  const rows = await db.query('SELECT setting_key, setting_value FROM site_settings WHERE setting_key IN (' + secrets.SECRET_KEYS.map(() => '?').join(',') + ')', secrets.SECRET_KEYS);
  let n = 0;
  for (const r of rows) {
    if (r.setting_value && !secrets.isEncrypted(r.setting_value)) {
      await db.query('UPDATE site_settings SET setting_value = ? WHERE setting_key = ?', [secrets.encrypt(r.setting_value), r.setting_key]);
      n++;
    }
  }
  if (n) cache = { at: 0, map: null };
  return n;
}

module.exports = { DEFAULTS, encryptExisting, SECRET_KEYS: secrets.SECRET_KEYS, getAllSettings, getPublicSettings, getSetting, setSetting, setSettings };
