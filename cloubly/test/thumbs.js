// Miniaturas: solo anchos permitidos, más livianas que la original, se reutilizan y se limpian.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'th-'));
const sharp = require('sharp');
const T = require('../lib/thumbs');
(async () => {
  const up = path.join(process.env.DATA_DIR, 'uploads'); fs.mkdirSync(up, { recursive: true });
  const name = 'a'.repeat(28) + '.webp';
  const raw = Buffer.alloc(1000 * 1000 * 3); for (let i = 0; i < raw.length; i++) raw[i] = (i * 7 + (i >> 5)) & 255;
  await sharp(raw, { raw: { width: 1000, height: 1000, channels: 3 } }).webp({ quality: 76 }).toFile(path.join(up, name));
  let n = 0; const ok = (c, m) => { assert(c, m); n++; };
  ok(T.width('480') === 480 && T.width('240') === 240 && T.width('800') === 800, 'anchos válidos');
  ok(T.width('999') === 0 && T.width('abc') === 0 && T.width(undefined) === 0 && T.width('1e3') === 0, 'anchos inventados rechazados');
  const f = await T.make(name, 240); ok(f && fs.existsSync(f), 'crea miniatura');
  const m = await sharp(f).metadata(); ok(m.width === 240 && m.format === 'webp', 'ancho 240 webp');
  ok(fs.statSync(f).size < fs.statSync(path.join(up, name)).size / 2, 'miniatura pesa menos de la mitad');
  const mt = fs.statSync(f).mtimeMs; ok((await T.make(name, 240)) === f && fs.statSync(f).mtimeMs === mt, 'se reutiliza, no se rehace');
  const [a, b] = await Promise.all([T.make(name, 480), T.make(name, 480)]); ok(a === b, 'peticiones simultáneas comparten el trabajo');
  ok((await T.make('b'.repeat(28) + '.webp', 240)) === null, 'imagen inexistente -> null (se sirve la original/404)');
  ok((await T.make('../etc/passwd', 240)) === null, 'nombre inválido -> null');
  ok(T.cleanOrphans(new Set([name])) === 0 && fs.existsSync(f), 'con foto en uso no se borra');
  ok(T.cleanOrphans(new Set()) >= 2 && !fs.existsSync(f), 'sin foto, la miniatura se limpia');
  await T.make(name, 240); T.drop(name); await new Promise((r) => setTimeout(r, 50)); ok(!fs.existsSync(f), 'drop borra miniaturas');
  console.log(`thumbs: ${n} comprobaciones OK`);
})().catch((e) => { console.error(e); process.exit(1); });
