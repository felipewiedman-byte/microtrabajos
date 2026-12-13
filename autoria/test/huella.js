// Huella acústica: la misma grabación en otro formato/volumen/recortada coincide; una canción distinta no; el mismo usuario no se avisa a sí mismo
process.env.SESSION_SECRET = 'test'; process.env.R2_ACCOUNT_ID = 'a'; process.env.R2_BUCKET = 'b'; process.env.R2_ACCESS_KEY_ID = 'k'; process.env.R2_SECRET_ACCESS_KEY = 's'; process.env.BASE_URL = 'http://localhost';
const assert = require('assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { execFileSync } = require('child_process');
const db = require('../lib/db'); const ac = require('../lib/acoustic');
// "canción" sintética: notas pseudoaleatorias (semilla) con armónicos, 70 s
function wav(seed, file) {
  let s = seed * 2654435761 >>> 0; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const sr = 22050, notes = [220, 247, 262, 294, 330, 349, 392, 440, 494, 523, 587, 659]; const n = sr / 2; const data = Buffer.alloc(140 * n * 2); let o = 0;
  for (let i = 0; i < 140; i++) { const f = notes[Math.floor(rnd() * notes.length)]; for (let t = 0; t < n; t++) { const x = (0.4 * Math.sin(2 * Math.PI * f * t / sr) + 0.2 * Math.sin(4 * Math.PI * f * t / sr) + 0.1 * Math.sin(6 * Math.PI * f * t / sr)) * Math.min(1, t / 800) * Math.min(1, (n - t) / 800); data.writeInt16LE(Math.round(x * 20000), o); o += 2; } }
  const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
}
(async () => {
  if (!(await ac.available())) { console.log('· fpcalc no está instalado: se omite la prueba de huella acústica'); console.log('\nTODO OK (huella)'); process.exit(0); }
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'huella-')); const f = (n) => path.join(d, n);
  const seed = Date.now() % 100000; wav(seed, f('a.wav')); wav(seed + 7, f('b.wav'));
  const ff = (...a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]);
  ff('-i', f('a.wav'), '-b:a', '128k', f('a128.mp3')); ff('-i', f('a.wav'), '-b:a', '64k', '-af', 'volume=0.6', f('a64.mp3')); ff('-i', f('a.wav'), '-ss', '12', '-t', '40', f('atrim.wav'));
  const mk = async (tag) => { const [r] = await db.query('INSERT INTO users (email,name,password_hash) VALUES (?,?,?)', [`fp${Date.now()}${tag}@ex.co`, 'Fp ' + tag, 'x']); return r.insertId; };
  let rid = Date.now() * 10; const reg = (uid, file) => ac.store({ registrationId: ++rid, workId: rid, userId: uid, file });
  const U1 = await mk('1'), U2 = await mk('2'), U3 = await mk('3');
  assert.strictEqual((await reg(U1, f('a.wav'))).length, 0, 'la primera no tiene con qué coincidir');
  const m1 = await reg(U2, f('a128.mp3')); assert.strictEqual(m1.length, 1, 'MP3 128k de la misma grabación'); assert.strictEqual(m1[0].otherUser, U1); assert.ok(m1[0].sim >= 0.75);
  console.log('✔ mismo audio en MP3 128k coincide (similitud ' + m1[0].sim.toFixed(2) + ')');
  const m2 = await reg(U3, f('a64.mp3')); assert.ok(m2.length >= 1, 'MP3 64k con otro volumen'); console.log('✔ con otro volumen y menor calidad coincide (' + m2[0].sim.toFixed(2) + ')');
  const m3 = await reg(U3, f('atrim.wav')); assert.ok(m3.length >= 1, 'recortada (40 s desde el segundo 12)'); console.log('✔ recortada coincide (' + m3[0].sim.toFixed(2) + ')');
  assert.strictEqual((await reg(U3, f('b.wav'))).length, 0, 'una canción distinta no coincide'); console.log('✔ una canción distinta no coincide');
  const m4 = await reg(U1, f('a128.mp3')); assert.ok(m4.every((x) => x.otherUser !== U1), 'nunca coincide consigo mismo'); assert.ok(m4.length >= 1, 'sí coincide con los registros de otros usuarios'); console.log('✔ nunca coincide con sus propios registros');
  // El titular anterior ve la coincidencia sin datos del otro; solo al permitir se comparte el contacto
  const co = require('../lib/coincidencias'); const sent = []; const mail = require('../lib/mail'); const envio = mail.send; mail.send = async (S, to, subj) => { sent.push([to, subj]); return true; };
  const vistas = await co.forOwner(U1); assert.ok(vistas.length >= 1); assert.ok(!('email' in vistas[0]) && !('user_id' in vistas[0]), 'sin datos del otro usuario');
  const [[mt]] = await db.query('SELECT id, work_id, user_id FROM audio_matches WHERE other_user_id=? ORDER BY id LIMIT 1', [U1]);
  assert.strictEqual((await co.forWork(mt.work_id, mt.user_id))[0].contacto, null, 'antes de permitir no hay contacto');
  await co.decide(mt.id, U1, 'permitido'); assert.ok((await co.forWork(mt.work_id, mt.user_id))[0].contacto.email, 'tras permitir, sí');
  assert.ok(sent.some((x) => /permitió/.test(x[1])), 'se avisa a quien registró después'); mail.send = envio;
  console.log('✔ contacto solo con permiso del titular anterior');
  // Declaración de quien registró después: solo él puede hacerla, una sola vez, y el titular la ve sin datos del otro
  assert.strictEqual(await co.declare(mt.id, U1, 'autorizada', 'x'), false, 'solo quien registró después puede declarar');
  assert.strictEqual(await co.declare(mt.id, mt.user_id, 'invalida', ''), false, 'tipo inválido');
  assert.strictEqual(await co.declare(mt.id, mt.user_id, 'autorizada', 'remix autorizado'), true);
  assert.strictEqual(await co.declare(mt.id, mt.user_id, 'propia', ''), false, 'no se cambia después');
  assert.strictEqual((await co.forWork(mt.work_id, mt.user_id))[0].declared, 'autorizada');
  const vo = (await co.forOwner(U1)).find((x) => x.id === mt.id); assert.strictEqual(vo.declared, 'autorizada'); assert.ok(!('email' in vo));
  console.log('✔ declaración de versión autorizada / obra propia');
  fs.rmSync(d, { recursive: true, force: true }); console.log('\nTODO OK (huella)'); process.exit(0);
})().catch((e) => { console.error('✖', e); process.exit(1); });
