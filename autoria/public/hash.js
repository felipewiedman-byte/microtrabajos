// SHA-256 por trozos en el navegador: funciona con archivos de varios GB sin cargarlos enteros en memoria.
const AutoriaHash = (() => {
  async function sha256File(file, onProgress) {
    const h = await hashwasm.createSHA256();
    h.init();
    const CHUNK = 8 * 1024 * 1024;
    for (let o = 0; o < file.size; o += CHUNK) {
      h.update(new Uint8Array(await file.slice(o, o + CHUNK).arrayBuffer()));
      onProgress && onProgress(Math.min(1, (o + CHUNK) / file.size));
    }
    return h.digest('hex');
  }
  const $ = (id) => document.getElementById(id);
  const pct = (st) => (p) => { st.textContent = 'Calculando huella… ' + Math.round(p * 100) + '%'; };
  return {
    sha256File,
    bind(c) {
      const f = $(c.f), st = $(c.st), sub = c.stSubmit ? $(c.stSubmit) : st;
      $(c.pick).addEventListener('change', async (e) => {
        const file = e.target.files[0]; $(c.go).disabled = true; if (!file) return;
        $(c.hash).value = await sha256File(file, pct(st));
        // Huella acústica en el navegador (solo audio/video): detecta coincidencias con otras obras sin subir el archivo
        let a = document.getElementById('afp'); if (!a) { a = document.createElement('input'); a.type = 'hidden'; a.name = 'afp'; a.id = 'afp'; f.appendChild(a); } a.value = '';
        if (typeof AutoriaAcoustic !== 'undefined' && AutoriaAcoustic.isAudio(file)) { st.textContent = 'Analizando el audio…'; a.value = (await AutoriaAcoustic.fp(file)) || ''; }
        if (c.label) $(c.label).textContent = file.name; $(c.name).value = file.name; $(c.size).value = file.size; $(c.mime).value = file.type;
        st.textContent = 'Huella lista: ' + $(c.hash).value.slice(0, 16) + '… (el archivo no se sube)';
        $(c.go).disabled = false; c.onReady && c.onReady(file);
      });
      // Con "guardar copia": primero sube directo a R2 (URL firmada), luego envía el formulario
      f.addEventListener('submit', async (e) => {
        if (!$(c.keep).checked || f.dataset.done) return;
        e.preventDefault(); $(c.go).disabled = true; sub.className = 'mut sm'; sub.textContent = 'Preparando la subida…';
        const file = $(c.pick).files[0];
        try {
          const r = await fetch('/api/subida', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-csrf': document.querySelector('meta[name=csrf]').content },
            body: JSON.stringify({ size: file.size }) });
          const j = await r.json(); if (!r.ok) throw new Error(j.error || 'No se pudo preparar la subida');
          await new Promise((ok, no) => {
            const x = new XMLHttpRequest(); x.open('PUT', j.url);
            x.upload.onprogress = (ev) => { sub.textContent = 'Subiendo copia… ' + Math.round(100 * ev.loaded / ev.total) + '%'; };
            x.onload = () => (x.status < 300 ? ok() : no(new Error('R2 respondió ' + x.status)));
            x.onerror = () => no(new Error('Falló la subida a R2')); x.send(file);
          });
          let k = document.getElementById('r2k');
          if (!k) { k = document.createElement('input'); k.type = 'hidden'; k.name = 'r2_key'; k.id = 'r2k'; f.appendChild(k); }
          k.value = j.key; f.dataset.done = '1'; f.submit();
        } catch (err) { sub.className = 'err'; sub.textContent = 'No se pudo subir la copia: ' + err.message + '. Puedes desmarcar la copia de respaldo y registrar solo la huella.'; $(c.go).disabled = false; }
      });
    },
    fill(pickId, hashId, stId) {
      $(pickId).addEventListener('change', async (e) => {
        const file = e.target.files[0]; if (!file) return;
        $(hashId).value = await sha256File(file, pct($(stId)));
        $(stId).textContent = 'Huella calculada. Pulsa Verificar.';
      });
    },
  };
})();
