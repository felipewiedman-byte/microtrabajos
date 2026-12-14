// SEO de wiedmanrecords.com editable desde el admin de Autoría: secciones, guardado, endpoint público y permisos.
process.env.SESSION_SECRET = 'test'; process.env.R2_ACCOUNT_ID = 'a'; process.env.R2_BUCKET = 'b';
process.env.R2_ACCESS_KEY_ID = 'k'; process.env.R2_SECRET_ACCESS_KEY = 's'; process.env.BASE_URL = 'https://autoria.example.com';
const assert = require('assert');
const db = require('../lib/db'); const app = require('../server');
function client(base) {
  let cookie = '';
  const req = async (method, path, body) => {
    const r = await fetch(base + path, { method, redirect: 'manual', headers: { cookie, ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) }, body: body ? new URLSearchParams(body).toString() : undefined });
    const sc = r.headers.getSetCookie?.() || []; if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; '); return r;
  };
  return { req, csrf: async () => (await (await req('GET', '/')).text()).match(/name="csrf" content="([0-9a-f]+)"/)[1] };
}
(async () => {
  const server = app.listen(0); const base = 'http://127.0.0.1:' + server.address().port;
  await db.query("DELETE FROM settings WHERE k REGEXP '^(sw|sd|sr)_'");
  // público: sin nada configurado devuelve vacíos (el sitio no cambia)
  let j = await (await fetch(base + '/api/seo-sitio')).json();
  assert.deepStrictEqual(j.wiedman, { title: '', description: '', keywords: '', image: '' }); console.log('✔ endpoint público vacío por defecto');
  // sin admin no se edita
  const u = client(base); let t = await u.csrf(); const email = `seo${Date.now()}@ex.co`;
  await u.req('POST', '/crear-cuenta', { _csrf: t, name: 'Ana', email, password: '12345678', acepto: '1' }); t = await u.csrf();
  assert.strictEqual((await u.req('GET', '/admin/ajustes/seo_radio')).status, 403);
  assert.strictEqual((await u.req('POST', '/admin/ajustes/seo_radio', { _csrf: t, sr_title: 'hack' })).status, 403); console.log('✔ solo el administrador edita');
  await db.query('UPDATE users SET is_admin=1 WHERE email=?', [email]);
  const a = client(base); let at = await a.csrf(); await a.req('POST', '/entrar', { _csrf: at, email, password: '12345678' }); at = await a.csrf();
  for (const [sec, h] of [['seo_wiedman', 'Wiedman Records'], ['seo_distribucion', 'Distribución musical'], ['seo_radio', 'Radio']]) {
    const r = await a.req('GET', '/admin/ajustes/' + sec); assert.strictEqual(r.status, 200); const html = await r.text();
    assert.ok(html.includes('SEO · ' + h) && html.includes('name="' + { seo_wiedman: 'sw', seo_distribucion: 'sd', seo_radio: 'sr' }[sec] + '_title"')); }
  const menu = await (await a.req('GET', '/admin')).text();
  assert.ok(menu.includes('admin-distribucion.html') && menu.includes('/admin/ajustes/seo_radio') && menu.includes('/admin/ajustes/seo_wiedman')); console.log('✔ secciones y menú del admin (incluye enlace a Distribución)');
  await a.req('POST', '/admin/ajustes/seo_wiedman', { _csrf: at, sw_title: 'Wiedman Records | Música', sw_description: 'Descripción de prueba', sw_keywords: 'música, radio', sw_image: 'media:' + 'a'.repeat(32) + '.jpg' });
  await a.req('POST', '/admin/ajustes/seo_radio', { _csrf: at, sr_title: 'Radio 24/7', sr_image: 'https://ejemplo.com/img.jpg' });
  await a.req('POST', '/admin/ajustes/seo_distribucion', { _csrf: at, sd_title: 'Distribuye tu música', sd_image: 'javascript:alert(1)' });
  j = await (await fetch(base + '/api/seo-sitio')).json();
  assert.strictEqual(j.wiedman.title, 'Wiedman Records | Música'); assert.strictEqual(j.wiedman.keywords, 'música, radio');
  assert.strictEqual(j.wiedman.image, 'https://autoria.example.com/media/' + 'a'.repeat(32) + '.jpg');
  assert.strictEqual(j.radio.image, 'https://ejemplo.com/img.jpg'); assert.strictEqual(j.radio.title, 'Radio 24/7');
  assert.strictEqual(j.distribucion.image, '', 'una imagen no válida se descarta'); assert.strictEqual(j.distribucion.title, 'Distribuye tu música');
  // no se mezcla con el SEO propio de Autoría
  const home = await (await fetch(base + '/')).text(); assert.ok(!home.includes('Radio 24/7')); console.log('✔ guarda, resuelve la imagen a URL completa y descarta imágenes inválidas');
  await db.query("DELETE FROM settings WHERE k REGEXP '^(sw|sd|sr)_'"); await db.query('DELETE FROM users WHERE email=?', [email]);
  server.close(); setTimeout(() => process.exit(0), 100);
})().catch((e) => { console.error(e); process.exit(1); });
