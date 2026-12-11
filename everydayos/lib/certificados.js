'use strict';
// Certificado de finalización de un curso: código único, datos para mostrarlo y QR de verificación (SVG, sin servicios externos).
const crypto = require('crypto');
const QRCode = require('qrcode');
const db = require('./db');

const ALFA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin 0/O/1/I para que se lea bien
const newCode = () => { const b = crypto.randomBytes(8); let s = ''; for (let i = 0; i < 8; i++) s += ALFA[b[i] % ALFA.length]; return 'CL-' + s.slice(0, 4) + '-' + s.slice(4); };
const validCode = (c) => /^CL-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(String(c || ''));

// Entrega (o recupera) el certificado. Solo si el curso lo emite y el usuario terminó todas las lecciones.
async function issue(userId, productId) {
  const [p] = await db.query('SELECT cert_on FROM products WHERE id = ? AND is_course = 1', [productId]);
  if (!p || !Number(p.cert_on)) return null;
  const [r] = await db.query('SELECT (SELECT COUNT(*) FROM course_lessons WHERE product_id = ?) AS total, (SELECT COUNT(*) FROM course_progress g JOIN course_lessons l ON l.id = g.lesson_id WHERE g.user_id = ? AND l.product_id = ?) AS done', [productId, userId, productId]);
  if (!Number(r.total) || Number(r.done) < Number(r.total)) return null;
  const [have] = await db.query('SELECT code FROM course_certificates WHERE user_id = ? AND product_id = ?', [userId, productId]);
  if (have) return have.code;
  for (let i = 0; i < 5; i++) {
    const code = newCode();
    try { await db.query('INSERT INTO course_certificates (code, user_id, product_id) VALUES (?, ?, ?)', [code, userId, productId]); return code; }
    catch (e) { if (e.code !== 'ER_DUP_ENTRY') throw e; const [again] = await db.query('SELECT code FROM course_certificates WHERE user_id = ? AND product_id = ?', [userId, productId]); if (again) return again.code; }
  }
  return null;
}

async function byCode(code) {
  if (!validCode(code)) return null;
  const [r] = await db.query('SELECT c.code, c.issued_at, u.name, u.email, p.title, p.id AS product_id, (SELECT COUNT(*) FROM course_lessons WHERE product_id = p.id) AS lessons FROM course_certificates c JOIN users u ON u.id = c.user_id JOIN products p ON p.id = c.product_id WHERE c.code = ?', [code]);
  return r || null;
}

const qrSvg = (url) => QRCode.toString(url, { type: 'svg', margin: 0, color: { dark: '#1b2a41', light: '#ffffff' } });
const fechaLarga = (d) => new Date(d).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });

module.exports = { issue, byCode, newCode, validCode, qrSvg, fechaLarga };
