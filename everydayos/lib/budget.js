// Alertas de presupuesto: avisa al llegar al 80 % y al pasar el 100 % del tope mensual de una categoría.
const money = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');

// Nivel alcanzado: 0 (nada), 80 o 100. Con tope inválido (<=0) nunca alerta.
function levelFor(spent, limit) {
  const s = Number(spent) || 0, l = Number(limit) || 0;
  if (l <= 0) return 0;
  if (s >= l) return 100;
  if (s >= l * 0.8) return 80;
  return 0;
}

function message(category, spent, limit, level, today) {
  const [y, m, d] = today.split('-').map(Number);
  const daysLeft = new Date(Date.UTC(y, m, 0)).getUTCDate() - d;
  if (level >= 100) {
    const over = Number(spent) - Number(limit);
    return {
      subject: `Superaste tu presupuesto de ${category}`,
      text: `Llevas ${money(spent)} gastados en “${category}” este mes y tu tope era ${money(limit)}${over > 0 ? ` (te pasaste por ${money(over)})` : ''}.\n\nFaltan ${daysLeft} día${daysLeft === 1 ? '' : 's'} del mes: revisa tus gastos para no seguir pasándote.`,
    };
  }
  const left = Number(limit) - Number(spent);
  return {
    subject: `Vas al 80 % de tu presupuesto de ${category}`,
    text: `Llevas ${money(spent)} de ${money(limit)} en “${category}” este mes. Te quedan ${money(left)} para ${daysLeft} día${daysLeft === 1 ? '' : 's'}.`,
  };
}

module.exports = { levelFor, message };
