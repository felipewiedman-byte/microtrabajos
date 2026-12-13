// Huella acústica en el navegador (Chromaprint/WebAssembly). El audio se decodifica y se huella en tu dispositivo; solo se envía la huella (unos KB).
// Nunca debe bloquear el registro: si falla, es demasiado grande o tarda, se registra igual sin huella acústica.
const AutoriaAcoustic = (() => {
  const EXT = /\.(mp3|wav|flac|m4a|aac|ogg|oga|opus|aiff?|mp4|mov|webm)$/i;
  const MAX_BYTES = 120 * 1048576;   // decodificar un archivo enorme gasta mucha memoria del navegador
  const isAudio = (f) => /^(audio|video)\//i.test(f.type || '') || EXT.test(f.name || '');
  const b64 = (ints) => { const u = new Uint8Array(new Int32Array(ints).buffer); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
  let mod;
  async function fp(file) {
    if (!isAudio(file) || file.size > MAX_BYTES) return null;
    try {
      mod = mod || import('/vendor/chromaprint/wrap.js');
      const r = await Promise.race([(await mod).acousticFingerprint(file, 120), new Promise((_, no) => setTimeout(() => no(new Error('tardó demasiado')), 25000))]);
      return r && r.fp && r.fp.length >= 160 ? b64(r.fp) : null;
    } catch (e) { return null; }
  }
  return { fp, isAudio };
})();
