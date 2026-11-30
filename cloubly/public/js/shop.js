// Catálogo público: búsqueda, categorías, carrito (localStorage) y envío del pedido. JavaScript nativo, sin librerías.
(() => {
  const root = document.getElementById('shop');
  if (!root) return;
  const D = root.dataset, $ = (id) => document.getElementById(id);
  // Traducciones de lo que escribe este archivo (las pone el servidor según el idioma del negocio; sin traducción, queda el español).
  const I18N = (() => { try { return JSON.parse(D.i18n || '{}'); } catch { return {}; } })();
  const T = (k, v) => { const o = I18N[k] !== undefined ? I18N[k] : k; return v ? o.replace(/\{(\w+)\}/g, (m, n) => (n in v ? v[n] : m)) : o; };
  let TXT = {}; try { TXT = JSON.parse(D.tx || '{}'); } catch { /* textos por defecto */ }
  const KEY = 'vt_cart_' + D.slug;
  const zero = D.zero === '1', cur = D.cur;
  const fmtC = {};
  const money = (cents) => {
    const frac = !zero && cents % 100 !== 0 ? 2 : 0;
    return (fmtC[frac] ||= new Intl.NumberFormat(D.locale || 'es', { style: 'currency', currency: cur, minimumFractionDigits: frac, maximumFractionDigits: frac })).format(cents / 100);
  };
  const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.textContent = h; return e; };
  const products = {};
  const json = (v, d) => { try { return v ? JSON.parse(v) : d; } catch { return d; } };
  document.querySelectorAll('.item').forEach((n) => { products[n.dataset.id] = { id: +n.dataset.id, name: n.dataset.name, price: +n.dataset.price, stock: n.dataset.stock === '' ? null : +n.dataset.stock, opts: json(n.dataset.opts, []), gal: json(n.dataset.gal, null), dur: +n.dataset.dur || 0, img: (n.querySelector('.ph img') || {}).src || '', node: n }; });

  // ---------- Medición (píxel de Meta y Google Analytics, solo si el negocio los configuró) ----------
  const track = (() => {
    const px = /^\d{8,20}$/.test(D.px || '') ? D.px : '', ga = /^G-[A-Z0-9]{4,15}$/.test(D.ga || '') ? D.ga : '';
    if (px) {
      const f = window.fbq = function () { f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments); };
      if (!window._fbq) window._fbq = f; f.push = f; f.loaded = true; f.version = '2.0'; f.queue = [];
      const sc = document.createElement('script'); sc.async = true; sc.src = 'https://connect.facebook.net/en_US/fbevents.js'; document.head.append(sc);
      window.fbq('init', px); window.fbq('track', 'PageView');
    }
    if (ga) {
      window.dataLayer = window.dataLayer || []; window.gtag = function () { window.dataLayer.push(arguments); };
      const sc = document.createElement('script'); sc.async = true; sc.src = 'https://www.googletagmanager.com/gtag/js?id=' + ga; document.head.append(sc);
      window.gtag('js', new Date()); window.gtag('config', ga);
    }
    return (fbEvent, gaEvent, value) => {
      const v = { value: value / 100, currency: cur };
      try { if (px) window.fbq('track', fbEvent, v); if (ga) window.gtag('event', gaEvent, v); } catch { /* ignorar */ }
    };
  })();

  // ---------- Carrito: cada línea es producto + opciones elegidas ----------
  // cart = { "id#clave": { id, opts: [[índices], ...], label, extra, qty } }
  let cart = {};
  try { cart = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { cart = {}; }
  for (const [k, v] of Object.entries(cart)) {
    if (typeof v === 'number') { delete cart[k]; if (products[k] && v > 0 && !products[k].opts.length) cart[k + '#'] = { id: +k, opts: [], label: '', extra: 0, qty: v }; continue; } // carrito de la versión anterior
    if (!v || !products[v.id] || !(v.qty > 0)) delete cart[k];
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch { /* modo privado */ } };
  const inCart = (id) => Object.values(cart).reduce((a, l) => a + (l.id === +id ? l.qty : 0), 0);
  const roomFor = (id) => { const p = products[id]; return Math.min(99, p.stock === null ? 99 : p.stock) - inCart(id); };
  const count = () => Object.values(cart).reduce((a, l) => a + l.qty, 0);
  const unit = (l) => products[l.id].price + (l.extra || 0);
  const subtotal = () => Object.values(cart).reduce((a, l) => a + unit(l) * l.qty, 0);
  let coupon = null; // { code, discount }
  const svgMinus = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg>';
  const svgPlus = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14M12 5v14"/></svg>';

  function stepper(get, set) {
    const w = el('div', 'qty'), minus = el('button'), plus = el('button'), n = el('b', '', String(get()));
    minus.type = plus.type = 'button'; minus.setAttribute('aria-label', T('Quitar uno')); plus.setAttribute('aria-label', T('Agregar uno'));
    minus.innerHTML = svgMinus; plus.innerHTML = svgPlus;
    minus.onclick = () => set(-1); plus.onclick = () => set(1);
    w.append(minus, n, plus);
    return w;
  }
  function addLine(id, opts, label, extra, qty) {
    const k = id + '#' + opts.map((g) => g.join('.')).join('|'), q = Math.min(qty, roomFor(id));
    if (q <= 0) return false;
    if (cart[k]) cart[k].qty += q; else cart[k] = { id: +id, opts, label, extra, qty: q };
    track('AddToCart', 'add_to_cart', (products[id].price + extra) * q);
    coupon = null; save(); render(); return true;
  }
  function changeLine(k, d) {
    const l = cart[k]; if (!l) return;
    if (d > 0 && roomFor(l.id) <= 0) return;
    l.qty += d; if (l.qty <= 0) delete cart[k];
    coupon = null; save(); render();
  }
  const svgCart = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>';
  const addBtn = (id, cart) => { const b = el('button', 'add'); b.type = 'button'; b.dataset.add = id; b.title = 'Agregar'; b.innerHTML = (cart ? svgCart : svgPlus) + ' Agregar'; return b; };
  function render() {
    // Botón de cada producto: sin opciones muestra el contador; con opciones siempre abre el selector.
    for (const p of Object.values(products)) {
      const box = p.node.querySelector('.ctl');
      if (!box) continue;
      box.textContent = '';
      const n = inCart(p.id);
      if (p.dur) { const b = el('button', 'add'); b.type = 'button'; b.dataset.book = p.id; b.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg> Reservar'; box.append(b); continue; }
      if (!p.opts.length && n) box.append(stepper(() => n, (d) => changeLine(p.id + '#', d)));
      else { box.append(addBtn(p.id, box.classList.contains('mk-ctl'))); if (n) box.append(el('span', 'incart', T('{n} en tu pedido', { n }))); }
    }
    const n = count(), bar = $('cartbar');
    bar.classList.toggle('show', n > 0 && D.accepting === '1');
    $('cartN').textContent = n; $('cartT').textContent = money(subtotal());
    if (!n && $('sheet').classList.contains('show') && $('vDone').hidden) closeSheet();
    $('sheet').classList.toggle('empty', !n && $('vDone').hidden);
    renderSheet();
  }
  const mode = () => (root.querySelector('input[name=mode]:checked') || root.querySelector('input[name=mode]') || {}).value || 'pickup';
  const zoneSel = $('cZone');
  const fee = () => {
    if (mode() !== 'delivery') return 0;
    if (zoneSel) { const o = zoneSel.selectedOptions[0]; return o && o.value !== '' ? +o.dataset.fee : 0; }
    return +D.fee;
  };
  function totals() {
    const sub = subtotal(), disc = coupon ? coupon.discount : 0, f = fee();
    return { sub, disc, fee: f, total: sub - disc + f };
  }
  function renderSheet() {
    const list = $('cartList'); list.textContent = '';
    for (const [k, l] of Object.entries(cart)) {
      const p = products[l.id], row = el('div', 'ci'), nm = el('div', 'nm');
      const th = el(p.img ? 'img' : 'span', 'cth'); if (p.img) { th.src = p.img; th.alt = ''; th.loading = 'lazy'; } row.append(th);
      nm.append(el('b', '', p.name));
      if (l.label) nm.append(el('span', 'opt', l.label));
      nm.append(el('span', 'muted small', money(unit(l) * l.qty)));
      row.append(nm, stepper(() => l.qty, (d) => changeLine(k, d))); list.append(row);
    }
    const t = totals(), sum = $('sum'); sum.textContent = '';
    const line = (a, b, c) => { const d = el('div', c || ''); d.append(el('span', '', a), el('span', '', b)); sum.append(d); };
    line(T('Subtotal'), money(t.sub));
    if (t.disc) line(T('Descuento ({c})', { c: coupon.code }), '-' + money(t.disc));
    if (t.fee) line(T('Domicilio'), money(t.fee));
    line(T('Total'), money(t.total), 't');
    $('couponBox').hidden = D.coupons !== '1';
    $('addrBox').hidden = mode() !== 'delivery';
    if ($('zoneBox')) $('zoneBox').hidden = mode() !== 'delivery';
  }
  if (zoneSel) zoneSel.addEventListener('change', renderSheet);

  // ---------- Selector de opciones (talla, color, adicionales) ----------
  const optSheet = $('optSheet');
  let optState = null;
  function openOptions(id) {
    const p = products[id];
    if (roomFor(id) <= 0) return;
    optState = { id, qty: 1, sel: p.opts.map(() => []) };
    $('optT').textContent = p.name; $('optErr').hidden = true;
    const oi = $('optImg'); if (oi) { oi.hidden = !p.img; if (p.img) oi.src = p.img; }
    const body = $('optBody'); body.textContent = '';
    p.opts.forEach((g, gi) => {
      const box = el('fieldset', 'og');
      const lg = el('legend', '', g.name); lg.append(el('small', '', g.multi ? (g.required ? T(' · elige una o más') : T(' · opcional, puedes elegir varias')) : (g.required ? T(' · elige una') : T(' · opcional'))));
      box.append(lg);
      g.choices.forEach((c, ci) => {
        const lab = el('label', 'oc'), inp = el('input');
        inp.type = g.multi ? 'checkbox' : 'radio'; inp.name = 'og' + gi; inp.value = ci;
        inp.onchange = () => { optState.sel[gi] = [...box.querySelectorAll('input:checked')].map((x) => +x.value); updOpt(); };
        lab.append(inp, el('span', '', c.n));
        if (c.p) lab.append(el('em', '', '+' + money(c.p)));
        box.append(lab);
      });
      body.append(box);
    });
    updOpt();
    optSheet.classList.add('show'); ov.classList.add('show'); document.body.style.overflow = 'hidden';
  }
  function updOpt() {
    const p = products[optState.id];
    const extra = optState.sel.reduce((a, s, gi) => a + s.reduce((b, ci) => b + p.opts[gi].choices[ci].p, 0), 0);
    optState.extra = extra; $('optErr').hidden = true;
    const q = $('optQty'); q.replaceWith(Object.assign(stepper(() => optState.qty, (d) => { optState.qty = Math.max(1, Math.min(roomFor(optState.id), optState.qty + d)); updOpt(); }), { id: 'optQty' }));
    $('optAdd').textContent = T('Agregar') + ' · ' + money((p.price + extra) * optState.qty);
  }
  $('optAdd').onclick = () => {
    const p = products[optState.id], miss = p.opts.findIndex((g, gi) => g.required && !optState.sel[gi].length);
    if (miss >= 0) { $('optErr').textContent = T('Elige {x}.', { x: p.opts[miss].name.toLowerCase() }); $('optErr').hidden = false; return; }
    const label = p.opts.map((g, gi) => optState.sel[gi].length ? g.name + ': ' + optState.sel[gi].map((ci) => g.choices[ci].n).join(', ') : '').filter(Boolean).join(' · ');
    const opts = optState.sel.map((x) => [...x].sort((a, b) => a - b));
    addLine(optState.id, opts, label, optState.extra, optState.qty);
    closeOpt();
  };
  function closeOpt() { optSheet.classList.remove('show'); if (!sheet.classList.contains('show') && !shareSheet.classList.contains('show')) { ov.classList.remove('show'); document.body.style.overflow = ''; } }
  $('closeOpt').onclick = closeOpt;

  // ---------- Hoja del pedido ----------
  const sheet = $('sheet'), ov = $('ov');
  function openSheet() { $('vCart').hidden = false; $('vDone').hidden = true; $('sheetT').textContent = T('Tu pedido'); $('err').hidden = true; sheet.classList.add('show'); ov.classList.add('show'); document.body.style.overflow = 'hidden'; renderSheet(); }
  const shareSheet = $('shareSheet');
  // Computador: el pedido vive en una columna fija a la derecha; en celular, en una hoja que sube desde abajo.
  const wide = window.matchMedia('(min-width:1100px)'), side = document.createElement('div'); side.className = 'sidecol';
  function placeSheet() {
    const on = wide.matches && D.accepting === '1';
    document.body.classList.toggle('sidecart', on);
    if (on && sheet.parentNode !== side) { document.querySelector('.sh-wrap').append(side); side.append(sheet); sheet.setAttribute('role', 'region'); sheet.removeAttribute('aria-modal'); closeSheet(); }
    else if (!on && sheet.parentNode === side) { document.body.append(sheet); sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); }
  }
  function closeSheet() { if (document.body.classList.contains('sidecart')) { $('vCart').hidden = false; $('vDone').hidden = true; $('sheetT').textContent = T('Tu pedido'); sheet.classList.toggle('empty', !count()); } sheet.classList.remove('show'); shareSheet.classList.remove('show'); optSheet.classList.remove('show'); ov.classList.remove('show'); document.body.style.overflow = ''; }
  placeSheet(); wide.addEventListener('change', placeSheet);
  // Pedido en columna (escritorio): al llegar al catálogo la columna se fija bajo la barra superior y siempre queda a la vista
  { const wrap = document.querySelector('.sh-wrap'); let nat = null, pend = false;
    const fixCol = () => { pend = false; const on = document.body.classList.contains('sidecart') && side.parentNode === wrap;
      if (!on) { side.classList.remove('fixed'); nat = null; return; }
      if (!side.classList.contains('fixed')) nat = side.getBoundingClientRect().top - wrap.getBoundingClientRect().top;
      if (nat === null) return; const t = wrap.getBoundingClientRect().top + nat; side.classList.toggle('fixed', t <= 84 || (t < innerHeight * 0.55 && t + sheet.scrollHeight > innerHeight - 10)); };
    const later = () => { if (!pend) { pend = true; requestAnimationFrame(fixCol); } };
    if (window.ResizeObserver) { const ro = new ResizeObserver(later); ro.observe(sheet); const vc = $('vCart'); if (vc) ro.observe(vc); }
    addEventListener('scroll', later, { passive: true }); addEventListener('resize', () => { side.classList.remove('fixed'); nat = null; later(); }); wide.addEventListener('change', later); fixCol(); }

  $('openCart').onclick = openSheet; $('closeCart').onclick = closeSheet; $('closeShare').onclick = closeSheet; ov.onclick = closeSheet; $('doneClose').onclick = closeSheet;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeSheet(); $('zoom').classList.remove('show'); } });
  root.addEventListener('change', (e) => { if (e.target.name === 'mode') { renderSheet(); } });
  try { const n = localStorage.getItem('vt_name'), ph = localStorage.getItem('vt_phone'); if (n) $('cName').value = n; if (ph) $('cPhone').value = ph; } catch { /* sin almacenamiento */ }

  // ---------- Cupón ----------
  const payload = (channel) => ({
    items: Object.values(cart).map((l) => ({ id: l.id, qty: l.qty, opts: l.opts })), zone: zoneSel ? zoneSel.value : '', coupon: coupon ? coupon.code : $('coupon').value.trim(), mode: mode(), channel,
    pay: (root.querySelector('input[name=pay]:checked') || {}).value ?? '', name: $('cName').value.trim(), phone: $('cPhone').value.trim(), address: $('cAddr').value.trim(), note: $('cNote').value.trim(),
  });
  async function post(path, body) {
    const r = await fetch(`/t/${D.slug}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || T('No se pudo completar. Intenta de nuevo.'));
    return j;
  }
  $('applyCoupon').onclick = async () => {
    const code = $('coupon').value.trim().toUpperCase(), msg = $('couponMsg');
    if (!code) return;
    msg.style.color = ''; msg.textContent = 'Revisando…';
    try { coupon = null; const j = await post('cupon', { ...payload('whatsapp'), coupon: code }); coupon = { code, discount: j.discount_cents }; msg.style.color = 'var(--ok)'; msg.textContent = T('¡Cupón aplicado!'); renderSheet(); }
    catch (e) { msg.style.color = 'var(--bad)'; msg.textContent = e.message; }
  };

  // ---------- Enviar ----------
  async function send(channel, btn) {
    const err = $('err'); err.hidden = true;
    if (payload(channel).name.length < 2) { err.textContent = T('Escribe tu nombre.'); err.hidden = false; $('cName').focus(); return; }
    if (mode() === 'delivery' && zoneSel && zoneSel.value === '') { err.textContent = T('Elige tu zona de entrega.'); err.hidden = false; zoneSel.focus(); return; }
    if (mode() === 'delivery' && $('cAddr').value.trim().length < 5) { err.textContent = T('Escribe la dirección de entrega.'); err.hidden = false; $('cAddr').focus(); return; }
    const t = totals();
    if (+D.min && t.sub - t.disc < +D.min) { err.textContent = T('El pedido mínimo es {m}.', { m: money(+D.min) }); err.hidden = false; return; }
    btn.disabled = true;
    try {
      const j = await post(channel === 'pay' ? 'pagar' : 'pedido', payload(channel));
      track(channel === 'pay' ? 'InitiateCheckout' : 'Lead', channel === 'pay' ? 'begin_checkout' : 'generate_lead', t.total);
      if (channel === 'pay') { cart = {}; coupon = null; save(); window.location.href = j.url; return; }
      try { localStorage.setItem('vt_name', $('cName').value.trim()); localStorage.setItem('vt_phone', $('cPhone').value.trim()); } catch { /* ignorar */ }
      $('vCart').hidden = true; $('vDone').hidden = false; $('sheetT').textContent = T('Pedido enviado');
      cart = {}; coupon = null; save(); render();
      $('doneTitle').textContent = (TXT.done_title || '¡Pedido {codigo} listo!').replace('{codigo}', j.code);
      const link = $('doneLink'); link.href = j.url; link.textContent = channel === 'messenger' ? 'Abrir Messenger' : (TXT.open_wa || 'Abrir WhatsApp');
      link.className = 'btn btn-block btn-lg ' + (channel === 'messenger' ? '' : 'btn-wa');
      const lines = j.pay_method ? [j.pay_method.text] : (j.payment_info || '').split('\n').map((l) => l.trim()).filter(Boolean);
      const pay = $('donePay'); pay.textContent = ''; pay.hidden = !lines.length;
      if (lines.length) {
        pay.append(el('b', '', j.pay_method ? T('Pagarás con {m}', { m: j.pay_method.label }) : T('Cómo pagar')));
        lines.forEach((l) => {
          const row = el('div', 'payl'), txt = el('span', '', l), num = (l.match(/\d[\d\s.-]{5,}\d/) || [''])[0].replace(/[\s.-]/g, '');
          row.append(txt);
          if (num) { const b = el('button', 'btn btn-sm', 'Copiar'); b.type = 'button'; b.onclick = () => navigator.clipboard.writeText(num).then(() => { b.textContent = T('¡Copiado!'); }).catch(() => {}); row.append(b); }
          pay.append(row);
        });
      }
      const dt = $('doneTrack'); if (dt && j.track) { dt.href = j.track; dt.hidden = false; try { localStorage.setItem('vt_last_' + D.slug, j.track); } catch { /* ignorar */ } }
      const cp = $('doneCopy'); cp.hidden = channel !== 'messenger';
      if (channel === 'messenger') {
        $('doneMsg').textContent = T('En Messenger pega el mensaje del pedido (ya lo copiamos).');
        cp.onclick = () => navigator.clipboard.writeText(j.text).then(() => { cp.textContent = T('¡Copiado!'); });
        try { await navigator.clipboard.writeText(j.text); } catch { /* el botón de copiar queda disponible */ }
      } else $('doneMsg').textContent = TXT.done_msg || 'Se abrirá tu chat con el pedido ya escrito. Solo toca enviar.';
      window.location.href = j.url;
    } catch (e) { err.textContent = e.message; err.hidden = false; }
    finally { btn.disabled = false; }
  };
  const wa = $('sendWa'), ms = $('sendMs'), pn = $('payNow');
  if (pn) pn.onclick = () => send('pay', pn);
  if (wa) wa.onclick = () => send('whatsapp', wa);
  if (ms) ms.onclick = () => send('messenger', ms);

  // ---------- Agregar, búsqueda, categorías ----------
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-add]'); if (!b) return; const p = products[b.dataset.add]; if (p.opts.length) openOptions(p.id); else addLine(p.id, [], '', 0, 1); });
  const q = $('q'), none = $('none');
  function filter() {
    const term = (q ? q.value : '').trim().toLowerCase(), cat = (document.querySelector('#cats .on') || {}).dataset?.cat || '';
    let shown = 0;
    document.querySelectorAll('.grp').forEach((g) => {
      let any = 0;
      g.querySelectorAll('.item').forEach((i) => { const ok = (!term || i.dataset.search.includes(term)) && (!cat || g.dataset.cat === cat); i.hidden = !ok; if (ok) any++; });
      g.hidden = !any; shown += any;
    });
    if (none) none.hidden = shown > 0;
  }
  if (q) q.addEventListener('input', filter);
  const cats = $('cats');
  if (cats) cats.addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (!b) return; cats.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b)); filter(); });

  // ---------- Información, compartir, zoom ----------
  const info = $('info'), ib = $('infoBtn');
  // Pop-up de información: descripción completa, horario, dirección, pagos…
  const im = $('infoModal'), ix = $('infoX');
  const closeInfo = () => { im.hidden = true; document.body.classList.remove('noscroll'); ib.focus(); };
  if (ib && im) {
    ib.onclick = () => { im.hidden = false; document.body.classList.add('noscroll'); ix.focus(); };
    ix.onclick = closeInfo; im.addEventListener('click', (e) => { if (e.target === im) closeInfo(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !im.hidden) closeInfo(); });
  }
  // Las tarjetas de categoría filtran el catálogo
  document.querySelectorAll('[data-go-cat]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); const chip = cats && cats.querySelector('[data-cat="' + a.dataset.goCat + '"]'); if (chip) chip.click(); const t = $('catalog'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  function openShare(url, title) {
    const text = encodeURIComponent(T('{t} — mira mi catálogo y haz tu pedido: {u}', { t: title, u: url })), u = encodeURIComponent(url);
    const box = $('shr'); box.textContent = '';
    const link = (label, href, icon) => { const a = el('a', '', label); a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.prepend(icon()); box.append(a); };
    const svg = (d) => () => { const n = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); n.setAttribute('class', 'i'); n.setAttribute('width', 20); n.setAttribute('height', 20); n.setAttribute('viewBox', '0 0 24 24'); n.setAttribute('fill', 'none'); n.setAttribute('stroke', 'currentColor'); n.setAttribute('stroke-width', '1.8'); n.setAttribute('stroke-linecap', 'round'); n.setAttribute('stroke-linejoin', 'round'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); n.append(p); return n; };
    const chat = svg('M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.4A8.4 8.4 0 1 1 21 11.5z'), arrow = svg('M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7');
    link('WhatsApp', 'https://wa.me/?text=' + text, chat);
    link('Facebook', 'https://www.facebook.com/sharer/sharer.php?u=' + u, arrow);
    link('Telegram', 'https://t.me/share/url?url=' + u + '&text=' + encodeURIComponent(title), arrow);
    link('X (Twitter)', 'https://twitter.com/intent/tweet?url=' + u + '&text=' + encodeURIComponent(title), arrow);
    const cp = el('button', '', 'Copiar enlace'); cp.type = 'button'; cp.prepend(svg('M9 9h13v13H9zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1')());
    cp.onclick = () => navigator.clipboard.writeText(url).then(() => { cp.lastChild.textContent = T('¡Enlace copiado!'); }).catch(() => window.prompt(T('Copia el enlace:'), url));
    box.append(cp);
    if (navigator.share) { const n = el('button', '', T('Más opciones (Instagram, otras apps)')); n.type = 'button'; n.prepend(svg('M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13')()); n.onclick = () => navigator.share({ title, url }).catch(() => {}); box.append(n); }
    $('shareT').textContent = title; shareSheet.classList.add('show'); ov.classList.add('show');
  }
  $('shareBtn').onclick = function () { openShare(this.dataset.url, this.dataset.title); };
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-share]'); if (!b) return; const p = products[b.dataset.share]; openShare(location.origin + '/t/' + D.slug + '?p=' + p.id, p.name + ' · ' + D.name); });
  // ---------- Reservar una cita (servicios con duración) ----------
  const bk = $('bkSheet');
  if (bk) {
    let cur = null, pick = null, staff = '', team = []; // staff: id del profesional elegido ('' = cualquiera)
    const q = (extra) => `/t/${D.slug}/agenda?${cur.id ? 'p=' + cur.id + '&' : ''}${staff ? 'staff=' + staff + '&' : ''}${extra || ''}`;
    const showBk = () => { bk.classList.add('show'); ov.classList.add('show'); document.body.style.overflow = 'hidden'; };
    const hideBk = () => { bk.classList.remove('show'); if (!sheet.classList.contains('show') && !shareSheet.classList.contains('show')) { ov.classList.remove('show'); document.body.style.overflow = ''; } };
    $('closeBk').onclick = hideBk; ov.addEventListener('click', hideBk);
    const step = (two) => { $('bkPick').hidden = true; $('bkStep1').hidden = two; $('bkStep2').hidden = !two; };
    async function loadSlots(day, btn) {
      $('bkDays').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === btn));
      const box = $('bkSlots'); box.textContent = ''; box.append(el('p', 'small muted', T('Cargando…')));
      try {
        const j = await (await fetch(q(`d=${day}`), { cache: 'no-store' })).json(); box.textContent = '';
        if (!j.slots || !j.slots.length) { box.append(el('p', 'small muted', T('No quedan horarios este día. Prueba otro.'))); return; }
        j.slots.forEach((s) => { const b = el('button', 'chip', s.t); b.type = 'button'; b.onclick = () => { pick = { day, start: s.m, t: s.t, dl: btn.dataset.full }; $('bkSum').textContent = `${cur.name} · ${pick.dl}, ${pick.t}${staff ? ' · ' + (team.find((x) => String(x.id) === staff) || {}).name : ''}`; $('bkErr').hidden = true; renderDep(); step(true); }; box.append(b); });
      } catch { box.textContent = ''; box.append(el('p', 'small muted', T('No pudimos cargar los horarios. Intenta de nuevo.'))); }
    }
    let dep = null; // seña que pide el negocio para este servicio (monto, medios de pago y política)
    function renderDep() {
      const box = $('bkDep'), pay = $('bkPay'), send = $('bkSend'); pay.textContent = '';
      if (!dep) { box.hidden = true; pay.hidden = true; send.hidden = false; return; }
      $('bkDepAmt').textContent = dep.label; $('bkDepPolicy').textContent = dep.policy || ''; $('bkDepPolicy').hidden = !dep.policy;
      box.hidden = false; send.hidden = true; pay.hidden = false;
      dep.providers.forEach((p) => { const b = el('button', 'btn btn-p btn-block btn-lg', T('Pagar seña con {p}', { p: p === 'mp' ? 'Mercado Pago' : 'PayPal' })); b.type = 'button'; b.onclick = () => submitBk(p, b); pay.append(b); });
    }
    function renderStaff() { // "Con quién": solo si hay 2 o más profesionales que hagan este servicio
      const wrap = $('bkStaffWrap'), box = $('bkStaff'); box.textContent = ''; wrap.hidden = team.length < 2; if (team.length < 2) return;
      [{ id: '', name: T('Cualquiera') }, ...team].forEach((x) => { const b = el('button', 'chip' + (String(x.id) === staff ? ' on' : ''), x.name); b.type = 'button'; b.onclick = () => { staff = String(x.id); renderStaff(); loadDays(); }; box.append(b); });
    }
    async function loadDays() {
      const days = $('bkDays'); days.textContent = ''; $('bkSlots').textContent = '';
      try {
        const j = await (await fetch(q(), { cache: 'no-store' })).json();
        dep = j.dep || null; if (!team.length) { team = j.team || []; renderStaff(); }
        if (!j.days || !j.days.length) { days.append(el('p', 'small muted', T('No hay días disponibles por ahora.'))); return; }
        let first = null;
        j.days.forEach((d) => { const b = el('button', 'bkday'); b.type = 'button'; b.dataset.full = `${d.wd} ${d.dm}`; b.disabled = !d.free; b.append(el('small', '', d.wd), el('b', '', d.dm)); b.onclick = () => loadSlots(d.day, b); days.append(b); if (!first && d.free) first = [d.day, b]; });
        if (first) loadSlots(first[0], first[1]); else $('bkSlots').append(el('p', 'small muted', T('No quedan horarios en los próximos días.')));
      } catch { days.append(el('p', 'small muted', 'No pudimos cargar la agenda.')); }
    }
    async function openBk(id) {
      dep = null; staff = ''; team = []; $('bkStaffWrap').hidden = true; cur = id ? products[id] : { id: null, name: T('Cita'), price: 0 }; pick = null; $('bkT').textContent = id ? T('Reservar · {s}', { s: cur.name }) : T('Agendar cita'); step(false); // sin id: "Cita" genérica del negocio
      showBk();
      await loadDays();
    }
    root.addEventListener('click', (e) => { const b = e.target.closest('[data-book]'); if (b) openBk(b.dataset.book); });
    // Chip "Agendar cita" de la cabecera: un servicio reservable abre directo; varios, selector dentro del mismo panel.
    const bkOpen = $('bkOpen');
    if (bkOpen) bkOpen.onclick = () => {
      const l = [...document.querySelectorAll('.item[data-dur]')].map((n) => products[n.dataset.id]).filter((p) => p && p.dur > 0);
      if (!l.length) return openBk(null); // sin servicios con duración: calendario directo de la "Cita" del negocio
      if (l.length === 1) return openBk(l[0].id);
      const box = $('bkPick'); box.textContent = '';
      l.forEach((p) => { const b = el('button', 'btn btn-g btn-block mt', `${p.name} · ${p.dur >= 60 ? String(p.dur / 60).replace('.', ',') + ' h' : p.dur + ' min'}`); b.type = 'button'; b.onclick = () => openBk(p.id); box.append(b); });
      $('bkT').textContent = T('Reservar · elige el servicio'); $('bkStep1').hidden = true; $('bkStep2').hidden = true; box.hidden = false;
      showBk();
    };
    $('bkBack').onclick = () => step(false);
    try { const n = localStorage.getItem('vt_name'), ph = localStorage.getItem('vt_phone'), em = localStorage.getItem('vt_email'); if (n) $('bkName').value = n; if (ph) $('bkPhone').value = ph; if (em) $('bkEmail').value = em; } catch { /* sin almacenamiento */ }
    async function submitBk(provider, btn) {
      const err = $('bkErr'); btn = btn || $('bkSend'); err.hidden = true; btn.disabled = true;
      try {
        const r = await fetch(`/t/${D.slug}/reservar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ product: cur.id, day: pick.day, start: pick.start, name: $('bkName').value.trim(), phone: $('bkPhone').value.trim(), email: $('bkEmail').value.trim(), note: $('bkNote').value.trim(), staff: staff || undefined, pay: provider || undefined }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) { err.textContent = j.error || T('No se pudo reservar.'); err.hidden = false; if (r.status === 409) { step(false); openBk(cur.id); } return; }
        try { localStorage.setItem('vt_name', $('bkName').value.trim()); localStorage.setItem('vt_phone', $('bkPhone').value.trim()); localStorage.setItem('vt_email', $('bkEmail').value.trim()); } catch { /* ignorar */ }
        track('Schedule', 'generate_lead', cur.price);
        if (j.pay_url) { window.location.href = j.pay_url; return; } // con seña: se va a pagar y la cita se confirma al acreditarse
        $('bkSum').textContent = T('¡Listo! Reserva {c} · {w}. Envíala por WhatsApp para confirmarla.', { c: j.code, w: j.when }).replace('m.. ', 'm. ');
        window.location.href = j.manage || j.url; // la página de la cita: calendario, cambiar o cancelar y botón de WhatsApp
      } catch { err.textContent = T('Sin conexión. Intenta de nuevo.'); err.hidden = false; } finally { btn.disabled = false; }
    }
    $('bkSend').onclick = () => submitBk();
  }

  // Fotos: al tocarla se abre en grande; si tiene varias, se pasan con las flechas o deslizando.
  const zoom = $('zoom'), zimg = zoom.querySelector('img');
  let zl = [], zi = 0;
  const zshow = () => { zimg.src = '/m/' + zl[zi]; const many = zl.length > 1; $('zoomP').hidden = $('zoomN').hidden = !many; $('zoomC').textContent = many ? (zi + 1) + ' / ' + zl.length : ''; };
  const zmove = (d) => { if (zl.length > 1) { zi = (zi + d + zl.length) % zl.length; zshow(); } };
  root.addEventListener('click', (e) => {
    const z = e.target.closest('[data-zoom]'); if (!z) return;
    const p = products[z.dataset.zoom]; zl = p.gal || [z.getAttribute('src').replace('/m/', '').split('?')[0]]; zi = 0; zshow(); zoom.classList.add('show');
  });
  $('zoomP').onclick = (e) => { e.stopPropagation(); zmove(-1); }; $('zoomN').onclick = (e) => { e.stopPropagation(); zmove(1); };
  zimg.onclick = (e) => { e.stopPropagation(); zmove(1); };
  let tx0 = null;
  zoom.addEventListener('touchstart', (e) => { tx0 = e.touches[0].clientX; }, { passive: true });
  zoom.addEventListener('touchend', (e) => { if (tx0 === null) return; const dx = e.changedTouches[0].clientX - tx0; if (Math.abs(dx) > 40) zmove(dx < 0 ? 1 : -1); tx0 = null; });
  document.addEventListener('keydown', (e) => { if (!zoom.classList.contains('show')) return; if (e.key === 'ArrowRight') zmove(1); if (e.key === 'ArrowLeft') zmove(-1); });
  zoom.onclick = () => zoom.classList.remove('show');

  render();
  if (D.focus !== '0') { const n = $('p' + D.focus); if (n) { n.classList.add('hl'); setTimeout(() => n.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150); } }
})();
