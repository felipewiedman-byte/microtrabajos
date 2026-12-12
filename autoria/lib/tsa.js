// Sello de tiempo RFC 3161: la huella del registro se envía a una autoridad de sellado de tiempo (TSA)
// externa, que la firma con su reloj. Solo sale la huella (32 bytes), nunca el archivo ni datos personales.
const crypto = require('crypto');

const TSAS = [
  { name: 'DigiCert', url: 'https://timestamp.digicert.com' },
  { name: 'Sectigo', url: 'http://timestamp.sectigo.com' },
  { name: 'FreeTSA', url: 'https://freetsa.org/tsr' },
];

const len = (n) => (n < 128 ? Buffer.from([n]) : n < 256 ? Buffer.from([0x81, n]) : Buffer.from([0x82, n >> 8, n & 255]));
const tlv = (tag, ...c) => { const b = Buffer.concat(c); return Buffer.concat([Buffer.from([tag]), len(b.length), b]); };
const SHA256_OID = Buffer.from('0609608648016503040201', 'hex');

// TimeStampReq (RFC 3161 §2.4.1): version 1, messageImprint SHA-256, nonce, certReq=true
function buildRequest(digest, nonce = crypto.randomBytes(8)) {
  if (digest.length !== 32) throw new Error('la huella debe ser SHA-256');
  const n = Buffer.from(nonce); if (n[0] & 0x80) n[0] &= 0x7f;
  return tlv(0x30, tlv(0x02, Buffer.from([1])),
    tlv(0x30, tlv(0x30, SHA256_OID, Buffer.from([0x05, 0x00])), tlv(0x04, digest)),
    tlv(0x02, n), tlv(0x01, Buffer.from([0xff])));
}

// Lee un TLV en pos → { tag, start, end }
function readTlv(b, pos) {
  const tag = b[pos]; let l = b[pos + 1]; let off = pos + 2;
  if (l & 0x80) { const k = l & 0x7f; l = 0; for (let i = 0; i < k; i++) l = l * 256 + b[off + i]; off += k; }
  return { tag, start: off, end: off + l };
}

// Valida la respuesta (estado concedido, contiene nuestra huella) y extrae la hora que firmó la TSA
function parseResponse(resp, digest) {
  const top = readTlv(resp, 0);
  if (top.tag !== 0x30) throw new Error('respuesta no válida');
  const st = readTlv(resp, top.start); // PKIStatusInfo
  const code = readTlv(resp, st.start);
  const status = resp[code.start];
  if (code.tag !== 0x02 || (status !== 0 && status !== 1)) throw new Error('la autoridad rechazó la solicitud (estado ' + status + ')');
  if (st.end >= top.end) throw new Error('respuesta sin sello');
  const at = resp.indexOf(digest, st.end);
  if (at < 0) throw new Error('el sello no corresponde a nuestra huella');
  // TSTInfo: ... messageImprint, serialNumber, genTime (GeneralizedTime 0x18)
  let time = null;
  for (let i = at + 32; i < Math.min(resp.length - 17, at + 120); i++) {
    if (resp[i] === 0x18 && resp[i + 1] === 0x0f || resp[i] === 0x18 && resp[i + 1] === 0x13) {
      const s = resp.slice(i + 2, i + 2 + resp[i + 1]).toString('ascii');
      const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(?:\.\d+)?Z$/.exec(s);
      if (m) { time = new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6])); break; }
    }
  }
  if (!time) throw new Error('no se pudo leer la hora del sello');
  return { time };
}

async function stamp(entryHashHex, tsas = TSAS) {
  const digest = Buffer.from(entryHashHex, 'hex'); let last;
  for (const t of tsas) {
    try {
      const r = await fetch(t.url, { method: 'POST', headers: { 'Content-Type': 'application/timestamp-query' }, body: buildRequest(digest), signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      const { time } = parseResponse(buf, digest);
      return { tsr: buf, name: t.name, time };
    } catch (e) { last = new Error(t.name + ': ' + e.message); }
  }
  throw last || new Error('sin autoridades configuradas');
}
module.exports = { TSAS, buildRequest, parseResponse, stamp };
