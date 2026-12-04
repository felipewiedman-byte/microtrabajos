const assert = require('assert');
const { extractPrice, extractTitle, stripHtml, isDue } = require('../lib/checker');

function test(name, fn) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (err) {
    console.error(`FAIL - ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

test('extractPrice finds a simple dollar amount', () => {
  assert.strictEqual(extractPrice('Precio: $689.00 hoy'), 689.0);
});

test('extractPrice handles thousands separators', () => {
  assert.strictEqual(extractPrice('Total $1,249.99'), 1249.99);
});

test('extractPrice returns null when there is no price', () => {
  assert.strictEqual(extractPrice('no hay precio aquí'), null);
});

test('extractTitle pulls the <title> tag', () => {
  assert.strictEqual(extractTitle('<html><head><title>Hola Mundo</title></head></html>'), 'Hola Mundo');
});

test('stripHtml removes scripts, styles and tags', () => {
  const html = '<html><head><style>.a{color:red}</style></head><body><script>evil()</script><p>Hola <b>mundo</b></p></body></html>';
  assert.strictEqual(stripHtml(html), 'Hola mundo');
});

test('isDue is true for a source never checked', () => {
  assert.strictEqual(isDue({ status: 'active', last_checked_at: null }, Date.now()), true);
});

test('isDue respects frequency_minutes', () => {
  const now = Date.now();
  const recent = { status: 'active', last_checked_at: new Date(now - 60 * 1000).toISOString(), frequency_minutes: 60 };
  assert.strictEqual(isDue(recent, now), false);
  const overdue = { status: 'active', last_checked_at: new Date(now - 61 * 60 * 1000).toISOString(), frequency_minutes: 60 };
  assert.strictEqual(isDue(overdue, now), true);
});

test('isDue is false for paused sources', () => {
  assert.strictEqual(isDue({ status: 'paused', last_checked_at: null }, Date.now()), false);
});

if (process.exitCode) process.exit(process.exitCode);
console.log('Todos los tests pasaron.');
