const dns = require('dns').promises;
const net = require('net');
const { withDb, hashContent } = require('./db');

const FETCH_TIMEOUT_MS = 12000;

const PRIVATE_RANGES = [
  /^10\./, /^127\./, /^169\.254\./, /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./, /^0\./, /^::1$/, /^fc00:/, /^fe80:/,
];

function isPrivateIp(ip) {
  return PRIVATE_RANGES.some((re) => re.test(ip));
}

// Blocks requests to localhost / private networks / link-local addresses (SSRF guard).
async function assertSafeUrl(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('URL inválida');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Solo se permiten URLs http/https');
  }
  const hostname = url.hostname;
  if (hostname === 'localhost') throw new Error('No se permite localhost');
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new Error('No se permiten direcciones privadas');
    return url;
  }
  let records;
  try {
    records = await dns.lookup(hostname, { all: true });
  } catch {
    throw new Error('No se pudo resolver el dominio');
  }
  if (records.some((r) => isPrivateIp(r.address))) {
    throw new Error('El dominio resuelve a una red privada');
  }
  return url;
}

function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTitle(html) {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? m[1].trim() : null;
}

// Picks the first plausible price in the text (e.g. $689.00, $1,249, 19.99 USD).
function extractPrice(text) {
  const matches = text.match(/\$\s?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})?/g);
  if (!matches || !matches.length) return null;
  const raw = matches[0].replace(/[^\d.,]/g, '');
  const normalized = raw.includes(',') && raw.includes('.')
    ? raw.replace(/,/g, '')
    : raw.replace(',', '.');
  const value = parseFloat(normalized);
  return Number.isFinite(value) ? value : null;
}

async function fetchPage(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { 'User-Agent': 'WatchtowerBot/0.1 (+monitoring)' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    return html;
  } finally {
    clearTimeout(timer);
  }
}

// Runs one check for a single source: fetch -> extract -> diff -> persist + event.
async function checkSource(sourceId) {
  return withDb((db) => {
    const source = db.sources.find((s) => s.id === sourceId);
    if (!source) return null;
    return source;
  }).then(async (source) => {
    if (!source || source.status === 'paused') return;

    const now = new Date().toISOString();
    let html;
    let fetchError = null;
    try {
      await assertSafeUrl(source.url);
      html = await fetchPage(source.url);
    } catch (err) {
      fetchError = err.message;
    }

    await withDb((db) => {
      const s = db.sources.find((x) => x.id === sourceId);
      if (!s) return;
      s.lastCheckedAt = now;

      if (fetchError) {
        const wasOk = s.status !== 'error';
        s.status = 'error';
        s.lastError = fetchError;
        if (wasOk) {
          db.events.unshift({
            id: String((db.nextId = (db.nextId || 1) + 1) - 1),
            sourceId: s.id,
            userId: s.userId,
            type: 'error',
            message: `No se pudo acceder a la fuente: ${fetchError}`,
            createdAt: now,
          });
        }
        return;
      }

      const text = stripHtml(html);
      let newValue, kind, label;
      if (s.type === 'price') {
        newValue = extractPrice(text);
        kind = 'price';
        label = newValue != null ? `$${newValue.toFixed(2)}` : 'sin precio detectado';
      } else if (s.type === 'title') {
        newValue = extractTitle(html) || text.slice(0, 160);
        kind = 'text';
        label = newValue;
      } else {
        newValue = hashContent(text);
        kind = 'hash';
        label = 'contenido de la página';
      }

      const hadPrevious = s.lastValue !== undefined && s.lastValue !== null;
      const changed = hadPrevious && String(s.lastValue) !== String(newValue);

      if (changed) {
        let message;
        if (kind === 'price') {
          const oldP = Number(s.lastValue);
          const newP = Number(newValue);
          const pct = oldP ? (((newP - oldP) / oldP) * 100).toFixed(1) : null;
          const dir = newP < oldP ? 'bajó' : 'subió';
          message = pct !== null
            ? `El precio ${dir} de $${oldP.toFixed(2)} a $${newP.toFixed(2)} (${pct}%)`
            : `El precio cambió a $${newP.toFixed(2)}`;
        } else if (kind === 'text') {
          message = `El texto vigilado cambió a: "${String(newValue).slice(0, 140)}"`;
        } else {
          message = 'Se detectó un cambio en el contenido de la página';
        }
        db.events.unshift({
          id: String((db.nextId = (db.nextId || 1) + 1) - 1),
          sourceId: s.id,
          userId: s.userId,
          type: 'change',
          message,
          oldValue: s.lastValue ?? null,
          newValue,
          createdAt: now,
        });
      }

      s.status = 'active';
      s.lastError = null;
      s.lastValue = newValue;
      s.lastLabel = label;
    });
  });
}

function isDue(source, now) {
  if (source.status === 'paused') return false;
  if (!source.lastCheckedAt) return true;
  const freqMs = (source.frequencyMinutes || 60) * 60 * 1000;
  return now - new Date(source.lastCheckedAt).getTime() >= freqMs;
}

async function runDueChecks() {
  const db = require('./db').readDb();
  const now = Date.now();
  const due = db.sources.filter((s) => isDue(s, now));
  for (const s of due) {
    try {
      await checkSource(s.id);
    } catch {
      // isolate failures per source so one bad fetch doesn't stop the sweep
    }
  }
  return due.length;
}

module.exports = {
  checkSource,
  runDueChecks,
  extractPrice,
  extractTitle,
  stripHtml,
  assertSafeUrl,
  isDue,
};
