const crypto = require('crypto');
const db = require('./db');

const SECRET = new Set(['mp_access_token', 'mp_test_access_token', 'mp_webhook_secret', 'paypal_secret', 'google_client_secret', 'sign_key', 'smtp_pass']);
const DEFAULTS = {
  site_name: 'Autoría', tagline: 'Obras · Archivos · Evidencias digitales', accent: '#1db954', logo: '', favicon: '', cert_logo: '', cert_bg: '', support_email: '', legal_name: '', legal_id: '', legal_address: '',
  hero_title: 'Tu obra tiene dueño. Ahora también tiene prueba.',
  hero_subtitle: 'Registra tu autoría y deja constancia fechada de cualquier archivo, con certificados que cualquiera puede verificar. Tu archivo nunca sale de tu dispositivo: solo guardamos su huella digital.',
  hero_cta: 'Registrar mi primera obra',
  footer_text: 'Servicio de registro privado: prueba autoría y fecha, pero no sustituye el registro oficial de derechos de autor de tu país.',
  legal_notice: 'Este certificado es un mensaje de datos (Ley 527 de 1999) que acredita que la huella digital SHA-256 indicada existía en la fecha señalada y fue registrada por el titular, quien declaró ser autor o contar con autorización para registrarla.\nSu integridad se respalda con un libro encadenado, la firma digital Ed25519 del servicio, un sello de tiempo RFC 3161 de una autoridad externa y una confirmación en Bitcoin (OpenTimestamps). Cualquier persona puede verificarlo de forma independiente, sin depender de este sitio, escaneando el QR o en /verificacion-tecnica.\nPuede aportarse como medio de prueba (arts. 10 y 11), sujeto a la valoración del juez. Si el titular conserva una copia de respaldo en el servicio, se guarda cifrada y solo él puede descargarla; de lo contrario solo se registra la huella. No sustituye el registro ante la Dirección Nacional de Derecho de Autor.',
  terms_text: 'Términos de uso pendientes de redactar. Edítalos en Administración → Ajustes → Textos.',
  privacy_text: 'Política de privacidad pendiente de redactar. Edítala en Administración → Ajustes → Textos.',
  seo_title: 'Autoría · Registra tu obra y demuestra tu autoría', seo_description: 'Registra música, letras, libros, logos y diseños con sello de fecha verificable y certificado en PDF.',
  google_verification: '',
  sw_title: '', sw_description: '', sw_keywords: '', sw_image: '',   // SEO de wiedmanrecords.com (la web principal)
  sd_title: '', sd_description: '', sd_keywords: '', sd_image: '',   // SEO de la sección Distribución musical
  sr_title: '', sr_description: '', sr_keywords: '', sr_image: '',   // SEO de la Radio (wiedmanrecords.com/wradio/)
  seo_keywords: 'registro de obras, derechos de autor, prueba de autoría, sello de fecha', seo_image: '',
  mp_enabled: '0', mp_mode: 'real', mp_test_public_key: '', mp_test_access_token: '', mp_public_key: '', mp_access_token: '', mp_webhook_secret: '',
  smtp_host: '', smtp_port: '587', smtp_user: '', smtp_pass: '', mail_from: '',
  google_enabled: '0', google_client_id: '', google_client_secret: '',
  sign_key: '', sign_pub: '',
  fin_servidor_usd: '25', fin_trm: '4000', fin_mp_pct: '3.29', fin_mp_fijo: '800', fin_pp_pct: '5.4', fin_pp_fijo_usd: '0.30', fin_pp_conv: '4', fin_reinvertir: '40',
  paypal_enabled: '0', paypal_mode: 'sandbox', paypal_client_id: '', paypal_secret: '',
};

const key = () => crypto.createHash('sha256').update(process.env.SECRETS_KEY || process.env.SESSION_SECRET || 'dev').digest();
const enc = (t) => {
  const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([c.update(t, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
};
const dec = (s) => {
  try {
    const b = Buffer.from(s, 'base64'); const d = crypto.createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch { return ''; }
};

let cache = null; let at = 0;
async function all() {
  if (cache && Date.now() - at < 30000) return cache;
  const [rows] = await db.query('SELECT k, v, is_secret FROM settings');
  const o = { ...DEFAULTS };
  for (const r of rows) o[r.k] = r.is_secret ? dec(r.v) : (r.v ?? '');
  cache = o; at = Date.now(); return o;
}
// Ajustes para cobrar: en modo "prueba" Mercado Pago usa las claves de prueba (las reales quedan guardadas intactas).
// Solo lo usan los pagos; la pantalla de Ajustes sigue leyendo los valores sin mezclar, para no pisar las claves reales al guardar.
async function forPay() {
  const S = await all(); if (S.mp_mode !== 'prueba') return S;
  return { ...S, mp_access_token: S.mp_test_access_token, mp_public_key: S.mp_test_public_key };
}
async function set(k, v) {
  if (!(k in DEFAULTS)) return;
  const sec = SECRET.has(k) ? 1 : 0;
  await db.query('INSERT INTO settings (k,v,is_secret) VALUES (?,?,?) ON DUPLICATE KEY UPDATE v=VALUES(v), is_secret=VALUES(is_secret)', [k, sec ? enc(v) : v, sec]);
  cache = null;
}
// Lo que pueden ver las páginas públicas: nunca claves de pago
const pub = (s) => Object.fromEntries(Object.entries(s).filter(([k]) => !/^(mp_|paypal_|sign_|smtp_|fin_)/.test(k) || k.endsWith('_enabled')));
const mediaUrl = (v) => (!v ? '' : v.startsWith('media:') ? '/media/' + v.slice(6) : v);

module.exports = { forPay, all, set, pub, mediaUrl, DEFAULTS, SECRET };
