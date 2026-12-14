// Puente Wiedman → Autoría: firma, idempotencia, correo verificado, sin bajar de plan, pendientes.
process.env.SESSION_SECRET = 'test'; process.env.R2_ACCOUNT_ID = 'a'; process.env.R2_BUCKET = 'b';
process.env.R2_ACCESS_KEY_ID = 'k'; process.env.R2_SECRET_ACCESS_KEY = 's'; process.env.BASE_URL = 'http://localhost';
const SECRET = 'x'.repeat(40);
const assert = require('assert');
const db = require('../lib/db'); const app = require('../server'); const B = require('../lib/beneficios');
(async () => {
  const server = app.listen(0); const base = 'http://127.0.0.1:' + server.address().port; const st = Date.now();
  const post = async (d, o = {}) => {
    const ts = o.ts ?? Math.floor(Date.now() / 1000); const sig = o.sig ?? B.firma(SECRET, ts, d);
    const r = await fetch(base + '/webhooks/wiedman/beneficio', { method: 'POST', headers: { 'content-type': 'application/json', 'x-wiedman-ts': String(ts), 'x-wiedman-sig': sig }, body: JSON.stringify(d) });
    return { status: r.status, j: await r.json().catch(() => ({})) };
  };
  const mk = async (email, verified = true, plan = 'gratis', until = null) => {
    const [r] = await db.query('INSERT INTO users (email,name,password_hash,plan_id,plan_until,email_verified_at) VALUES (?,?,?,?,?,?)', [email, 'T', 'x', plan, until, verified ? new Date() : null]); return r.insertId;
  };
  const usr = async (id) => (await db.query('SELECT plan_id, plan_until FROM users WHERE id=?', [id]))[0][0];
  const dias = (u) => Math.round((new Date(u.plan_until) - Date.now()) / 864e5);
  const D = (email, ref, o = {}) => ({ email, plan_id: 'creador', dias: 365, origen: 'wiedman_dist', ref, ...o });

  // 1. Sin secreto configurado la ruta no existe
  delete process.env.WIEDMAN_PUENTE_SECRET;
  let r = await post(D('a@x.co', 'r0')); assert.strictEqual(r.status, 404); console.log('✔ sin secreto: 404, nada cambia');
  process.env.WIEDMAN_PUENTE_SECRET = SECRET;

  // 2. Firma y validación
  const e1 = `pu${st}@ex.co`; const id1 = await mk(e1);
  r = await post(D(e1, 'r1'), { sig: 'ab'.repeat(32) }); assert.strictEqual(r.status, 403);
  r = await post(D(e1, 'r1'), { ts: Math.floor(Date.now() / 1000) - 3600 }); assert.strictEqual(r.status, 403);
  r = await post({ ...D(e1, 'r1'), plan_id: 'estudio' }); assert.strictEqual(r.status, 403);
  r = await post({ ...D(e1, 'r1'), dias: 99999 }); assert.strictEqual(r.status, 403);
  r = await post({ ...D(e1, 'r1'), ref: "r1';DROP" }); assert.strictEqual(r.status, 403);
  assert.strictEqual((await usr(id1)).plan_id, 'gratis'); console.log('✔ firma mala, vencida, plan no permitido y datos raros: rechazados');

  // 3. Concede 365 días; repetir el mismo aviso no suma; otro aviso extiende
  r = await post(D(e1, 'r1')); assert.strictEqual(r.status, 200); assert.strictEqual(r.j.estado, 'aplicado');
  let u = await usr(id1); assert.strictEqual(u.plan_id, 'creador'); assert.ok(Math.abs(dias(u) - 365) <= 1);
  r = await post(D(e1, 'r1')); assert.strictEqual(r.j.estado, 'aplicado'); assert.ok(Math.abs(dias(await usr(id1)) - 365) <= 1);
  r = await post(D(e1, 'r2', { dias: 180 })); u = await usr(id1); assert.ok(Math.abs(dias(u) - 545) <= 1);
  console.log('✔ concede 365 días, el aviso repetido no suma, la renovación extiende');

  // 4. No baja a quien tiene un plan superior vigente
  const e2 = `pu2${st}@ex.co`; const id2 = await mk(e2, true, 'pro', new Date(Date.now() + 40 * 864e5));
  r = await post(D(e2, 'r3')); assert.strictEqual(r.j.estado, 'omitido'); u = await usr(id2); assert.strictEqual(u.plan_id, 'pro'); assert.ok(Math.abs(dias(u) - 40) <= 1);
  console.log('✔ plan superior vigente: no se toca');

  // 5. Correo sin verificar o sin cuenta: queda pendiente y se aplica al verificar
  const e3 = `pu3${st}@ex.co`; const id3 = await mk(e3, false);
  r = await post(D(e3, 'r4')); assert.strictEqual(r.j.estado, 'pendiente'); assert.strictEqual((await usr(id3)).plan_id, 'gratis');
  assert.strictEqual(await B.aplicarPendientes(id3), 0, 'sin correo verificado no se aplica');
  await db.query('UPDATE users SET email_verified_at=UTC_TIMESTAMP() WHERE id=?', [id3]);
  assert.strictEqual(await B.aplicarPendientes(id3), 1); u = await usr(id3); assert.strictEqual(u.plan_id, 'creador');
  assert.strictEqual(await B.aplicarPendientes(id3), 0, 'no se aplica dos veces');
  const e4 = `pu4${st}@ex.co`; r = await post(D(e4, 'r5')); assert.strictEqual(r.j.estado, 'pendiente');
  const id4 = await mk(e4, true); assert.strictEqual(await B.aplicarPendientes(id4), 1); assert.strictEqual((await usr(id4)).plan_id, 'creador');
  console.log('✔ sin cuenta / sin verificar: pendiente; se aplica una sola vez al verificar');

  // 6. Cuenta desactivada: no se aplica
  const e5 = `pu5${st}@ex.co`; const id5 = await mk(e5); await db.query('UPDATE users SET disabled=1 WHERE id=?', [id5]);
  r = await post(D(e5, 'r6')); assert.strictEqual(r.j.estado, 'pendiente'); assert.strictEqual((await usr(id5)).plan_id, 'gratis');
  console.log('✔ cuenta desactivada: no se aplica');
  server.close(); await db.end(); console.log('\nTODO OK (puente)');
})().catch((e) => { console.error('FALLÓ:', e); process.exit(1); });
