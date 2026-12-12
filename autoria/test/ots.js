// Sellado OpenTimestamps contra un calendario local simulado: comprueba que el reemplazo de 'request' (vendor/request-promise) funciona.
const http = require('http'); const assert = require('assert');
const O = require('opentimestamps'); const Utils = O.Utils;
const mkStamp = (digest, uri) => {   // respuesta de un calendario: un Timestamp con atestación pendiente
  const ts = new O.Timestamp(Array.from(digest)); ts.attestations.push(new O.Notary.PendingAttestation(uri));
  const ctx = new O.Context.StreamSerialization(); ts.serialize(ctx); return Buffer.from(ctx.getOutput());
};
(async () => {
  const hits = [];
  const srv = http.createServer((req, res) => {
    const chunks = []; req.on('data', (c) => chunks.push(c)); req.on('end', () => {
      hits.push(req.method + ' ' + req.url);
      if (req.method === 'POST' && req.url === '/digest') { const d = Buffer.concat(chunks); res.writeHead(200, { 'content-type': 'application/octet-stream' }); return res.end(mkStamp(d, 'http://127.0.0.1:' + srv.address().port)); }
      res.writeHead(404); res.end('Not found');
    });
  }).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port;
  const det = O.DetachedTimestampFile.fromHash(new O.Ops.OpSHA256(), Buffer.from('ab'.repeat(32), 'hex'));
  await O.stamp(det, { calendars: [url], m: 1 });
  const atts = [...det.timestamp.allAttestations().values()];
  assert.ok(atts.length >= 1 && atts[0] instanceof O.Notary.PendingAttestation, 'el sello trae atestación pendiente');
  assert.ok(hits.some((h) => h === 'POST /digest'), 'se llamó al calendario');
  console.log('✔ OTS: sellado contra calendario local (sin el paquete request)');
  // calendario caído: el error debe ser limpio, no un cuelgue
  srv.close(); const det2 = O.DetachedTimestampFile.fromHash(new O.Ops.OpSHA256(), Buffer.from('cd'.repeat(32), 'hex'));
  await O.stamp(det2, { calendars: [url], m: 1 }).catch(() => {});   // la librería no lanza: simplemente no hay atestaciones (anchor.js lo detecta y reintenta)
  assert.strictEqual([...det2.timestamp.allAttestations().values()].length, 0, 'sin calendario no hay sello falso');
  console.log('✔ OTS: calendario caído: sin sello y sin cuelgue');
  console.log('\nTODO OK (ots)');
})().catch((e) => { console.error('✖', e); process.exit(1); });
