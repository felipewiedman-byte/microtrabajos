// Página de la cita: cambiar el horario o cancelarla con el enlace único del cliente.
(() => {
  const root = document.getElementById('thanks'); if (!root) return;
  const D = root.dataset; let TT = {}; try { TT = JSON.parse(D.t || '{}'); } catch { /* sin textos */ }
  const T = (k, v) => { let s = TT[k] || k; if (v) for (const x in v) s = s.replace('{' + x + '}', v[x]); return s; };
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };
  const post = async (path, body) => {
    const r = await fetch(`/t/${D.slug}/cita/${D.tok}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ _csrf: document.body.dataset.csrf || '', ...body }) });
    return { ok: r.ok, j: await r.json().catch(() => ({})) };
  };
  const err = (m) => { const e = $('cmErr'); e.textContent = m; e.hidden = !m; };
  const cancel = $('cmCancel');
  if (cancel) cancel.onclick = async () => {
    if (!window.confirm(T('¿Cancelar tu cita?'))) return;
    cancel.disabled = true;
    try { const r = await post('cancelar', {}); if (r.ok) return location.reload(); err(r.j.error || T('Sin conexión. Intenta de nuevo.')); $('cmPanel').hidden = false; } catch { err(T('Sin conexión. Intenta de nuevo.')); $('cmPanel').hidden = false; }
    cancel.disabled = false;
  };
  const change = $('cmChange'); let pick = null;
  async function loadSlots(day, btn) {
    $('cmDays').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === btn));
    const box = $('cmSlots'); box.textContent = ''; box.append(el('p', 'small muted', T('Cargando…'))); $('cmSave').hidden = true; pick = null;
    try {
      const j = await (await fetch(`/t/${D.slug}/agenda?${D.pid ? 'p=' + D.pid + '&' : ''}ex=${D.tok}&d=${day}`, { cache: 'no-store' })).json(); box.textContent = '';
      if (!j.slots || !j.slots.length) { box.append(el('p', 'small muted', T('No quedan horarios este día. Prueba otro.'))); return; }
      j.slots.forEach((s) => { const b = el('button', 'chip', s.t); b.type = 'button'; b.onclick = () => { box.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); pick = { day, start: s.m }; const sv = $('cmSave'); sv.textContent = T('Confirmar nuevo horario'); sv.hidden = false; err(''); }; box.append(b); });
    } catch { box.textContent = ''; box.append(el('p', 'small muted', T('No pudimos cargar los horarios. Intenta de nuevo.'))); }
  }
  if (change) change.onclick = async () => {
    const p = $('cmPanel'); p.hidden = !p.hidden; if (p.hidden || $('cmDays').childElementCount) return;
    try {
      const j = await (await fetch(`/t/${D.slug}/agenda?${D.pid ? 'p=' + D.pid + '&' : ''}ex=${D.tok}`, { cache: 'no-store' })).json();
      if (!j.days || !j.days.length) { $('cmDays').append(el('p', 'small muted', T('No hay días disponibles por ahora.'))); return; }
      let first = null;
      j.days.forEach((d) => { const b = el('button', 'bkday'); b.type = 'button'; b.disabled = !d.free; b.append(el('small', '', d.wd), el('b', '', d.dm)); b.onclick = () => loadSlots(d.day, b); $('cmDays').append(b); if (!first && d.free) first = [d.day, b]; });
      if (first) loadSlots(first[0], first[1]);
    } catch { $('cmDays').append(el('p', 'small muted', T('No pudimos cargar los horarios. Intenta de nuevo.'))); }
  };
  const save = $('cmSave');
  if (save) save.onclick = async () => {
    if (!pick) return; save.disabled = true; err('');
    try { const r = await post('cambiar', pick); if (r.ok) return location.reload(); err(r.j.error || T('Sin conexión. Intenta de nuevo.')); if (/ocup|taken|ocupou/i.test(r.j.error || '')) loadSlots(pick.day, [...$('cmDays').children].find((b) => b.classList.contains('on'))); } catch { err(T('Sin conexión. Intenta de nuevo.')); }
    save.disabled = false;
  };
})();
