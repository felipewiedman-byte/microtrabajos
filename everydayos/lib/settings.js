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

async function getAllSettings() {
  const rows = await db.query('SELECT setting_key, setting_value FROM site_settings');
  const map = { ...DEFAULTS };
  rows.forEach((r) => { map[r.setting_key] = r.setting_value ?? ''; });
  return map;
}

async function getSetting(key) {
  const rows = await db.query('SELECT setting_value FROM site_settings WHERE setting_key = ?', [key]);
  if (!rows.length) return DEFAULTS[key] ?? '';
  return rows[0].setting_value ?? '';
}

async function setSetting(key, value) {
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

module.exports = { DEFAULTS, getAllSettings, getSetting, setSetting, setSettings };
