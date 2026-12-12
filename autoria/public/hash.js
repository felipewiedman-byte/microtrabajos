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
      const f = $(c.f), st = $(c.st);
      $(c.pick).addEventListener('change', async (e) => {
        const file = e.target.files[0]; $(c.go).disabled = true; if (!file) return;
        $(c.hash).value = await sha256File(file, pct(st));
        $(c.name).value = file.name; $(c.size).value = file.size; $(c.mime).value = file.type;
        st.textContent = 'Huella lista: ' + $(c.hash).value.slice(0, 16) + '… (el archivo no se sube)';
        $(c.go).disabled = false;
      });
      // Solo se adjunta el archivo si el usuario pidió guardar copia
      f.addEventListener('submit', (e) => {
        if ($(c.keep).checked) {
          const dt = new DataTransfer(); dt.items.add($(c.pick).files[0]);
          const real = document.createElement('input'); real.type = 'file'; real.name = 'file'; real.hidden = true;
          real.files = dt.files; f.appendChild(real);
        }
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
