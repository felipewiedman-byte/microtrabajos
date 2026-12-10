/* Fórmulas de la hoja: SUM, AVERAGE, MIN, MAX, COUNT, ROUND y + - * / ^ ( ). Sin eval. Sirve en el navegador y en Node (pruebas). */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.EsCalc = f(); })(this, function () {
  var colN = function (s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + s.charCodeAt(i) - 64; return n - 1; };
  var colL = function (n) { var s = ''; n++; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  var FN = {
    SUM: function (a) { return a.reduce(function (s, x) { return s + x; }, 0); },
    AVERAGE: function (a) { if (!a.length) throw new Error('#DIV/0'); return FN.SUM(a) / a.length; },
    MIN: function (a) { return a.length ? Math.min.apply(null, a) : 0; },
    MAX: function (a) { return a.length ? Math.max.apply(null, a) : 0; },
    COUNT: function (a) { return a.length; }
  };
  function tokenize(src) {
    var t = [], re = /\s*(?:(\d+(?:[.,]\d+)?)|([A-Za-z]+\d+:[A-Za-z]+\d+)|([A-Za-z]+\d+)|([A-Za-z]+)|([-+*\/^(),;:]))/y, m, i = 0;
    while (i < src.length) {
      re.lastIndex = i; m = re.exec(src);
      if (!m) { if (/^\s*$/.test(src.slice(i))) break; throw new Error('#ERR'); }
      i = re.lastIndex;
      if (m[1] !== undefined) t.push({ k: 'n', v: parseFloat(m[1].replace(',', '.')) });
      else if (m[2]) t.push({ k: 'r', v: m[2].toUpperCase() });
      else if (m[3]) t.push({ k: 'c', v: m[3].toUpperCase() });
      else if (m[4]) t.push({ k: 'f', v: m[4].toUpperCase() });
      else t.push({ k: 'o', v: m[5] === ';' ? ',' : m[5] });
    }
    return t;
  }
  // cells: matriz de textos crudos. Devuelve un número, o un texto ('#ERR', '#DIV/0', '#CICLO').
  function evaluate(cells, r, c) {
    var cache = {}, stack = {};
    function raw(rr, cc) { var row = cells[rr]; return row && row[cc] != null ? String(row[cc]) : ''; }
    function val(rr, cc) {
      var key = rr + ',' + cc; if (key in cache) return cache[key];
      if (stack[key]) throw new Error('#CICLO');
      var s = raw(rr, cc).trim(), out;
      if (s.charAt(0) === '=') { stack[key] = 1; try { out = run(s.slice(1)); } finally { delete stack[key]; } }
      else if (s !== '' && /^-?\d+(?:[.,]\d+)?$/.test(s)) out = parseFloat(s.replace(',', '.'));
      else out = s === '' ? null : s;
      cache[key] = out; return out;
    }
    function num(rr, cc) { var v = val(rr, cc); return v === null ? 0 : (typeof v === 'number' ? v : (function () { throw new Error('#ERR'); })()); }
    function cellPos(ref) { var m = /^([A-Z]+)(\d+)$/.exec(ref); return [parseInt(m[2], 10) - 1, colN(m[1])]; }
    function range(ref) {
      var p = ref.split(':'), a = cellPos(p[0]), b = cellPos(p[1]), out = [];
      var r1 = Math.min(a[0], b[0]), r2 = Math.max(a[0], b[0]), c1 = Math.min(a[1], b[1]), c2 = Math.max(a[1], b[1]);
      if ((r2 - r1 + 1) * (c2 - c1 + 1) > 6000) throw new Error('#ERR');
      for (var i = r1; i <= r2; i++) for (var j = c1; j <= c2; j++) { var v = val(i, j); if (typeof v === 'number') out.push(v); }
      return out;
    }
    function run(src) {
      var t = tokenize(src), p = 0;
      var peek = function () { return t[p]; }, isOp = function (v) { return t[p] && t[p].k === 'o' && t[p].v === v; };
      function expr() { var v = term(); while (isOp('+') || isOp('-')) { var o = t[p++].v, w = term(); v = o === '+' ? v + w : v - w; } return v; }
      function term() { var v = power(); while (isOp('*') || isOp('/')) { var o = t[p++].v, w = power(); if (o === '/') { if (w === 0) throw new Error('#DIV/0'); v = v / w; } else v = v * w; } return v; }
      function power() { var v = unary(); if (isOp('^')) { p++; v = Math.pow(v, power()); } return v; }
      function unary() { if (isOp('-')) { p++; return -unary(); } if (isOp('+')) { p++; return unary(); } return atom(); }
      function atom() {
        var k = peek(); if (!k) throw new Error('#ERR'); p++;
        if (k.k === 'n') return k.v;
        if (k.k === 'c') { var q = cellPos(k.v); return num(q[0], q[1]); }
        if (k.k === 'o' && k.v === '(') { var v = expr(); if (!isOp(')')) throw new Error('#ERR'); p++; return v; }
        if (k.k === 'f') {
          if (!isOp('(')) throw new Error('#ERR'); p++;
          var args = [];
          if (!isOp(')')) for (;;) {
            var a = peek(); if (!a) throw new Error('#ERR');
            if (a.k === 'r') { p++; args = args.concat(range(a.v)); } else args.push(expr());
            if (isOp(',')) { p++; continue; } break;
          }
          if (!isOp(')')) throw new Error('#ERR'); p++;
          if (k.v === 'ROUND') { var d = args.length > 1 ? args[1] : 0, m = Math.pow(10, d); return Math.round(args[0] * m) / m; }
          if (!FN[k.v]) throw new Error('#ERR'); return FN[k.v](args);
        }
        throw new Error('#ERR');
      }
      var res = expr(); if (p < t.length) throw new Error('#ERR');
      if (!isFinite(res)) throw new Error('#ERR');
      return Math.round(res * 1e10) / 1e10;
    }
    try { return val(r, c); } catch (e) { return /^#/.test(e.message) ? e.message : '#ERR'; }
  }
  return { evaluate: evaluate, colL: colL, colN: colN };
});
