const db = require('./db');

const DEFAULTS = {
  site_name: 'NEXORA',
  logo_url: '',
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
  vapid_public_key: '',
  vapid_private_key: '',
  smtp_host: '',
  smtp_port: '587',
  smtp_user: '',
  smtp_pass: '',
  smtp_from: '',
  mail_from_name: '',
  telegram_bot_token: '',
  telegram_bot_username: '',
  telegram_offset: '',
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
  rows.forEach((r) => { map[r.setting_key] = r.setting_value ?? ''; });
  cache = { at: Date.now(), map };
  return map;
}

// Lista blanca de lo que una vista puede ver (marca, SEO, logos y la llave pública de avisos push).
// Contraseñas, tokens y llaves privadas NUNCA llegan a las vistas: las rutas que las necesitan
// (pagos, correo) llaman a getAllSettings() directamente.
const PUBLIC_KEYS = ['site_name', 'logo_url', 'favicon_url', 'seo_title', 'seo_description', 'seo_keywords', 'seo_image', 'brand_color', 'vapid_public_key'];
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
    [key, value == null ? '' : String(value)]
  );
}

async function setSettings(obj) {
  for (const [key, value] of Object.entries(obj)) {
    await setSetting(key, value);
  }
}

module.exports = { DEFAULTS, getAllSettings, getPublicSettings, getSetting, setSetting, setSettings };
