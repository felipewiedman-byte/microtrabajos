// Huella acústica con Chromaprint (fpcalc). Detecta la MISMA grabación en otro formato, volumen o recortada; no detecta covers ni remixes.
// Solo se guarda la huella (una lista de números), nunca el audio. Una coincidencia NO bloquea el registro: deja constancia y avisa.
const { spawn } = require('child_process');
const fs = require('fs'); const os = require('os'); const path = require('path'); const crypto = require('crypto');
const db = require('./db');
const FPCALC = process.env.FPCALC_PATH || 'fpcalc';
const SECONDS = 120;                                        // se huellan los primeros 2 minutos
const MIN_SIM = Number(process.env.AUDIO_MIN_SIM || 0.75);   // 1 - tasa de bits distintos; la misma grabación da ~0.85-1, canciones distintas ~0.5
const MIN_FRAMES = 160;                                     // ~20 s de audio en común para dar por buena una coincidencia
const MIN_VOTES = 6;
const FRAMES_S = 8.07;                                      // cuadros de huella por segundo
const AUDIO = /^(audio|video)\//i; const EXT = /\.(mp3|wav|flac|m4a|aac|ogg|oga|opus|wma|aiff?|mp4|mov|mkv|webm)$/i;
const isAudio = (mime, name) => AUDIO.test(mime || '') || EXT.test(name || '');

function fpcalc(file) {
  return new Promise((resolve, reject) => {
    const p = spawn(FPCALC, ['-raw', '-length', String(SECONDS), file]); let out = '', err = '';
    const t = setTimeout(() => { p.kill('SIGKILL'); reject(new Error('fpcalc tardó demasiado')); }, 90e3);
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
    p.on('error', (e) => { clearTimeout(t); reject(e); });
    p.on('close', (c) => {
      clearTimeout(t); if (c !== 0) return reject(new Error('fpcalc: ' + err.trim().slice(0, 120)));
      const d = Number((out.match(/DURATION=(\d+)/) || [])[1] || 0); const f = (out.match(/FINGERPRINT=([\d,-]+)/) || [])[1];
      if (!f) return reject(new Error('sin huella'));
      resolve({ seconds: d, fp: Uint32Array.from(f.split(',').map((n) => Number(n) >>> 0)) });
    });
  });
}
const toBuf = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
const fromBuf = (b) => { const c = Buffer.from(b); return new Uint32Array(c.buffer, c.byteOffset, Math.floor(c.length / 4)); };
const pop = (x) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
// Llaves de búsqueda: solo los cuadros cuyo valor es múltiplo de 4 (selección por contenido: coincide aunque el archivo empiece en otro punto)
function keysOf(fp) {
  const seen = new Map(); const out = [];
  for (let i = 0; i < fp.length; i++) { const v = fp[i]; if ((v & 3) !== 0) continue; const n = (seen.get(v) || 0) + 1; seen.set(v, n); if (n <= 2) out.push([v, i]); }   // el silencio repite valores: no sirve
  return out;
}
// Similitud entre dos huellas con un desfase dado (posición en la otra - posición en la nueva)
function similarity(a, b, off) {
  const from = Math.max(0, -off), to = Math.min(a.length, b.length - off); const n = to - from; if (n < MIN_FRAMES) return { sim: 0, n };
  let bits = 0; for (let i = from; i < to; i++) bits += pop((a[i] ^ b[i + off]) >>> 0);
  return { sim: 1 - bits / (32 * n), n };
}

// Guarda la huella del registro y busca coincidencias con OTROS usuarios. Devuelve las coincidencias creadas.
async function store({ file, ...rest }) { const { seconds, fp } = await fpcalc(file); return storeFp({ ...rest, seconds, fp }); }
async function storeFp({ registrationId, workId, userId, seconds, fp }) {
  if (fp.length < MIN_FRAMES) return [];   // muy corto o casi silencio
  const [r] = await db.query('INSERT INTO audio_fp (registration_id,work_id,user_id,seconds,fp) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE seconds=VALUES(seconds)', [registrationId, workId, userId, seconds || Math.round(fp.length / FRAMES_S), toBuf(fp)]);
  const fpId = r.insertId; if (!fpId) return [];
  const keys = keysOf(fp);
  for (let i = 0; i < keys.length; i += 500) await db.query('INSERT INTO audio_fp_keys (fp_id,k,pos) VALUES ?', [keys.slice(i, i + 500).map(([k, p]) => [fpId, k, p])]);
  // candidatos: votos por (huella, desfase)
  const qpos = new Map(); for (const [k, p] of keys) { if (!qpos.has(k)) qpos.set(k, []); qpos.get(k).push(p); }
  const ks = [...qpos.keys()]; const votes = new Map();
  for (let i = 0; i < ks.length; i += 400) {
    const [rows] = await db.query('SELECT fp_id, k, pos FROM audio_fp_keys WHERE k IN (?) AND fp_id<>? LIMIT 400000', [ks.slice(i, i + 400), fpId]);
    for (const row of rows) for (const p of qpos.get(row.k)) { const key = row.fp_id + ':' + (row.pos - p); votes.set(key, (votes.get(key) || 0) + 1); }
  }
  const cand = new Map();   // mejor desfase por huella
  for (const [key, v] of votes) { if (v < MIN_VOTES) continue; const [id, off] = key.split(':').map(Number); const c = cand.get(id); if (!c || v > c.v) cand.set(id, { v, off }); }
  const top = [...cand.entries()].sort((x, y) => y[1].v - x[1].v).slice(0, 8); const made = [];
  for (const [otherId, c] of top) {
    const [[o]] = await db.query('SELECT id, work_id, user_id, fp FROM audio_fp WHERE id=?', [otherId]); if (!o || o.user_id === userId) continue;   // dentro del mismo usuario ya avisa la comparación exacta
    const { sim, n } = similarity(fp, fromBuf(o.fp), c.off); if (sim < MIN_SIM) continue;
    const [m] = await db.query('INSERT IGNORE INTO audio_matches (fp_id,other_fp_id,work_id,other_work_id,user_id,other_user_id,similarity,seconds) VALUES (?,?,?,?,?,?,?,?)', [fpId, o.id, workId, o.work_id, userId, o.user_id, sim.toFixed(3), Math.round(n / FRAMES_S)]);
    if (m.insertId) made.push({ id: m.insertId, otherUser: o.user_id, otherWork: o.work_id, sim });
  }
  return made;
}

// Descarga la copia guardada en R2 a un archivo temporal, la huella y borra el temporal
async function fromR2(key, info) {
  const tmp = path.join(os.tmpdir(), 'afp-' + crypto.randomBytes(8).toString('hex'));
  try {
    const o = await require('./r2').getObject(key); await new Promise((ok, no) => { const w = fs.createWriteStream(tmp); o.Body.pipe(w); w.on('finish', ok); w.on('error', no); o.Body.on('error', no); });
    return await store({ ...info, file: tmp });
  } finally { fs.unlink(tmp, () => {}); }
}
// Corre en segundo plano: un fallo aquí nunca debe romper el registro
async function analyze(info) {
  try {
    if (!isAudio(info.mime, info.filename) && !info.fp) return [];
    // Con copia en la nube o archivo del RSS el servidor calcula la huella (más confiable); si no, se usa la que calculó el navegador
    const made = info.file ? await store(info) : info.key ? await fromR2(info.key, info) : info.fp ? await storeFp(info) : [];
    if (made.length) await require('./coincidencias').notify(made).catch((e) => console.error('coincidencias', e.message));
    return made;
  } catch (e) { console.error('huella acústica:', e.message); return []; }
}
let disp = null;
// Huella enviada por el navegador (base64 de enteros de 32 bits): se valida el tamaño y nada más. No bloquea nada, así que no se exige confianza total
function parseClientFp(b64) {
  if (typeof b64 !== 'string' || !b64 || b64.length > 12000) return null;
  const b = Buffer.from(b64, 'base64'); if (b.length % 4 || b.length < MIN_FRAMES * 4 || b.length > 1100 * 4) return null;
  return Uint32Array.from({ length: b.length / 4 }, (_, i) => b.readUInt32LE(i * 4));
}
const available = () => (disp ||= new Promise((ok) => { const p = spawn(FPCALC, ['-version']); p.on('error', () => ok(false)); p.on('close', (c) => ok(c === 0)); }));
module.exports = { analyze, store, storeFp, parseClientFp, fpcalc, keysOf, similarity, isAudio, available, MIN_SIM };
