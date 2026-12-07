'use strict';
// Validación de entradas de formularios: un solo sitio para texto, fechas, horas, números y listas.
// Con la base en modo estricto, un valor inválido (prioridad fuera del ENUM, fecha 2026-13-45, monto enorme) hacía
// fallar el INSERT y el usuario veía "Algo salió mal". Ahora se rechaza con un mensaje claro y se vuelve al formulario.
const { UserError } = require('./auth');

class InputError extends UserError {}
const fail = (msg) => { throw new InputError(msg); };
// Un campo repetido llega como arreglo y uno anidado como objeto: nunca es un valor simple válido.
const notScalar = (v) => v !== null && typeof v === 'object';
const isEmpty = (v) => v === undefined || v === null || String(v).trim() === '';

// Texto recortado. required: obligatorio. max: longitud máxima (se rechaza, no se corta en silencio).
function text(v, { max = 255, required = false, label = 'El texto' } = {}) {
  if (Array.isArray(v) || (v && typeof v === 'object')) fail(`${label} no es válido`);
  const s = isEmpty(v) ? '' : String(v).trim();
  if (!s) { if (required) fail(`${label} es obligatorio`); return null; }
  if (s.length > max) fail(`${label} es demasiado largo (máximo ${max} caracteres)`);
  return s;
}

// Fecha 'YYYY-MM-DD' real (rechaza 2026-02-31) entre 1900 y 2100. Vacía => def (o null).
function date(v, { required = false, def = null, label = 'La fecha' } = {}) {
  if (notScalar(v)) fail(`${label} no es válida`);
  if (isEmpty(v)) { if (required) fail(`${label} es obligatoria`); return def; }
  const s = String(v).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) fail(`${label} no es válida`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (y < 1900 || y > 2100 || t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) fail(`${label} no es válida`);
  return s;
}

// Hora 'HH:MM' o 'HH:MM:SS'. Vacía => null.
function time(v, { label = 'La hora' } = {}) {
  if (notScalar(v)) fail(`${label} no es válida`);
  if (isEmpty(v)) return null;
  const m = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(String(v).trim());
  if (!m) fail(`${label} no es válida`);
  return `${m[1]}:${m[2]}:${m[3] || '00'}`;
}

// Número decimal finito. digits/decimals reflejan DECIMAL(digits, decimals) de la columna.
function num(v, { min = -Infinity, max = Infinity, digits = 12, decimals = 2, required = false, label = 'El valor' } = {}) {
  if (notScalar(v)) fail(`${label} no es válido`);
  if (isEmpty(v)) { if (required) fail(`${label} es obligatorio`); return null; }
  const s = String(v).trim().replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(s)) fail(`${label} no es un número válido`);
  const n = Number(s);
  const cap = Math.min(max, Math.pow(10, digits - decimals) - 1);
  if (!Number.isFinite(n) || n < min || n > cap) fail(`${label} debe estar entre ${Math.max(min, -cap)} y ${cap}`);
  return Math.round(n * Math.pow(10, decimals)) / Math.pow(10, decimals);
}

// Entero (ids, minutos, porcentajes).
function int(v, { min = 0, max = 2147483647, required = false, label = 'El valor' } = {}) {
  if (notScalar(v)) fail(`${label} no es válido`);
  if (isEmpty(v)) { if (required) fail(`${label} es obligatorio`); return null; }
  const s = String(v).trim();
  if (!/^-?\d+$/.test(s)) fail(`${label} no es un número entero válido`);
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n < min || n > max) fail(`${label} debe estar entre ${min} y ${max}`);
  return n;
}

// Valor de una lista cerrada. Vacío => def; fuera de la lista => error.
function oneOf(v, list, { def = null, label = 'La opción' } = {}) {
  if (notScalar(v)) fail(`${label} no es válida`);
  if (isEmpty(v)) return def;
  const s = String(v);
  if (!list.includes(s)) fail(`${label} no es válida`);
  return s;
}

module.exports = { InputError, text, date, time, num, int, oneOf };
