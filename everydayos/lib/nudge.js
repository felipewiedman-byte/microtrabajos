// Asistente que insiste: mensaje diario con lo que toca hoy, lo atrasado y una frase motivacional por tema.
// Funciones puras (sin base de datos): el envío vive en notify.js, los datos en nudge-data.js y las frases se editan en el admin.
const DEFAULT_MSGS = [
  'Cada día que cumples es un voto por la persona que quieres ser.',
  'No necesitas hacerlo perfecto, necesitas hacerlo hoy.',
  'Los grandes cambios son pequeños pasos repetidos. Hoy toca uno.',
  'Tu yo del futuro te agradece lo que haces hoy.',
  'Constancia gana a motivación: aparece aunque sea cinco minutos.',
  'Tus metas y tus sueños se acercan con lo que haces hoy, no con lo que piensas hacer.',
  'Si hoy te cuesta, es justo el día en que más cuenta.',
  'No lo haces por obligación: lo haces por la vida que mereces.',
  'Pequeño y constante vence a grande y esporádico.',
  'Empezar es lo más difícil. Ya lo hiciste: sigue.',
  'Si te caes un día, retoma al siguiente. Lo importante es seguir.',
  'Disciplina es recordar lo que quieres cuando no tienes ganas.',
];
// Frases de ejemplo por tema (el admin las reemplaza con las suyas).
const CAT_MSGS = {
  plan: DEFAULT_MSGS,
  habitos: [
    'Un hábito se construye un día a la vez. Hoy es ese día.',
    'No rompas la cadena: tu racha vale más de lo que parece.',
    'Los hábitos de hoy son la vida que tendrás en un año.',
    'Hazlo aunque sea en versión mini. Lo importante es no dejar de aparecer.',
  ],
  ahorro: [
    'Ahorrar hoy es comprarte tranquilidad mañana.',
    'Lo que guardas hoy trabaja por ti cuando más lo necesites.',
    'Un aporte pequeño y constante supera a uno grande que nunca llega.',
    'Cada peso que ahorras es libertad que te das a ti mismo.',
  ],
  tareas: [
    'Una tarea terminada vale más que diez bien planeadas.',
    'Empieza por la más pequeña: el impulso hace lo demás.',
    'Quitarte un pendiente de encima libera tu mente. Hazlo hoy.',
    'Lo que hoy pospones mañana pesa el doble. Tú puedes con esto.',
  ],
  estudio: [
    'Aprender 20 minutos al día te cambia en un año.',
    'Lo que aprendes nadie te lo quita: es tu mejor inversión.',
    'No necesitas horas: necesitas constancia. Abre tu curso hoy.',
    'Hoy sabes más que ayer si estudias aunque sea un poco.',
  ],
  fitness: [
    'Cuidar tu cuerpo es la inversión que mejor rinde.',
    'No tienes que ser perfecto, solo moverte hoy.',
    'Tu cuerpo te lleva a todos tus sueños: cuídalo.',
    'Diez minutos de movimiento también cuentan. Muévete hoy.',
  ],
};
const CATS = [
  ['plan', 'Tu plan de hoy'],
  ['tareas', 'Tus pendientes'],
  ['habitos', 'Tus hábitos'],
  ['ahorro', 'Tus metas de ahorro'],
  ['estudio', 'Tu aprendizaje'],
  ['fitness', 'Tu actividad física'],
];

const lines = (s) => String(s || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 200);

// Frases de un tema: las del admin para ese tema, si no las generales del admin y, si no, las de ejemplo.
function messages(general, own, cat) {
  const o = lines(own); if (o.length) return o;
  const g = lines(general); if (g.length) return g;
  return CAT_MSGS[cat] || DEFAULT_MSGS;
}

// Frase del día: cambia cada día y por persona.
function pick(list, userId, dateStr, salt = 0) {
  const d = Math.floor(Date.parse(String(dateStr).slice(0, 10) + 'T00:00:00Z') / 86400000) || 0;
  return list[(d + (Number(userId) || 0) * 7 + salt) % list.length];
}

// sections: [{ cat, title?, today:[], late:[{title,n}], items:[] }]; pools: { cat: [frases] }
function build({ name, brandName, userId = 0, date = '', pools = {}, sections = [] }) {
  const hi = name ? `Hola ${String(name).split(' ')[0]}` : 'Hola';
  const titles = Object.fromEntries(CATS);
  const parts = [`${hi},`, ''];
  const spoken = [`${hi}.`];
  let first = '', firstMsg = '';
  sections.forEach((s, i) => {
    const l = [...(s.today || []), ...(s.items || [])];
    const late = (s.late || []).map((x) => `• ${x.title}: llevas ${x.n} ${x.n === 1 ? 'día' : 'días'} sin marcar. Retómalo hoy, un paso pequeño ya cuenta.`);
    if (!l.length && !late.length) return;
    const msg = pick(pools[s.cat] || CAT_MSGS[s.cat] || DEFAULT_MSGS, userId, date, i);
    parts.push(`${titles[s.cat] || s.title}`, msg, '', ...l, ...late, '');
    spoken.push(msg, ...[...l, ...late].map((x) => x.replace(/^•\s*/, '')));
    if (!first) { first = (l[0] || late[0]).replace(/^•\s*/, ''); firstMsg = msg; }
  });
  if (!first) return null;
  parts.push('Lo haces por tu bienestar y por la vida que quieres. Entra y márcalo cuando lo cumplas.', '', `— ${brandName || 'NEXORA'}`);
  return { push: `${hi}, hoy: ${first}. ${firstMsg}`.slice(0, 180), subject: 'Hoy te toca: ' + first.slice(0, 60), text: parts.join('\n'), spoken: spoken.join(' ') };
}

module.exports = { DEFAULT_MSGS, CAT_MSGS, CATS, messages, pick, build };
