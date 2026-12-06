// Pruebas de la auditoría: ajustes sin secretos en las vistas, caché, sesión sin escritura por petición.
const assert = require('assert');
const path = require('path');

let queries = [];
const dbPath = require.resolve('../lib/db');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
  query: async (sql) => {
    queries.push(sql);
    if (/FROM site_settings/.test(sql)) return [
      { setting_key: 'site_name', setting_value: 'Mi Marca' },
      { setting_key: 'mercadopago_access_token', setting_value: 'TOKEN-SECRETO' },
      { setting_key: 'smtp_pass', setting_value: 'clave-correo' },
      { setting_key: 'paypal_secret', setting_value: 'pp-secreto' },
      { setting_key: 'vapid_public_key', setting_value: 'PUB' },
      { setting_key: 'vapid_private_key', setting_value: 'PRIV' },
    ];
    return [];
  },
} };

const settings = require('../lib/settings');
const { MysqlSessionStore } = require('../lib/session-store');

(async () => {
  // 1) Las vistas solo reciben la lista blanca: nunca contraseñas, tokens ni llaves privadas.
  const pub = await settings.getPublicSettings();
  const dump = JSON.stringify(pub);
  assert.ok(!/TOKEN-SECRETO|clave-correo|pp-secreto|PRIV/.test(dump), 'un secreto llegó a las vistas');
  assert.strictEqual(pub.site_name, 'Mi Marca');
  assert.strictEqual(pub.vapid_public_key, 'PUB');
  console.log('ok - ajustes públicos sin secretos');

  // 2) Caché: varias lecturas = una sola consulta; las rutas de pago siguen viendo las credenciales.
  queries = [];
  await settings.getAllSettings(); await settings.getPublicSettings(); await settings.getSetting('site_name');
  assert.strictEqual(queries.filter((q) => /FROM site_settings/.test(q)).length, 0, 'la caché no se usó');
  assert.strictEqual((await settings.getAllSettings()).mercadopago_access_token, 'TOKEN-SECRETO');
  await settings.setSetting('site_name', 'Otra');
  queries = [];
  await settings.getAllSettings();
  assert.strictEqual(queries.filter((q) => /FROM site_settings/.test(q)).length, 1, 'guardar debe invalidar la caché');
  console.log('ok - caché de ajustes e invalidación al guardar');

  // 3) La sesión no escribe en MySQL en cada petición.
  const store = new MysqlSessionStore({ cleanupMs: 1e9 });
  queries = [];
  const sess = { cookie: { expires: new Date(Date.now() + 86400000) } };
  for (let i = 0; i < 20; i++) await new Promise((r) => store.touch('sid-1', sess, r));
  assert.strictEqual(queries.filter((q) => /UPDATE sessions/.test(q)).length, 1, 'touch debe limitarse');
  store.destroy('sid-1', () => {});
  console.log('ok - touch de sesión limitado a una escritura por ventana');
  process.exit(0);
})().catch((e) => { console.error('FAIL - audit', e.message); process.exit(1); });
