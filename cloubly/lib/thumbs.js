// Miniaturas a pedido: /m/<imagen>?w=240|480|800 entrega la foto al tamaño con que se muestra (unos 8–25 KB en vez de 80–150 KB).
// Se crean la primera vez que se piden, se guardan en DATA_DIR/thumbs/<ancho>/ y de ahí en adelante se sirven como archivo.
// Funciona con las fotos ya subidas (sin migrar nada) y con las que viven en Cloudflare R2 (la original se lee de R2 una sola vez).
const fs = require('fs');
const path = require('path');
const { DATA_DIR } = require('./db');
let sharp = null; try { sharp = require('sharp'); } catch { /* sin sharp se sirve la original */ }

const UP = path.join(DATA_DIR, 'uploads'), TH = path.join(DATA_DIR, 'thumbs');
const WIDTHS = [240, 480, 800];
const NAME = /^[a-f0-9]{28}\.(jpg|png|webp)$/;
let active = 0; const inflight = new Map();
const MAX_ACTIVE = 2, MAX_QUEUE = 12;

// Ancho válido o 0. Solo los tres tamaños de la lista: nadie puede llenar el disco pidiendo anchos inventados.
const width = (q) => { const w = Number(q); return WIDTHS.includes(w) ? w : 0; };
const file = (name, w) => path.join(TH, String(w), name.replace(/\.\w+$/, '.webp'));

// Devuelve la ruta de la miniatura (la crea si falta) o null si hay que servir la original
// (sin sharp, imagen inexistente, servidor ocupado o error): nunca se rompe una foto por esto.
async function make(name, w) {
  if (!sharp || !NAME.test(name) || !w) return null;
  const out = file(name, w);
  if (fs.existsSync(out)) return out;
  if (inflight.has(out)) return inflight.get(out);
  if (active >= MAX_ACTIVE && inflight.size >= MAX_QUEUE) return null; // ocupado: que se sirva la original, sin acumular memoria
  const p = (async () => {
    active++;
    try {
      let src = path.join(UP, name), input = src;
      if (!fs.existsSync(src)) {
        const r2 = require('./r2'); const r = r2.has(name) ? await r2.getImage(name) : null;
        if (!r) return null;
        input = r.body;
      }
      fs.mkdirSync(path.dirname(out), { recursive: true });
      const tmp = out + '.' + process.pid + '.tmp';
      await sharp(input, { limitInputPixels: 50e6 }).resize(w, w, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 72, effort: 4 }).toFile(tmp);
      fs.renameSync(tmp, out);
      return out;
    } catch (e) { console.error('[Vitrina] Miniatura', name, w, '-', e.message); return null; } finally { active--; inflight.delete(out); }
  })();
  inflight.set(out, p);
  return p;
}
// Al borrar una foto se borran también sus miniaturas.
function drop(name) { for (const w of WIDTHS) fs.unlink(file(name, w), () => {}); }
// Miniaturas cuya foto ya no existe en ningún sitio (se llama desde la limpieza de huérfanos).
function cleanOrphans(used) {
  let n = 0;
  for (const w of WIDTHS) {
    let list = []; try { list = fs.readdirSync(path.join(TH, String(w))); } catch { continue; }
    for (const f of list) {
      const base = f.replace(/\.webp$/, '');
      if ([`${base}.webp`, `${base}.jpg`, `${base}.png`].some((x) => used.has(x))) continue;
      try { fs.unlinkSync(path.join(TH, String(w), f)); n++; } catch { /* ya no existe */ }
    }
  }
  return n;
}
module.exports = { width, make, drop, cleanOrphans, WIDTHS };
