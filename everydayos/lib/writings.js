'use strict';
// Escritos livianos (documento y hoja): validación estricta, compresión y guardado.
// El contenido NUNCA se guarda como HTML: solo datos (JSON) que se vuelven a pintar con textContent, así no hay XSS.
// Se guarda comprimido (gzip): un documento típico pesa unos pocos KB. Va a Cloudflare R2 (privado) o, si R2 no está
// configurado todavía, a la base de datos.
const zlib = require('zlib');
const crypto = require('crypto');
const db = require('./db');
const storage = require('./storage');

const LIMITS = { rawBytes: 200 * 1024, perUser: 100, title: 120, runText: 5000, runs: 800, blocks: 1500, items: 400, rows: 200, cols: 26, cell: 500 };
const str = (v, max) => (typeof v === 'string' ? v : v == null ? '' : String(v)).replace(/\u0000/g, '').slice(0, max);

function cleanRuns(runs) {
  if (!Array.isArray(runs)) return [];
  const out = [];
  for (const r of runs.slice(0, LIMITS.runs)) {
    if (!r || typeof r !== 'object') continue;
    const x = str(r.x, LIMITS.runText); if (!x) continue;
    const o = { x }; if (r.b) o.b = 1; if (r.i) o.i = 1; if (r.u) o.u = 1; out.push(o);
  }
  return out;
}

function cleanDoc(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.blocks)) throw new Error('Documento inválido');
  const blocks = [];
  for (const b of data.blocks.slice(0, LIMITS.blocks)) {
    if (!b || typeof b !== 'object') continue;
    if (b.t === 'h1' || b.t === 'h2' || b.t === 'p') blocks.push({ t: b.t, c: cleanRuns(b.c) });
    else if (b.t === 'ul' || b.t === 'ol') blocks.push({ t: b.t, items: (Array.isArray(b.items) ? b.items : []).slice(0, LIMITS.items).map(cleanRuns) });
    else if (b.t === 'table') {
      const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, LIMITS.rows).map((r) => (Array.isArray(r) ? r : []).slice(0, LIMITS.cols).map((c) => str(c, LIMITS.cell)));
      if (rows.length) blocks.push({ t: 'table', rows });
    }
  }
  return { v: 1, blocks };
}

function cleanSheet(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.cells)) throw new Error('Hoja inválida');
  const cells = data.cells.slice(0, LIMITS.rows).map((r) => (Array.isArray(r) ? r : []).slice(0, LIMITS.cols).map((c) => str(c, LIMITS.cell)));
  while (cells.length && cells[cells.length - 1].every((c) => c === '')) cells.pop(); // sin filas vacías al final
  return { v: 1, cells };
}

const clean = (kind, data) => (kind === 'sheet' ? cleanSheet(data) : cleanDoc(data));
const emptyOf = (kind) => (kind === 'sheet' ? { v: 1, cells: [] } : { v: 1, blocks: [{ t: 'p', c: [] }] });
const cleanTitle = (t) => str(t, LIMITS.title).replace(/[\r\n\t]+/g, ' ').trim() || 'Sin título';

function pack(obj) {
  const raw = Buffer.from(JSON.stringify(obj), 'utf8');
  if (raw.length > LIMITS.rawBytes) { const e = new Error('El documento es demasiado grande'); e.tooBig = true; throw e; }
  return zlib.gzipSync(raw, { level: 9 });
}
const unpack = (buf) => JSON.parse(zlib.gunzipSync(buf, { maxOutputLength: LIMITS.rawBytes * 2 }).toString('utf8'));

// Guarda el contenido ya validado: R2 si está configurado, si no la base de datos. Devuelve { bytes, r2_key, body }.
async function persist(userId, id, obj, oldKey) {
  const buf = pack(obj);
  const key = `escritos/${userId}/${id}-${crypto.randomBytes(5).toString('hex')}.gz`;
  let stored = false;
  try { stored = await storage.putPrivate(key, buf); } catch (err) { console.error('[escritos] R2:', err.message); }
  if (oldKey) storage.deletePrivate(oldKey).catch(() => {});
  return stored ? { bytes: buf.length, r2_key: key, body: null } : { bytes: buf.length, r2_key: null, body: buf };
}

async function load(row) {
  let buf = null;
  if (row.r2_key) buf = await storage.getPrivate(row.r2_key);
  else if (row.body) buf = row.body;
  if (!buf) return emptyOf(row.kind);
  return clean(row.kind, unpack(buf));
}

module.exports = { LIMITS, clean, emptyOf, cleanTitle, pack, unpack, persist, load };
