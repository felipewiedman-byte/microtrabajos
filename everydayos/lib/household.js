// Modo familia: lógica pura (validación y cuentas compartidas). Sin base de datos para poder probarla.
const { parseMoney, validDate } = require('./dues');

const KINDS = { tarea: 'Tarea', factura: 'Factura', compra: 'Compra', gasto: 'Gasto' };
const MAX_MEMBERS = 8;
const MAX_OPEN_ITEMS = 300; // tope por hogar: las listas nunca crecen sin límite

function parseItem(body, today) {
  const b = body || {};
  const kind = Object.prototype.hasOwnProperty.call(KINDS, b.kind) ? b.kind : null;
  const title = String(b.title || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  if (!kind) return { error: 'Tipo no válido.' };
  if (!title) return { error: 'Escribe de qué se trata.' };
  const amountRaw = String(b.amount || '').trim();
  const amount = amountRaw ? parseMoney(amountRaw) : null;
  if (amountRaw && (/-/.test(amountRaw) || !Number.isFinite(amount) || amount <= 0 || amount > 1e10)) return { error: 'El valor no es válido.' };
  if (kind === 'gasto' && !amount) return { error: 'Un gasto del hogar necesita un valor.' };
  const due = String(b.dueDate || '').trim();
  if (due && !validDate(due)) return { error: 'La fecha no es válida.' };
  return { value: { kind, title, amount: amount || null, dueDate: due || null, itemDate: kind === 'gasto' && due ? due : today } };
}

// Reparto equitativo: cada quien debe poner total/n. Devuelve cuánto puso cada uno,
// su saldo (+ le deben / - debe) y los pagos mínimos para dejar todo en cero.
function settle(paid, memberIds) {
  const n = memberIds.length || 1;
  const total = memberIds.reduce((s, id) => s + (Number(paid[id]) || 0), 0);
  const share = total / n;
  const net = {}; memberIds.forEach((id) => { net[id] = Math.round(((Number(paid[id]) || 0) - share) * 100) / 100; });
  const debtors = memberIds.filter((id) => net[id] < -0.5).map((id) => ({ id, v: -net[id] })).sort((a, b) => b.v - a.v);
  const creditors = memberIds.filter((id) => net[id] > 0.5).map((id) => ({ id, v: net[id] })).sort((a, b) => b.v - a.v);
  const transfers = [];
  let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amt = Math.min(debtors[i].v, creditors[j].v);
    if (amt > 0.5) transfers.push({ from: debtors[i].id, to: creditors[j].id, amount: Math.round(amt) });
    debtors[i].v -= amt; creditors[j].v -= amt;
    if (debtors[i].v <= 0.5) i++;
    if (creditors[j].v <= 0.5) j++;
  }
  return { total, share, net, transfers };
}

function newCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(require('crypto').randomBytes(8), (b) => alphabet[b % alphabet.length]).join('');
}

module.exports = { KINDS, MAX_MEMBERS, MAX_OPEN_ITEMS, parseItem, settle, newCode };
