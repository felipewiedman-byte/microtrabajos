// Comprueba la conexión con R2: escribe, lee y borra un objeto de prueba (no muestra claves).
require('dotenv').config({ quiet: true });
const r2 = require('../lib/r2');
(async () => {
  const falta = ['R2_ACCOUNT_ID', 'R2_BUCKET', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'].filter((k) => !process.env[k]);
  if (falta.length) return console.log('✖ Faltan variables en .env:', falta.join(', '));
  console.log('Bucket:', process.env.R2_BUCKET, '· Cuenta:', process.env.R2_ACCOUNT_ID.slice(0, 6) + '…');
  const key = 'prueba/' + Date.now();
  try {
    await r2.putBuffer(key, Buffer.from('hola'), 'text/plain'); console.log('✔ escritura');
    const h = await r2.head(key); console.log(h ? '✔ lectura (' + h.ContentLength + ' bytes)' : '✖ no se pudo leer');
    await r2.remove(key); console.log('✔ borrado\nR2 funciona. Si el navegador falla, revisa el CORS.');
  } catch (e) { console.log('✖', e.name, '-', e.message, '\nRevisa: nombre del bucket, claves del token y que el token tenga permiso de lectura y escritura sobre ese bucket.'); }
})();
