/* Calculadoras de referencia (Colombia). Funciones puras: se usan en el navegador y en las pruebas. Sin librerías. */
(function (root) {
  'use strict';
  var r2 = function (n) { return Math.round(n * 100) / 100; };
  var num = function (v) { if (!/\d/.test(String(v))) return NaN; var n = Number(String(v).replace(/[^\d.,-]/g, '').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')); return isFinite(n) ? n : NaN; };

  // Cuota fija de un crédito (sistema francés). tasa: efectiva anual en % (E.A.) o mensual si tipo = 'm'.
  function credito(monto, tasa, meses, tipo) {
    if (!(monto > 0) || !(meses >= 1) || meses > 600 || !(tasa >= 0) || tasa > 300) return null;
    var i = tipo === 'm' ? tasa / 100 : Math.pow(1 + tasa / 100, 1 / 12) - 1;
    var cuota = i === 0 ? monto / meses : monto * i / (1 - Math.pow(1 + i, -meses));
    var c = r2(cuota);
    return { cuota: c, total: r2(c * meses), intereses: r2(c * meses - monto), mensual: i * 100 };
  }

  // Ahorro con aporte mensual y tasa efectiva anual: saldo, aportado y rendimiento.
  function ahorro(inicial, aporte, tasaEA, meses) {
    if (!(inicial >= 0) || !(aporte >= 0) || !(tasaEA >= 0) || tasaEA > 300 || !(meses >= 1) || meses > 600 || inicial + aporte === 0) return null;
    var i = Math.pow(1 + tasaEA / 100, 1 / 12) - 1, s = inicial;
    for (var m = 0; m < meses; m++) s = s * (1 + i) + aporte;
    var puesto = inicial + aporte * meses;
    return { saldo: r2(s), aportado: r2(puesto), rendimiento: r2(s - puesto) };
  }

  // IVA: 'sumar' (el valor no lo incluye) o 'quitar' (el valor ya lo incluye).
  function iva(valor, pct, modo) {
    if (!(valor >= 0) || !(pct >= 0) || pct > 100) return null;
    if (modo === 'quitar') { var base = valor / (1 + pct / 100); return { base: r2(base), iva: r2(valor - base), total: r2(valor) }; }
    return { base: r2(valor), iva: r2(valor * pct / 100), total: r2(valor * (1 + pct / 100)) };
  }

  // Prima de servicios: salario (con auxilio de transporte si aplica) x días del semestre / 360.
  function prima(salario, dias) {
    if (!(salario > 0) || !(dias >= 1) || dias > 181) return null;
    return { prima: r2(salario * dias / 360) };
  }

  // Cesantías = salario x días / 360. Intereses = cesantías x días x 12% / 360.
  function cesantias(salario, dias) {
    if (!(salario > 0) || !(dias >= 1) || dias > 366) return null;
    var c = salario * dias / 360, i = c * dias * 0.12 / 360;
    return { cesantias: r2(c), intereses: r2(i), total: r2(c + i) };
  }

  var api = { num: num, credito: credito, ahorro: ahorro, iva: iva, prima: prima, cesantias: cesantias };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  var money = function (n) { return '$' + Math.round(n).toLocaleString('es-CO'); };
  var forms = document.querySelectorAll('form[data-calc]');
  Array.prototype.forEach.call(forms, function (f) {
    var out = f.querySelector('.out');
    var run = function (e) {
      if (e) e.preventDefault();
      var v = function (n) { var el = f.elements[n]; return el ? (el.type === 'radio' ? (f.querySelector('[name=' + n + ']:checked') || {}).value : num(el.value)) : NaN; };
      var k = f.getAttribute('data-calc'), r, h;
      if (k === 'credito') { r = credito(v('monto'), v('tasa'), v('meses'), f.elements.tipo.value); h = r && '<b>' + money(r.cuota) + '</b> por mes<span>Total a pagar ' + money(r.total) + ' · intereses ' + money(r.intereses) + '</span>'; }
      if (k === 'ahorro') { r = ahorro(v('inicial') || 0, v('aporte') || 0, v('tasa'), v('meses')); h = r && '<b>' + money(r.saldo) + '</b> al final<span>Pones ' + money(r.aportado) + ' · ganas ' + money(r.rendimiento) + '</span>'; }
      if (k === 'iva') { r = iva(v('valor'), v('pct'), f.elements.modo.value); h = r && '<b>' + money(r.total) + '</b> total<span>Base ' + money(r.base) + ' · IVA ' + money(r.iva) + '</span>'; }
      if (k === 'prima') { r = prima(v('salario'), v('dias')); h = r && '<b>' + money(r.prima) + '</b> de prima<span>Salario x días / 360</span>'; }
      if (k === 'cesantias') { r = cesantias(v('salario'), v('dias')); h = r && '<b>' + money(r.cesantias) + '</b> de cesantías<span>Intereses ' + money(r.intereses) + ' · total ' + money(r.total) + '</span>'; }
      out.innerHTML = h || 'Revisa los valores: deben ser números positivos.';
      out.className = 'out ' + (h ? 'ok' : 'bad');
    };
    f.addEventListener('submit', run);
    f.addEventListener('input', function () { if (out.className.indexOf('ok') > -1 || out.className.indexOf('bad') > -1) run(); });
  });
})(this);
