// Puente Wiedman Records → Autoría: concede días del plan Creador a quien compra «Artista Plus».
// Firmado con un secreto compartido (HMAC). Sin WIEDMAN_PUENTE_SECRET en .env la ruta no existe (404): nada cambia.
const router = require('express').Router();
const { wrap, rate } = require('../lib/util');
const B = require('../lib/beneficios');

router.post('/webhooks/wiedman/beneficio', rate('puente', 120), wrap(async (req, res) => {
  if (!B.secret()) return res.status(404).json({ error: 'No disponible' });
  const d = B.validar(req.body || {});
  if (!d || !B.firmaOk(d, req.get('x-wiedman-ts'), req.get('x-wiedman-sig'))) return res.status(403).json({ error: 'Firma no válida' });
  res.json({ ok: true, ...(await B.conceder(d)) });
}));
module.exports = router;
