const { assertSafeUrl, fetchPage, extractPriceFromMeta, extractPrice, extractTitle, stripHtml } = require('./checker');

// Each entry knows how to build a search URL for a store and how to pull
// candidate product links out of that store's search results HTML. The
// actual price per product is then read with the same proven single-page
// extraction used by the price tracker (extractPriceFromMeta / extractPrice),
// so a store only needs to be "addable" here, not re-implemented.
const STORES = [
  {
    key: 'falabella',
    name: 'Falabella',
    searchUrl: (q) => `https://www.falabella.com.co/falabella-co/search?Ntt=${encodeURIComponent(q)}`,
    linkPattern: /href="(\/falabella-co\/product\/[^"#]+)"/g,
    resolveLink: (href) => `https://www.falabella.com.co${href}`,
  },
  {
    key: 'exito',
    name: 'Éxito',
    searchUrl: (q) => `https://www.exito.com/s?q=${encodeURIComponent(q)}`,
    linkPattern: /href="(\/[^"#]*-\d{4,}p[^"#]*)"/g,
    resolveLink: (href) => (href.startsWith('http') ? href : `https://www.exito.com${href}`),
  },
];

function extractCandidateLinks(html, store, limit) {
  const seen = new Set();
  const links = [];
  let m;
  const re = new RegExp(store.linkPattern.source, store.linkPattern.flags);
  while ((m = re.exec(html)) && links.length < limit * 3) {
    const url = store.resolveLink(m[1]);
    if (!seen.has(url)) {
      seen.add(url);
      links.push(url);
    }
  }
  return links.slice(0, limit);
}

function cleanTitle(rawTitle) {
  if (!rawTitle) return null;
  return rawTitle.split(/[|\-–]\s*(Falabella|Éxito|Exito)/i)[0].trim().slice(0, 140);
}

async function fetchProductCandidate(url) {
  try {
    await assertSafeUrl(url);
    const html = await fetchPage(url);
    const price = extractPriceFromMeta(html) ?? extractPrice(stripHtml(html));
    const title = cleanTitle(extractTitle(html));
    if (price == null) return null;
    return { url, price, title: title || url };
  } catch {
    return null;
  }
}

// Searches a product name across every configured store and returns the
// results sorted by price ascending. Each store is independent: if one
// fails (blocked, no results) the others still return normally.
async function compareAcrossStores(query, { perStoreLimit = 3 } = {}) {
  const results = [];
  for (const store of STORES) {
    try {
      await assertSafeUrl(store.searchUrl(query));
      const html = await fetchPage(store.searchUrl(query));
      const links = extractCandidateLinks(html, store, perStoreLimit);
      for (const link of links) {
        const product = await fetchProductCandidate(link);
        if (product) {
          results.push({ store: store.key, storeName: store.name, ...product });
        }
      }
    } catch {
      // store unreachable or blocked this run; the rest still proceed
    }
  }
  return results.sort((a, b) => a.price - b.price);
}

module.exports = { compareAcrossStores, STORES };
