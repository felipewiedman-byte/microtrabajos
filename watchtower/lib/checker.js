const dns = require('dns').promises;
const net = require('net');
const crypto = require('crypto');
const db = require('./db');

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

// Normalizes a numeric string that may use '.' or ',' as the thousands
// separator, the decimal separator, or both (e.g. "1.500.000", "1,249.99",
// "1.249,99"). Convention: a separator followed by exactly 3 digits with
// no other separator after it is treated as a thousands separator.
function normalizeNumberString(raw) {
  const hasDot = raw.includes('.');
  const hasComma = raw.includes(',');
  if (hasDot && hasComma) {
    const lastDot = raw.lastIndexOf('.');
    const lastComma = raw.lastIndexOf(',');
    return lastComma > lastDot
      ? raw.replace(/\./g, '').replace(',', '.')
      : raw.replace(/,/g, '');
  }
  if (hasDot || hasComma) {
    const sep = hasDot ? '.' : ',';
    const parts = raw.split(sep);
    const last = parts[parts.length - 1];
    const isThousands = parts.length > 2 || last.length === 3;
    return isThousands ? parts.join('') : parts.join('.');
  }
  return raw;
}

// Picks the first plausible price in the text (e.g. $689.00, $1,249.99, $1.500.000).
function extractPrice(text) {
  const matches = text.match(/\$\s?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})?/g);
  if (!matches || !matches.length) return null;
  const raw = matches[0].replace(/[^\d.,]/g, '');
  const value = parseFloat(normalizeNumberString(raw));
  return Number.isFinite(value) ? value : null;
}

// Many e-commerce sites (Mercado Libre included) render the visible price
// with the currency symbol and amount in separate DOM nodes, so it never
// appears as plain "$123" text. They still publish the machine-readable
// price in standard metadata for SEO/rich-snippets, which we check first.
function extractPriceFromMeta(html) {
  const metaPatterns = [
    /<meta[^>]+itemprop=["']price["'][^>]+content=["']([\d.,]+)["']/i,
    /<meta[^>]+content=["']([\d.,]+)["'][^>]+itemprop=["']price["']/i,
    /<meta[^>]+property=["']product:price:amount["'][^>]+content=["']([\d.,]+)["']/i,
    /<meta[^>]+content=["']([\d.,]+)["'][^>]+property=["']product:price:amount["']/i,
    /<meta[^>]+name=["']twitter:data1["'][^>]+content=["'][^\d]*([\d.,]+)/i,
  ];
  for (const re of metaPatterns) {
    const m = html.match(re);
    if (m) {
      const value = parseFloat(normalizeNumberString(m[1]));
      if (Number.isFinite(value)) return value;
    }
  }
  // JSON-LD structured data: {"@type":"Offer", ... "price": "1500000" }
  const jsonLdMatch = html.match(/"price"\s*:\s*"?([\d]+(?:[.,]\d+)*)"?/i);
  if (jsonLdMatch) {
    const value = parseFloat(normalizeNumberString(jsonLdMatch[1]));
    if (Number.isFinite(value)) return value;
  }
  return null;
}

function hashContent(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

async function fetchPage(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

// Runs one check for a single source id: fetch -> extract -> diff -> persist + event.
async function checkSource(sourceId) {
  const rows = await db.query('SELECT * FROM sources WHERE id = ?', [sourceId]);
  const source = rows[0];
  if (!source || source.status === 'paused') return;

  let html;
  let fetchError = null;
  try {
    await assertSafeUrl(source.url);
    html = await fetchPage(source.url);
  } catch (err) {
    fetchError = err.message;
  }

  if (fetchError) {
    const wasOk = source.status !== 'error';
    const consecutiveErrors = (source.consecutive_errors || 0) + 1;
    const shouldAutoPause = source.auto_pause_after != null && consecutiveErrors >= source.auto_pause_after;
    await db.query(
      'UPDATE sources SET status = ?, last_error = ?, last_checked_at = NOW(), consecutive_errors = ? WHERE id = ?',
      [shouldAutoPause ? 'paused' : 'error', fetchError, consecutiveErrors, sourceId]
    );
    if (wasOk) {
      await db.query(
        'INSERT INTO events (source_id, user_id, type, message) VALUES (?, ?, ?, ?)',
        [sourceId, source.user_id, 'error', `No se pudo acceder a la fuente: ${fetchError}`]
      );
    }
    if (shouldAutoPause) {
      await db.query(
        'INSERT INTO events (source_id, user_id, type, message) VALUES (?, ?, ?, ?)',
        [sourceId, source.user_id, 'error', `Automatización: la fuente se pausó sola tras ${consecutiveErrors} fallos consecutivos`]
      );
    }
    return;
  }

  const text = stripHtml(html);
  let newValue, kind, label;
  if (source.type === 'price') {
    newValue = extractPriceFromMeta(html) ?? extractPrice(text);
    kind = 'price';
    label = newValue != null ? `$${newValue.toFixed(2)}` : 'sin precio detectado';
  } else if (source.type === 'title') {
    newValue = extractTitle(html) || text.slice(0, 160);
    kind = 'text';
    label = newValue;
  } else {
    newValue = hashContent(text);
    kind = 'hash';
    label = 'contenido de la página';
  }

  const hadPrevious = source.last_value !== null && source.last_value !== undefined;
  const changed = hadPrevious && String(source.last_value) !== String(newValue);

  if (changed) {
    let message;
    let pctAbs = null;
    if (kind === 'price') {
      const oldP = Number(source.last_value);
      const newP = Number(newValue);
      const pct = oldP ? (((newP - oldP) / oldP) * 100).toFixed(1) : null;
      pctAbs = pct !== null ? Math.abs(Number(pct)) : null;
      const dir = newP < oldP ? 'bajó' : 'subió';
      message = pct !== null
        ? `El precio ${dir} de $${oldP.toFixed(2)} a $${newP.toFixed(2)} (${pct}%)`
        : `El precio cambió a $${newP.toFixed(2)}`;
    } else if (kind === 'text') {
      message = `El texto vigilado cambió a: "${String(newValue).slice(0, 140)}"`;
    } else {
      message = 'Se detectó un cambio en el contenido de la página';
    }
    const suppressed = kind === 'price' && source.min_change_pct != null && pctAbs != null && pctAbs < Number(source.min_change_pct);
    if (!suppressed) {
      await db.query(
        'INSERT INTO events (source_id, user_id, type, message, old_value, new_value) VALUES (?, ?, ?, ?, ?, ?)',
        [sourceId, source.user_id, 'change', message, source.last_value ?? null, String(newValue)]
      );
    }
  }

  if (kind === 'price' && newValue != null) {
    await db.query(
      'INSERT INTO price_history (source_id, user_id, price, checked_at) VALUES (?, ?, ?, NOW())',
      [sourceId, source.user_id, newValue]
    );
    if (source.target_price != null) {
      const target = Number(source.target_price);
      const oldP = hadPrevious ? Number(source.last_value) : null;
      const metNow = newValue <= target;
      const metBefore = oldP != null && oldP <= target;
      if (metNow && !metBefore) {
        await db.query(
          'INSERT INTO events (source_id, user_id, type, message, old_value, new_value) VALUES (?, ?, ?, ?, ?, ?)',
          [
            sourceId,
            source.user_id,
            'change',
            `¡Precio objetivo alcanzado! $${newValue.toFixed(2)} ya está por debajo de tu objetivo de $${target.toFixed(2)}`,
            oldP != null ? String(oldP) : null,
            String(newValue),
          ]
        );
      }
    }
  }

  await db.query(
    'UPDATE sources SET status = ?, last_error = NULL, last_value = ?, last_label = ?, last_checked_at = NOW(), consecutive_errors = 0 WHERE id = ?',
    ['active', newValue != null ? String(newValue) : null, label, sourceId]
  );
}

function isDue(source, now) {
  if (source.status === 'paused') return false;
  if (!source.last_checked_at) return true;
  const freqMs = (source.frequency_minutes || 60) * 60 * 1000;
  return now - new Date(source.last_checked_at).getTime() >= freqMs;
}

async function runDueChecks() {
  const sources = await db.query('SELECT * FROM sources WHERE status != "paused"');
  const now = Date.now();
  const due = sources.filter((s) => isDue(s, now));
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
  extractPriceFromMeta,
  extractTitle,
  stripHtml,
  assertSafeUrl,
  isDue,
  fetchPage,
};
