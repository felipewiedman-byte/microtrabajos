'use strict';
// Importar el extracto del banco (CSV): lee el archivo, detecta columnas (fecha, descripción, valor o débito/crédito),
// propone tipo y categoría, y marca los movimientos que ya existen. Lógica pura (sin base de datos): se prueba sola.
const { norm } = require('./health');
const quick = require('./quick');

const MAX_BYTES = 400 * 1024, MAX_ROWS = 1000;

// CSV con comillas ("a;b"), saltos de línea dentro de comillas y separador , ; tab o |.
function parseCsv(text) {
  let t = String(text || '').replace(/^﻿/, '');
  const first = t.split(/\r?\n/).slice(0, 20).join('\n');
  const count = (c) => { let n = 0, q = false; for (const ch of first) { if (ch === '"') q = !q; else if (!q && ch === c) n++; } return n; };
  const delim = [';', ',', '\t', '|'].map((d) => [d, count(d)]).sort((a, b) => b[1] - a[1])[0];
  const D = delim && delim[1] > 0 ? delim[0] : ',';
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === D) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some((c) => c.trim() !== '')) rows.push(row); row = []; if (rows.length > MAX_ROWS + 60) break; }
    else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); if (row.some((c) => c.trim() !== '')) rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim()));
}

// dd/mm/yyyy (Colombia), dd-mm-yy, yyyy-mm-dd, yyyy/mm/dd. Devuelve 'YYYY-MM-DD' o null.
function parseDate(v) {
  const s = String(v || '').trim().slice(0, 30); let y, m, d, x;
  if ((x = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s))) { y = +x[1]; m = +x[2]; d = +x[3]; }
  else if ((x = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/.exec(s))) { d = +x[1]; m = +x[2]; y = +x[3]; if (y < 100) y += 2000; }
  else return null;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const dt = new Date(iso + 'T00:00:00Z');
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d ? iso : null;
}

// "$ 1.250.000,50", "-45.000", "(45.000)", "45.000-", "1,250,000.00". Devuelve número con signo o NaN.
function parseSigned(v) {
  const raw = String(v == null ? '' : v).trim();
  if (!/\d/.test(raw)) return NaN;
  const neg = /^\(.*\)$/.test(raw) || /^[^\d]*-/.test(raw) || /-\s*$/.test(raw);
  let s = raw.replace(/[^\d.,]/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  else if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
  else if (/^\d+\.\d{3}$/.test(s)) s = s.replace('.', '');
  else s = s.replace(/,/g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? (neg ? -n : n) : NaN;
}

const H = {
  date: /^(fecha|date|dia)\b|fecha (de )?(la )?(transac|movim|oper|contab)/,
  desc: /descrip|detalle|concepto|referencia|movimiento|transaccion|description|beneficiario|comercio|establecimiento|nombre/,
  amount: /^(valor|monto|importe|amount|total|saldo movimiento)\b|^valor (de la )?(transaccion|movimiento)/,
  debit: /debit|cargo|retiro|egreso|salida|gasto|pago/,
  credit: /credit|abono|deposito|entrada|ingreso|consignacion/,
  kind: /^(tipo|naturaleza|clase)\b/,
  balance: /saldo/,
};

// Busca la fila de títulos (puede haber líneas de presentación del banco antes) y asigna columnas.
function detectColumns(rows) {
  for (let i = 0; i < Math.min(rows.length, 25); i++) {
    const h = rows[i].map((c) => norm(c));
    const col = {};
    h.forEach((c, k) => {
      if (col.date === undefined && H.date.test(c)) col.date = k;
      else if (col.debit === undefined && H.debit.test(c) && !H.balance.test(c)) col.debit = k;
      else if (col.credit === undefined && H.credit.test(c) && !H.balance.test(c)) col.credit = k;
      else if (col.amount === undefined && H.amount.test(c) && !H.balance.test(c)) col.amount = k;
      else if (col.kind === undefined && H.kind.test(c)) col.kind = k;
      else if (col.desc === undefined && H.desc.test(c)) col.desc = k;
    });
    if (col.date !== undefined && (col.amount !== undefined || col.debit !== undefined || col.credit !== undefined)) {
      if (col.desc === undefined) col.desc = h.findIndex((c, k) => ![col.date, col.amount, col.debit, col.credit, col.kind].includes(k) && c && !H.balance.test(c));
      return { header: i, col };
    }
  }
  // Sin títulos: la primera columna con fechas y la primera con montos.
  const sample = rows.slice(0, 10); if (!sample.length) return null;
  const n = Math.max(...sample.map((r) => r.length)); let date = -1, amount = -1, desc = -1;
  for (let k = 0; k < n; k++) {
    const vals = sample.map((r) => r[k]).filter((x) => x !== undefined && x !== '');
    if (!vals.length) continue;
    if (date < 0 && vals.every((x) => parseDate(x))) date = k;
    else if (amount < 0 && vals.every((x) => !Number.isNaN(parseSigned(x)) && /^[\s$()+-]*[\d.,]+[\s)-]*$/.test(x))) amount = k;
    else if (desc < 0 && vals.some((x) => /[A-Za-zÁÉÍÓÚáéíóúñÑ]{3}/.test(x))) desc = k;
  }
  return date >= 0 && amount >= 0 ? { header: -1, col: { date, amount, desc } } : null;
}

/** parse(texto, hoy) -> { ok, rows:[{line,date,type,amount,description,category}], skipped, notes } | { ok:false, error } */
function parse(text, today) {
  if (Buffer.byteLength(String(text || ''), 'utf8') > MAX_BYTES) return { ok: false, error: 'El archivo es muy grande (máximo 400 KB). Divídelo por meses.' };
  const grid = parseCsv(text);
  if (grid.length < 2) return { ok: false, error: 'No encontré movimientos en el archivo. Debe ser un CSV exportado de tu banco.' };
  const det = detectColumns(grid);
  if (!det) return { ok: false, error: 'No pude identificar las columnas de fecha y valor. Revisa que el archivo tenga títulos como "Fecha", "Descripción" y "Valor".' };
  const { col, header } = det; const out = []; let skipped = 0; const notes = [];
  const maxDate = today ? new Date(today + 'T00:00:00Z').getTime() + 400 * 86400000 : Infinity;
  for (let i = header + 1; i < grid.length; i++) {
    const r = grid[i], date = parseDate(r[col.date]);
    if (!date || new Date(date + 'T00:00:00Z').getTime() > maxDate) { skipped++; continue; }
    let amount = NaN, type = null;
    if (col.debit !== undefined || col.credit !== undefined) {
      const d = col.debit !== undefined ? Math.abs(parseSigned(r[col.debit])) : NaN, c = col.credit !== undefined ? Math.abs(parseSigned(r[col.credit])) : NaN;
      if (d > 0) { amount = d; type = 'gasto'; } else if (c > 0) { amount = c; type = 'ingreso'; }
    }
    if (type === null && col.amount !== undefined) {
      const v = parseSigned(r[col.amount]);
      if (Number.isFinite(v) && v !== 0) {
        amount = Math.abs(v); type = v < 0 ? 'gasto' : 'ingreso';
        if (col.kind !== undefined) { const k = norm(r[col.kind]); if (/debit|retiro|egreso|cargo|compra|pago/.test(k)) type = 'gasto'; else if (/credit|abono|deposito|consignacion|ingreso/.test(k)) type = 'ingreso'; }
      }
    }
    if (!(amount > 0) || amount > 9999999999 || !type) { skipped++; continue; }
    const description = String(col.desc >= 0 && col.desc !== undefined ? r[col.desc] || '' : '').replace(/\s+/g, ' ').trim().slice(0, 255);
    const list = type === 'gasto' ? quick.EXPENSE_CATS : quick.INCOME_CATS;
    const category = quick.pickCategory(norm(description).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(), list, type === 'gasto' ? 'Otros' : 'Otros ingresos').category;
    out.push({ line: i + 1, date, type, amount: Math.round(amount * 100) / 100, description, category });
    if (out.length >= MAX_ROWS) { notes.push(`Solo se leen los primeros ${MAX_ROWS} movimientos; sube el resto en otro archivo.`); break; }
  }
  if (!out.length) return { ok: false, error: 'Encontré las columnas pero ningún movimiento válido. Revisa el formato de fechas (dd/mm/aaaa) y valores.' };
  const allSameSign = col.amount !== undefined && col.debit === undefined && col.credit === undefined && out.every((x) => x.type === out[0].type);
  if (allSameSign) notes.push(`Todos los valores tienen el mismo signo y se tomaron como ${out[0].type === 'gasto' ? 'gastos' : 'ingresos'}. Si no es así, cambia el tipo en la lista.`);
  return { ok: true, rows: out, skipped, notes };
}

const keyOf = (r) => `${r.date}|${r.type}|${Math.round(r.amount * 100)}|${norm(r.description).slice(0, 60)}`;
// Marca como repetido lo que ya está guardado (misma fecha, tipo, valor y descripción) y lo repetido dentro del mismo archivo no se toca.
function markDuplicates(rows, existing) {
  const have = new Set(existing.map((e) => keyOf({ date: String(e.tx_date).slice(0, 10), type: e.type, amount: Number(e.amount), description: e.description || '' })));
  return rows.map((r) => Object.assign({}, r, { dup: have.has(keyOf(r)) }));
}

// Validación del servidor al guardar: no se confía en lo que manda el navegador.
function cleanForSave(list, today) {
  const ok = [], max = new Date(today + 'T00:00:00Z').getTime() + 400 * 86400000;
  (Array.isArray(list) ? list : []).slice(0, MAX_ROWS).forEach((r) => {
    if (!r || typeof r !== 'object') return;
    const type = r.type === 'ingreso' ? 'ingreso' : r.type === 'gasto' ? 'gasto' : null;
    const date = parseDate(r.date), amount = Number(r.amount);
    if (!type || !date || !(amount > 0) || amount > 9999999999 || new Date(date + 'T00:00:00Z').getTime() > max) return;
    const cats = quick.CATEGORIES[type];
    ok.push({ type, date, amount: Math.round(amount * 100) / 100, category: cats.includes(r.category) ? r.category : cats[cats.length - 1], description: String(r.description || '').replace(/\s+/g, ' ').trim().slice(0, 255) });
  });
  return ok;
}

module.exports = { parse, parseCsv, parseDate, parseSigned, markDuplicates, cleanForSave, MAX_ROWS, MAX_BYTES };
