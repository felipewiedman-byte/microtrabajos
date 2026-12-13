// Huella acústica en el navegador: decodifica el audio localmente y calcula la huella Chromaprint con WebAssembly. El audio nunca sale del dispositivo.
import createModule from './chromaprint.js';
let M; 
export async function acousticFingerprint(file, maxSeconds = 120) {
  M = M || await createModule();
  const AC = window.AudioContext || window.webkitAudioContext; const ctx0 = new AC();
  let ab; try { ab = await ctx0.decodeAudioData(await file.arrayBuffer()); } finally { ctx0.close && ctx0.close(); }
  const ch = ab.numberOfChannels, sr = ab.sampleRate, n = Math.min(ab.length, Math.floor(maxSeconds * sr));
  const pcm = new Int16Array(n * ch);
  for (let c = 0; c < ch; c++) { const d = ab.getChannelData(c); for (let i = 0; i < n; i++) { const v = Math.max(-1, Math.min(1, d[i])); pcm[i * ch + c] = v < 0 ? v * 32768 : v * 32767; } }
  const cp = M._chromaprint_new(1); if (!cp) throw new Error('chromaprint');
  const ptr = M._malloc(pcm.length * 2);
  try {
    if (!M._chromaprint_start(cp, sr, ch)) throw new Error('start');
    M.HEAP16.set(pcm, ptr / 2);
    if (!M._chromaprint_feed(cp, ptr, pcm.length)) throw new Error('feed');
    if (!M._chromaprint_finish(cp)) throw new Error('finish');
    const pp = M._malloc(4), sp = M._malloc(4);
    try {
      if (!M._chromaprint_get_raw_fingerprint(cp, pp, sp)) throw new Error('raw');
      const size = M.HEAP32[sp / 4], data = M.HEAP32[pp / 4];           // el puntero se lee DESPUÉS de pedir la huella
      const out = new Int32Array(size); for (let i = 0; i < size; i++) out[i] = M.HEAP32[data / 4 + i];
      M._chromaprint_dealloc ? M._chromaprint_dealloc(data) : M._free(data);
      return { seconds: Math.round(ab.duration), fp: Array.from(out) };
    } finally { M._free(pp); M._free(sp); }
  } finally { M._free(ptr); M._chromaprint_free(cp); }
}
