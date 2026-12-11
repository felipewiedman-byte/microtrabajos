// Tu asistente de hoy: muestra el mensaje del día y lo lee en voz alta con la voz del navegador (sin servidores ni costo).
(function () {
  var card = document.getElementById('vozCard');
  if (!card) return;
  var synth = window.speechSynthesis;
  var box = document.getElementById('vozText'), btn = document.getElementById('vozPlay'), chk = document.getElementById('vozAuto');
  var KEY = 'nx_voz', DAY = 'nx_voz_dia';
  var today = new Date().toISOString().slice(0, 10), cache = null;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') { btn.hidden = true; document.getElementById('vozAutoRow').hidden = true; }

  function load() {
    if (cache) return Promise.resolve(cache);
    return fetch('/api/asistente/hoy', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) {
      cache = d; return d;
    });
  }
  function speak(t) {
    if (!synth || !t) return;
    synth.cancel();
    var u = new SpeechSynthesisUtterance(t); u.lang = 'es-CO'; u.rate = 0.97;
    var v = (synth.getVoices() || []).filter(function (x) { return /^es/i.test(x.lang); });
    if (v.length) u.voice = v.filter(function (x) { return /es-(CO|MX|US|419)/i.test(x.lang); })[0] || v[0];
    btn.textContent = 'Detener';
    u.onend = u.onerror = function () { btn.textContent = 'Escuchar'; };
    synth.speak(u);
  }
  load().then(function (d) {
    if (!d.text || !d.text.length) { card.hidden = true; return; }
    card.hidden = false;
    box.textContent = '';
    d.text.slice(0, 6).forEach(function (l) { var p = document.createElement('p'); p.textContent = l; box.appendChild(p); });
  }).catch(function () {});

  btn.addEventListener('click', function () {
    if (synth && synth.speaking) { synth.cancel(); btn.textContent = 'Escuchar'; return; }
    load().then(function (d) { speak(d.spoken); });
  });
  chk.checked = localStorage.getItem(KEY) === '1';
  chk.addEventListener('change', function () { localStorage.setItem(KEY, chk.checked ? '1' : '0'); });
  // Los navegadores solo dejan hablar tras un toque del usuario: se lee una vez al día, en el primer toque.
  if (chk.checked && localStorage.getItem(DAY) !== today) {
    var go = function () {
      document.removeEventListener('pointerdown', go); document.removeEventListener('keydown', go);
      localStorage.setItem(DAY, today); load().then(function (d) { speak(d.spoken); });
    };
    document.addEventListener('pointerdown', go); document.addEventListener('keydown', go);
  }
})();
