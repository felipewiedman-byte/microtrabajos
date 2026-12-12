// Sustituto de request-promise para la librería opentimestamps, sobre fetch nativo (Node 22).
// Solo implementa lo que esa librería usa: url, method, headers, body, timeout, encoding:null (Buffer), json:true, gzip.
// Los errores tienen la misma forma que los de request-promise: { name, statusCode, error, message }.
module.exports = async function requestPromise(o) {
  const url = String(o.url || o.uri);
  const headers = { ...(o.headers || {}) };
  if (o.json && !Object.keys(headers).some((h) => h.toLowerCase() === 'accept')) headers.Accept = 'application/json';
  let res;
  try {
    res = await fetch(url, { method: o.method || 'GET', headers, body: o.body, redirect: 'follow', signal: AbortSignal.timeout(o.timeout || 30000) });
  } catch (e) {
    const err = new Error(String(e.name === 'TimeoutError' ? 'ETIMEDOUT' : e.message)); err.name = 'RequestError'; err.error = e; err.cause = e; throw err;
  }
  const buf = Buffer.from(await res.arrayBuffer());
  let body = o.encoding === null ? buf : buf.toString('utf8');
  if (o.json) { try { body = JSON.parse(buf.toString('utf8')); } catch { /* se deja como texto */ } }
  if (res.status < 200 || res.status > 299) {
    const err = new Error(res.status + ' - ' + (Buffer.isBuffer(body) ? buf.toString('utf8') : JSON.stringify(body)));
    err.name = 'StatusCodeError'; err.statusCode = res.status; err.error = body; err.response = { statusCode: res.status, body }; throw err;
  }
  return body;
};
