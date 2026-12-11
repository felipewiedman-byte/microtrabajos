'use strict';
const assert = require('assert');
const C = require('../lib/cursos');
let fails = 0;
const t = (n, f) => { try { f(); console.log('ok   ' + n); } catch (e) { fails++; console.log('FAIL ' + n + ' — ' + e.message); } };
t('videoId acepta enlaces de YouTube y rechaza lo demás', () => {
  assert.strictEqual(C.videoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.strictEqual(C.videoId('https://youtu.be/dQw4w9WgXcQ?t=10'), 'dQw4w9WgXcQ');
  assert.strictEqual(C.videoId('https://www.youtube.com/embed/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.strictEqual(C.videoId('https://www.youtube.com/watch?feature=share&v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.strictEqual(C.videoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  ['', null, 'https://evil.com/watch?v=dQw4w9WgXcQ', 'https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)', 'https://youtu.be/"><script>'].forEach((x) => assert.strictEqual(C.videoId(x), null, String(x)));
});
t('extensiones de archivo por tipo', () => {
  assert.ok(C.extOk('pdf', 'guia.PDF') && C.extOk('docx', 'a.docx') && C.extOk('docx', 'a.doc'));
  assert.ok(C.extOk('mp4', 'clase.MP4') && C.extOk('mp4', 'c.webm') && C.extOk('texto', 'notas.txt') && !C.extOk('mp4', 'c.avi') && !C.extOk('texto', 'a.pdf'));
  assert.ok(!C.extOk('pdf', 'a.exe') && !C.extOk('docx', 'a.pdf') && !C.extOk('video', 'a.pdf'));
});
t('clave de archivo segura (sin rutas)', () => {
  assert.ok(C.safeKey('0123456789abcdef01234567.pdf') && C.safeKey('0123456789abcdef01234567.mp4') && C.safeKey('0123456789abcdef01234567.webm'));
  ['../../etc/passwd', 'a.pdf', '0123456789abcdef01234567.php', '0123456789abcdef01234567.pdf/../x'].forEach((k) => assert.ok(!C.safeKey(k), k));
});
const Cert = require('../lib/certificados');
t('código de certificado: formato y verificación', () => {
  for (let i = 0; i < 200; i++) assert.ok(Cert.validCode(Cert.newCode()));
  ['', null, 'CL-0000-0000', 'cl-ABCD-EFGH', "CL-ABCD-EFG'", 'CL-ABCD-EFGHI', '../x'].forEach((c) => assert.ok(!Cert.validCode(c), String(c)));
});
t('el QR del certificado es un SVG', async () => {
  const svg = await Cert.qrSvg('https://x.test/certificado/CL-ABCD-EFGH');
  assert.ok(/^<svg/.test(svg));
});
process.exit(fails ? 1 : 0);
