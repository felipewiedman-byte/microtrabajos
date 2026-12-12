// API pública para integrar el registro en otros sistemas (Authorization: Bearer ak_…)
const express = require('express');
const crypto = require('crypto');
const db = require('../lib/db');
const { planFor, usage } = require('../lib/plans');
const { createRegistration } = require('../lib/register');
const { TYPES } = require('../lib/labels');
const { wrap, evCtx } = require('../lib/util');
const router = express.Router();

const hits = new Map(); // límite simple: 60 peticiones por minuto y clave
setInterval(() => hits.clear(), 60e3).unref();

router.use('/api/v1', wrap(async (req, res, next) => {
  const m = /^Bearer (ak_[0-9a-f]{40})$/.exec(req.get('authorization') || '');
  if (!m) return res.status(401).json({ error: 'Falta la clave: Authorization: Bearer ak_…' });
  const [[k]] = await db.query('SELECT id, user_id FROM api_keys WHERE key_hash=? AND revoked=0', [crypto.createHash('sha256').update(m[1]).digest('hex')]);
  if (!k) return res.status(401).json({ error: 'Clave inválida o revocada' });
  const n = (hits.get(k.id) || 0) + 1; hits.set(k.id, n);
  if (n > 60) return res.status(429).json({ error: 'Demasiadas peticiones, espera un minuto' });
  const [[u]] = await db.query('SELECT disabled FROM users WHERE id=?', [k.user_id]);
  if (u.disabled) return res.status(403).json({ error: 'Cuenta desactivada' });
  const plan = await planFor(k.user_id);
  if (!plan.api) return res.status(403).json({ error: 'Tu plan actual no incluye acceso por API' });
  req.apiUser = k.user_id; req.apiPlan = plan;
  db.query('UPDATE api_keys SET last_used=UTC_TIMESTAMP() WHERE id=?', [k.id]).catch(() => {});
  next();
}));

router.post('/api/v1/registrar', wrap(async (req, res) => {
  const b = req.body || {}; const hash = String(b.file_hash || '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(hash)) return res.status(400).json({ error: 'file_hash debe ser un SHA-256 en hexadecimal (64 caracteres)' });
  if (!String(b.title || '').trim()) return res.status(400).json({ error: 'Falta title' });
  if (b.declara !== true) return res.status(400).json({ error: 'Falta "declara": true. Debes declarar que eres el autor o cuentas con autorización para registrar la obra.' });
  const use = await usage(req.apiUser);
  if (req.apiPlan.registros_mes !== null && use.registrosMes >= req.apiPlan.registros_mes) return res.status(402).json({ error: 'Límite mensual de registros alcanzado' });
  const { code, workId } = await createRegistration({ uid: req.apiUser, fileHash: hash, ctx: evCtx(req, true),
    file: { filename: b.filename, mime: b.mime, size: b.size },
    work: { title: b.title, type: TYPES[b.type] ? b.type : 'otro', description: b.description, tags: b.tags, aiUse: b.ai_use, aiNote: b.ai_note, authorRole: b.author_role, rights: b } });
  const base = res.locals.BASE_URL;
  res.status(201).json({ code, work_id: workId, file_hash: hash, certificado: `${base}/v/${code}`, pdf: `${base}/v/${code}/pdf`, prueba_ots: `${base}/v/${code}/ots` });
}));

router.get('/api/v1/obras', wrap(async (req, res) => {
  const [rows] = await db.query(`SELECT w.id, w.title, w.type, r.code, r.file_hash, r.registered_at, r.anchor_status
    FROM works w JOIN registrations r ON r.id=(SELECT MAX(id) FROM registrations WHERE work_id=w.id) WHERE w.user_id=? ORDER BY w.id DESC LIMIT 200`, [req.apiUser]);
  res.json({ obras: rows });
}));

router.use('/api/v1', (req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
module.exports = router;
