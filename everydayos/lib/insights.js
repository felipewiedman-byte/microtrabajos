// Preguntas sobre TUS datos, respondidas con reglas y consultas (sin IA externa ni costo).
// "¿cuánto gasté este mes en comida?", "¿qué facturas vencen?", "¿cómo va mi racha?"
// intent() es pura y se prueba sola; run() consulta la base y redacta la respuesta.
const { localToday, parseMoney } = require('./dues');
const { norm } = require('./assistant');

const DAY = 86400000;
const ms = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const add = (iso, n) => new Date(ms(iso) + n * DAY).toISOString().slice(0, 10);
const money = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');

function range(q, today) {
  const [y, m] = today.split('-').map(Number);
  const first = (yy, mm) => `${yy}-${String(mm).padStart(2, '0')}-01`;
  if (/\bhoy\b/.test(q)) return { from: today, to: today, label: 'hoy' };
  if (/\bayer\b/.test(q)) { const d = add(today, -1); return { from: d, to: d, label: 'ayer' }; }
  if (/(semana pasada|anterior semana)/.test(q)) return { from: add(today, -13), to: add(today, -7), label: 'la semana pasada' };
  if (/(esta semana|ultimos 7|ultima semana|semana)/.test(q)) return { from: add(today, -6), to: today, label: 'en los últimos 7 días' };
  if (/(mes pasado|mes anterior)/.test(q)) {
    const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
    return { from: first(py, pm), to: add(first(y, m), -1), label: 'el mes pasado' };
  }
  if (/(este ano|del ano|ano)/.test(q) && /\bano\b/.test(q)) return { from: `${y}-01-01`, to: today, label: 'este año' };
  return { from: first(y, m), to: today, label: 'este mes' };
}

function intent(raw, today = localToday()) {
  const q = norm(raw);
  if (!q) return null;
  const r = range(q, today);
  if (/(que toca|que me toca|plan de hoy|mi plan|mis planes|que hago hoy|reto de hoy)/.test(q)) return { kind: 'planes' };
  if (/(deuda|deudas|cuota|cuotas|prestamo|cuanto debo|cuanto le debo)/.test(q)) return { kind: 'deudas' };
  if (/(factura|vencim|vence|vencen|por pagar|que debo|pagos)/.test(q)) return { kind: 'facturas' };
  if (/(tarea|pendiente|por hacer|atrasad)/.test(q) && /(cuant|que|cual|tengo|hay|mis)/.test(q)) return { kind: 'tareas', today: /\bhoy\b/.test(q), overdue: /atrasad|vencid/.test(q) };
  if (/(racha|habito)/.test(q) && /(cuant|como|mi|llevo|va)/.test(q)) return { kind: 'habitos' };
  if (/(estudi|aprend)/.test(q) && /(cuant|minut|hora|llevo)/.test(q)) return { kind: 'estudio', range: r };
  if (/(dorm|sueno)/.test(q) && /(cuant|promedio|como|mi)/.test(q)) return { kind: 'sueno', range: r };
  if (/(meta|metas|alcancia)/.test(q)) return { kind: 'metas' };
  if (/(ahorr|balance|me quedo|me queda|sobra)/.test(q)) return { kind: 'balance', range: r };
  if (/(ingres|gane|cobre|recibi|salario)/.test(q) && /(cuant|total|mis|cual)/.test(q)) return { kind: 'ingresos', range: r };
  if (/(gast|gaste|gasto|pague|invert)/.test(q) && /(cuant|total|mis|cual|en que|mas)/.test(q)) return { kind: 'gastos', range: r, q, top: /(en que|mas|principal|mayor)/.test(q) };
  return null;
}

async function run(db, userId, it, today = localToday()) {
  const out = (answer, href, label) => ({ answer, links: [{ href, label }], insight: true });
  if (it.kind === 'facturas') {
    const rows = await db.query('SELECT title, amount, due_date FROM dues WHERE user_id = ? AND is_paid = 0 ORDER BY due_date LIMIT 5', [userId]);
    if (!rows.length) return out('No tienes facturas pendientes registradas. Anota las tuyas en Facturas y te avisamos antes de que venzan.', '/facturas', 'Ir a Facturas');
    const late = rows.filter((r) => String(r.due_date).slice(0, 10) < today).length;
    const list = rows.map((r) => `${r.title}${r.amount ? ' (' + money(r.amount) + ')' : ''} — ${String(r.due_date).slice(0, 10)}`).join('; ');
    return out(`Tienes ${rows.length} factura${rows.length === 1 ? '' : 's'} pendiente${rows.length === 1 ? '' : 's'}${late ? `, ${late} ya vencida${late === 1 ? '' : 's'}` : ''}: ${list}.`, '/facturas', 'Ver Facturas');
  }
  if (it.kind === 'tareas') {
    const cond = it.overdue ? 'is_done = 0 AND due_date < ?' : it.today ? 'is_done = 0 AND due_date <= ?' : 'is_done = 0 AND ? IS NOT NULL';
    const rows = await db.query(`SELECT title, due_date FROM tasks WHERE user_id = ? AND ${cond} ORDER BY due_date IS NULL, due_date LIMIT 6`, [userId, today]);
    if (!rows.length) return out(it.overdue ? 'No tienes tareas atrasadas. ¡Bien!' : 'No tienes tareas pendientes.', '/tareas', 'Ir a Tareas');
    return out(`Tienes ${rows.length}${rows.length === 6 ? '+' : ''} tarea${rows.length === 1 ? '' : 's'} ${it.overdue ? 'atrasada' : 'pendiente'}${rows.length === 1 ? '' : 's'}: ${rows.slice(0, 5).map((r) => r.title).join(', ')}.`, '/tareas', 'Ver Tareas');
  }
  if (it.kind === 'habitos') {
    const rows = await db.query("SELECT DISTINCT item_date FROM module_items WHERE user_id = ? AND module = 'habitos' AND item_date <= ? ORDER BY item_date DESC LIMIT 400", [userId, today]);
    const days = new Set(rows.map((r) => String(r.item_date).slice(0, 10)));
    if (!days.size) return out('Aún no has registrado hábitos. Con un clic en “+ Hoy” empiezas tu racha.', '/habitos', 'Ir a Hábitos');
    let streak = 0, d = days.has(today) ? today : add(today, -1);
    while (days.has(d)) { streak++; d = add(d, -1); }
    return out(streak ? `Llevas una racha de ${streak} día${streak === 1 ? '' : 's'} seguidos registrando hábitos.` : 'Tu racha está en 0: no registraste hábitos hoy ni ayer. ¡Retómala hoy!', '/habitos', 'Ver Hábitos');
  }
  if (it.kind === 'planes') {
    const lines = await require('./plans').digestText(userId, today);
    if (!lines.length) return out('No tienes nada pendiente en tus planes hoy. Si quieres un plan guiado (ahorro, ejercicio, hábitos…), míralos en la Tienda.', '/planes', 'Ir a Mis planes');
    return out('Hoy te toca: ' + lines.map((l) => l.replace(/^• /, '')).join(' · '), '/planes', 'Abrir Mis planes');
  }
  if (it.kind === 'deudas') {
    const debts = require('./debts');
    const rows = await db.query('SELECT title, balance, installment, rate FROM debts WHERE user_id = ? AND balance > 0 ORDER BY balance DESC LIMIT 20', [userId]);
    if (!rows.length) return out('No tienes deudas registradas. Si tienes una tarjeta o un préstamo, anótalos y te digo cuándo terminas de pagarlos.', '/deudas', 'Ir a Deudas');
    const sm = debts.summarize(rows, today);
    return out(`Debes ${money(sm.total)} en ${rows.length} deuda${rows.length === 1 ? '' : 's'} y pagas ${money(sm.monthly)} al mes en cuotas. ${sm.free ? 'Si pagas la cuota cada mes quedas libre en ' + debts.monthName(sm.free) + ' (intereses restantes: ' + money(sm.interest) + ').' : 'Para saber cuándo terminas, registra la cuota mensual de cada una.'}`, '/deudas', 'Ver mis deudas');
  }
  if (it.kind === 'metas') {
    const savings = require('./savings');
    const rows = await db.query('SELECT g.title, g.target, g.deadline, DATE(g.created_at) AS created, COALESCE(SUM(d.amount), 0) AS saved FROM savings_goals g LEFT JOIN savings_deposits d ON d.goal_id = g.id WHERE g.user_id = ? GROUP BY g.id ORDER BY g.id DESC LIMIT 5', [userId]);
    if (!rows.length) return out('Aún no tienes metas de ahorro. Crea una con el valor que quieres juntar y ve cómo avanza.', '/ahorro', 'Crear una meta');
    const lines = rows.map((r) => { const p = savings.progress({ target: r.target, deadline: r.deadline, created: r.created }, r.saved, today); return `${r.title}: ${money(p.saved)} de ${money(r.target)} (${p.pct} %${p.status === 'behind' ? ', atrasada' : p.status === 'done' ? ', cumplida' : ''})`; });
    return out(`Llevas ${money(rows.reduce((s, r) => s + Number(r.saved), 0))} ahorrados en tus metas. ${lines.join('; ')}.`, '/ahorro', 'Ver mis metas');
  }
  const { from, to, label } = it.range || {};
  if (it.kind === 'estudio') {
    const r = await db.query('SELECT COALESCE(SUM(minutes),0) AS m FROM study_sessions WHERE user_id = ? AND session_date BETWEEN ? AND ?', [userId, from, to]);
    const m = Number(r[0].m);
    return out(m ? `Estudiaste ${Math.floor(m / 60)} h ${m % 60} min ${label}.` : `No registraste estudio ${label}.`, '/estudios', 'Ver Aprendizaje');
  }
  if (it.kind === 'sueno') {
    const r = await db.query('SELECT AVG(sleep_hours) AS a, COUNT(*) AS n FROM health_logs WHERE user_id = ? AND sleep_hours > 0 AND log_date BETWEEN ? AND ?', [userId, from, to]);
    return out(Number(r[0].n) ? `Dormiste en promedio ${Number(r[0].a).toFixed(1).replace('.', ',')} h por noche ${label} (${r[0].n} registro${r[0].n === 1 ? '' : 's'}).` : `No tienes registros de sueño ${label}.`, '/salud', 'Ver Salud');
  }
  const tx = await db.query('SELECT type, amount, category FROM transactions WHERE user_id = ? AND tx_date BETWEEN ? AND ?', [userId, from, to]);
  const gastos = tx.filter((t) => t.type === 'gasto'), ing = tx.filter((t) => t.type === 'ingreso');
  const sum = (a) => a.reduce((s, t) => s + Number(t.amount), 0);
  if (it.kind === 'ingresos') return out(ing.length ? `Registraste ${money(sum(ing))} en ingresos ${label}.` : `No registraste ingresos ${label}.`, '/finanzas', 'Ver Finanzas');
  if (it.kind === 'balance') {
    if (!tx.length) return out(`No hay movimientos ${label} para calcular tu balance.`, '/finanzas', 'Ver Finanzas');
    const b = sum(ing) - sum(gastos);
    return out(`${label[0].toUpperCase() + label.slice(1)}: ingresos ${money(sum(ing))}, gastos ${money(sum(gastos))}. Balance: ${b < 0 ? '-' : ''}${money(Math.abs(b))}.`, '/finanzas', 'Ver Finanzas');
  }
  // gastos: por categoría si la pregunta menciona una que el usuario realmente usa
  const cats = [...new Set(gastos.map((t) => t.category))];
  const cat = cats.find((c) => norm(c).length > 2 && it.q.includes(norm(c)));
  if (cat) { const s = sum(gastos.filter((t) => t.category === cat)); return out(`Gastaste ${money(s)} en ${cat} ${label}.`, '/finanzas', 'Ver Finanzas'); }
  if (!gastos.length) return out(`No registraste gastos ${label}.`, '/finanzas', 'Ver Finanzas');
  const by = {}; gastos.forEach((t) => { by[t.category] = (by[t.category] || 0) + Number(t.amount); });
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]);
  const total = sum(gastos);
  const tail = it.top || top.length > 1 ? ` Lo que más pesó: ${top.slice(0, 3).map(([c, v]) => `${c} (${money(v)})`).join(', ')}.` : '';
  return out(`Gastaste ${money(total)} ${label}.${tail}`, '/finanzas', 'Ver Finanzas');
}

module.exports = { intent, run, range };
