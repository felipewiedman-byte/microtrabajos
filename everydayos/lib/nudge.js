// Asistente que insiste: mensaje diario con lo que toca hoy, lo atrasado y una frase motivacional.
// Funciones puras (sin base de datos): el envío vive en notify.js y los textos se editan en el admin.
const DEFAULT_MSGS = [
  'Cada día que cumples es un voto por la persona que quieres ser.',
  'No necesitas hacerlo perfecto, necesitas hacerlo hoy.',
  'Los grandes cambios son pequeños pasos repetidos. Hoy toca uno.',
  'Tu yo del futuro te agradece lo que haces hoy.',
  'Constancia gana a motivación: aparece aunque sea cinco minutos.',
  'Ahorrar hoy es comprarte tranquilidad mañana.',
  'Cuidar tu salud es la inversión que mejor rinde.',
  'Un hábito se construye un día a la vez. Hoy es ese día.',
  'Tus metas y tus sueños se acercan con lo que haces hoy, no con lo que piensas hacer.',
  'Si hoy te cuesta, es justo el día en que más cuenta.',
  'No lo haces por obligación: lo haces por la vida que mereces.',
  'Pequeño y constante vence a grande y esporádico.',
  'Un gasto consciente hoy es libertad mañana.',
  'Tu bienestar no es un lujo, es la base de todo lo demás.',
  'Empezar es lo más difícil. Ya lo hiciste: sigue.',
  'Cada paso cuenta, también el pequeño.',
  'Si te caes un día, retoma al siguiente. Lo importante es seguir.',
  'Disciplina es recordar lo que quieres cuando no tienes ganas.',
  'Hoy puedes acercarte un poco más a tus sueños. Hazlo.',
  'Cuidarte, ahorrar y aprender es amarte con hechos.',
];

// Lista de frases: las del admin (una por línea) o, si no hay, las de ejemplo.
function messages(custom) {
  const own = String(custom || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean).slice(0, 200);
  return own.length ? own : DEFAULT_MSGS;
}

// Frase del día, distinta cada día y por persona, sin repetir seguida.
function pick(list, userId, dateStr) {
  const d = Math.floor(Date.parse(String(dateStr).slice(0, 10) + 'T00:00:00Z') / 86400000) || 0;
  return list[(d + (Number(userId) || 0) * 7) % list.length];
}

// info: { today: ['Plan (día 3 de 30): tarea'], late: [{ title, n }] }
function build({ name, brandName, msg, today = [], late = [] }) {
  const hi = name ? `Hola ${name.split(' ')[0]}` : 'Hola';
  const lateLines = late.map((l) => `• ${l.title}: llevas ${l.n} ${l.n === 1 ? 'día' : 'días'} sin marcar. Retómalo hoy, un paso pequeño ya cuenta.`);
  const first = today[0] ? String(today[0]).replace(/^•\s*/, '') : (late[0] ? `${late[0].title}: retómalo hoy` : '');
  const push = `${hi}, hoy te toca: ${first}. ${msg}`.slice(0, 180);
  const parts = [`${hi},`, '', msg, ''];
  if (today.length) parts.push('Esto es lo que te toca hoy:', '', ...today, '');
  if (lateLines.length) parts.push('Para ponerte al día:', '', ...lateLines, '');
  parts.push('Lo haces por tu bienestar y por la vida que quieres. Márcalo cuando lo cumplas en el menú «Mis planes».', '', `— ${brandName || 'NEXORA'}`);
  return { push, subject: today.length ? 'Hoy te toca: ' + first.slice(0, 60) : 'Retoma tu plan hoy', text: parts.join('\n') };
}

module.exports = { DEFAULT_MSGS, messages, pick, build };
