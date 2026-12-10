// "Continuar con Google": validación del token y cuentas, con un Google falso local (sin red externa).
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const http = require('http');
const assert = require('assert');
let fail = 0;
const t = async (n, f) => { try { await f(); console.log('ok   ' + n); } catch (e) { fail++; console.log('FAIL ' + n + ': ' + e.message); } };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

(async () => {
  // Google falso: devuelve el id_token que el test deje preparado.
  let nextToken = null, hits = 0;
  const srv = http.createServer((req, res) => { hits++; res.setHeader('Content-Type', 'application/json'); if (!nextToken) { res.statusCode = 400; return res.end('{"error":"invalid_grant"}'); } res.end(JSON.stringify({ id_token: nextToken })); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  process.env.GOOGLE_TOKEN_URL = `http://127.0.0.1:${srv.address().port}/token`;
  process.env.GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
  const db = require('../lib/db'), settings = require('../lib/settings'), G = require('../lib/google');
  await db.migrate();
  const prev = await settings.getAllSettings();
  const CLIENT = 'test-123.apps.googleusercontent.com';
  const setCfg = (o) => settings.setSettings({ google_client_id: CLIENT, google_secret: 'secreto-de-prueba-123', google_on: '1', site_url: 'https://nexora.test', ...o });
  const claims = (nonce, over = {}) => ({ iss: 'https://accounts.google.com', aud: CLIENT, exp: Math.floor(Date.now() / 1000) + 600, sub: 'g-sub-1', email: 'Persona.Google@Ejemplo.com', email_verified: true, name: 'Persona Google', nonce, ...over });
  const run = async (over, query = {}, tokenFn) => {
    const req = { session: {}, query: {}, protocol: 'https', get: () => 'x' };
    const url = await G.start(req); const q = new URL(url).searchParams;
    nextToken = tokenFn === null ? null : (tokenFn ? tokenFn(q.get('nonce')) : `h.${b64(claims(q.get('nonce'), over))}.s`);
    req.query = { state: q.get('state'), code: 'abc', ...query };
    return { q, req, out: await G.finish(req) };
  };
  const rejects = async (fn, re) => { try { await fn(); } catch (e) { assert.ok(re.test(e.message), e.message); assert.ok(e.expose); return; } assert.fail('debió rechazar'); };
  let uid;
  try {
    await setCfg({});
    await t('la dirección a Google lleva PKCE, state, nonce y el redireccionamiento del sitio', async () => {
      const req = { session: {}, query: {}, protocol: 'https', get: () => 'x' };
      const q = new URL(await G.start(req)).searchParams;
      assert.strictEqual(q.get('redirect_uri'), 'https://nexora.test/auth/google/callback');
      assert.strictEqual(q.get('code_challenge_method'), 'S256');
      assert.ok(q.get('state') && q.get('nonce') && q.get('code_challenge') && q.get('scope') === 'openid email profile');
      assert.ok(!JSON.stringify(req.session).includes('secreto'));
    });
    await t('un token correcto entrega el correo en minúsculas y el nombre', async () => {
      const { out } = await run({});
      assert.deepStrictEqual(out, { sub: 'g-sub-1', email: 'persona.google@ejemplo.com', name: 'Persona Google' });
    });
    await t('rechaza state distinto (CSRF)', () => rejects(() => run({}, { state: 'otro' }), /venció/));
    await t('rechaza un destinatario (aud) que no es el nuestro', () => rejects(() => run({ aud: 'otro.apps.googleusercontent.com' }), /verificar/));
    await t('rechaza un emisor falso', () => rejects(() => run({ iss: 'https://malo.example' }), /verificar/));
    await t('rechaza un token vencido', () => rejects(() => run({ exp: Math.floor(Date.now() / 1000) - 5 }), /verificar/));
    await t('rechaza un nonce que no es el de la solicitud', () => rejects(() => run({ nonce: 'ajeno' }), /verificar/));
    await t('rechaza un correo no verificado', () => rejects(() => run({ email_verified: false }), /verificado/));
    await t('si Google responde error, mensaje amable', () => rejects(() => run({}, {}, null), /verificar/));
    await t('si el usuario cancela, lo dice', () => rejects(async () => { const req = { session: {}, query: {} }; await G.start({ ...req, session: req.session, protocol: 'https', get: () => 'x' }); req.session.g = { state: 's', nonce: 'n', verifier: 'v', at: Date.now() }; req.query = { error: 'access_denied' }; return G.finish(req); }, /Cancelaste/));
    await t('apagado: no inicia ni acepta', async () => {
      await setCfg({ google_on: '0' });
      assert.strictEqual(await G.start({ session: {}, protocol: 'https', get: () => 'x' }), null);
      await setCfg({});
    });

    const email = 'gg' + Date.now() + '@ejemplo.com';
    await t('correo nuevo: se crea la cuenta con contraseña aleatoria y queda vinculada', async () => {
      const r = await G.upsertUser(db, { sub: 'sub-' + Date.now(), email, name: 'Nueva Persona' });
      assert.ok(r.created && r.id); uid = r.id;
      const [row] = await db.query('SELECT name, plan, google_sub, password_hash FROM users WHERE id = ?', [uid]);
      assert.ok(row.google_sub && row.plan === 'free' && row.password_hash.startsWith('$2'));
    });
    await t('mismo Google otra vez: entra a la misma cuenta, sin duplicar', async () => {
      const [row] = await db.query('SELECT google_sub FROM users WHERE id = ?', [uid]);
      const r = await G.upsertUser(db, { sub: row.google_sub, email, name: 'x' });
      assert.ok(!r.created && r.id === uid);
    });
    await t('cuenta existente con correo/contraseña: se vincula por correo verificado', async () => {
      await db.query('UPDATE users SET google_sub = NULL WHERE id = ?', [uid]);
      const r = await G.upsertUser(db, { sub: 'nuevo-sub', email, name: 'x' });
      assert.ok(!r.created && r.id === uid);
      const [row] = await db.query('SELECT google_sub FROM users WHERE id = ?', [uid]);
      assert.strictEqual(row.google_sub, 'nuevo-sub');
    });
    await t('cuenta suspendida no entra', async () => {
      await db.query('UPDATE users SET is_suspended = 1 WHERE id = ?', [uid]);
      await rejects(() => G.upsertUser(db, { sub: 'nuevo-sub', email, name: 'x' }), /suspendida/);
    });
  } finally {
    if (uid) await db.query('DELETE FROM users WHERE id = ?', [uid]);
    await settings.setSettings({ google_client_id: prev.google_client_id || '', google_secret: prev.google_secret || '', google_on: prev.google_on || '0', site_url: prev.site_url || '' });
    srv.close();
  }
  console.log(fail ? `\n${fail} FAIL` : '\nGoogle: todo en orden');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
