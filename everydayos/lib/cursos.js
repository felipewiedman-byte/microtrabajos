'use strict';
// Cursos de la tienda: módulos y lecciones (video de YouTube, PDF, Word o texto) con avance por cliente.
const path = require('path');
const fs = require('fs');
const db = require('./db');

const ROOT = path.join(__dirname, '..', 'uploads', 'cursos'); // fuera de public: solo se sirve a quien compró
const KINDS = { video: 'Video de YouTube (enlace)', mp4: 'Video propio (subir MP4)', pdf: 'PDF (subir archivo)', docx: 'Word (subir archivo)', texto: 'Texto (escribir o subir .txt)' };
const FILE_EXT = { pdf: ['.pdf'], docx: ['.docx', '.doc'], mp4: ['.mp4', '.webm'], texto: ['.txt'] };
const FILE_EXT_TXT = { pdf: '.pdf', docx: '.docx', mp4: '.mp4 o .webm', texto: '.txt' };
const MAX_FILE = 300 * 1024 * 1024; // tope de subida (videos); PDF, Word y TXT se limitan a MAX_DOC
const MAX_DOC = 25 * 1024 * 1024;

// Id de YouTube a partir de un enlace (watch, youtu.be, embed, shorts) o del id suelto. null si no es válido.
function videoId(input) {
  const s = String(input || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})(?:[?&#/]|$)/i);
  return m ? m[1] : null;
}

const extOk = (kind, name) => !!FILE_EXT[kind] && FILE_EXT[kind].includes(path.extname(String(name || '')).toLowerCase());
const safeKey = (k) => /^[a-f0-9]{24}\.(pdf|docx?|mp4|webm|txt)$/.test(String(k || ''));
const dirOf = (productId) => path.join(ROOT, String(Number(productId)));
const fileOf = (productId, key) => path.join(dirOf(productId), path.basename(String(key)));

// Módulos con sus lecciones (sin el contenido pesado). Con userId agrega done por lección.
async function tree(productId, userId, full) {
  const [mods, lessons] = await Promise.all([
    db.query('SELECT id, title FROM course_modules WHERE product_id = ? ORDER BY position, id', [productId]),
    db.query('SELECT id, module_id, title, kind' + (full ? ', video_id, body' : '') + ' FROM course_lessons WHERE product_id = ? ORDER BY position, id', [productId]),
  ]);
  let done = new Set();
  if (userId && lessons.length) done = new Set((await db.query(`SELECT lesson_id FROM course_progress WHERE user_id = ? AND lesson_id IN (${lessons.map(() => '?').join(',')})`, [userId, ...lessons.map((l) => l.id)])).map((r) => r.lesson_id));
  mods.forEach((m) => { m.lessons = lessons.filter((l) => l.module_id === m.id).map((l) => Object.assign(l, { done: done.has(l.id) })); });
  const total = lessons.length, doneCount = lessons.filter((l) => done.has(l.id)).length;
  return { modules: mods, total, doneCount, pct: total ? Math.round((doneCount / total) * 100) : 0 };
}

// Solo conteos (lo único que se muestra antes de comprar).
async function summary(productId) {
  const [r] = await db.query('SELECT (SELECT COUNT(*) FROM course_modules WHERE product_id = ?) AS modules, (SELECT COUNT(*) FROM course_lessons WHERE product_id = ?) AS lessons, (SELECT COUNT(*) FROM course_lessons WHERE product_id = ? AND kind IN (\'video\',\'mp4\')) AS videos, (SELECT COUNT(*) FROM course_lessons WHERE product_id = ? AND kind IN (\'pdf\',\'docx\')) AS files', [productId, productId, productId, productId]);
  return r;
}

async function removeFile(productId, key) {
  if (!key || !safeKey(key)) return;
  await fs.promises.unlink(fileOf(productId, key)).catch(() => {});
}

module.exports = { FILE_EXT_TXT, FILE_EXT, summary, ROOT, KINDS, MAX_FILE, MAX_DOC, videoId, extOk, safeKey, dirOf, fileOf, tree, removeFile };
