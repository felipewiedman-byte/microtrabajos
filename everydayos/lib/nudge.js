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
  'Tu futuro se está construyendo ahora mismo, con cada decisión de hoy.',
  'No compares tu capítulo uno con el capítulo veinte de otra persona.',
  'Un día a la vez. Hoy solo importa hoy.',
  'Mereces la vida que estás construyendo. Sigue.',
  'El progreso lento sigue siendo progreso.',
  'Hoy es una nueva oportunidad para acercarte a lo que quieres.',
  'Tú decides quién serás en un año: empieza hoy.',
  'Lo difícil de hoy es la tranquilidad de mañana.',
  'Hazlo por ti, hazlo por los tuyos, hazlo hoy.',
  'Cree en el proceso: los resultados llegan a quien no se rinde.',
  'Cada pequeño avance te acerca a la versión de ti que sueñas.',
  'No esperes a tener ganas. Empieza y las ganas llegan.',
  'La constancia convierte lo ordinario en extraordinario.',
];
// Frases de ejemplo por tema (el admin las ve en Ajustes, las edita y agrega las suyas).
const CAT_MSGS = {
  plan: DEFAULT_MSGS,
  habitos: [
    'Un hábito se construye un día a la vez. Hoy es ese día.',
    'No rompas la cadena: tu racha vale más de lo que parece.',
    'Los hábitos de hoy son la vida que tendrás en un año.',
    'Hazlo aunque sea en versión mini. Lo importante es no dejar de aparecer.',
    'No eres lo que haces una vez, sino lo que haces cada día.',
    'Primero construyes tus hábitos, después tus hábitos te construyen a ti.',
    'La motivación te hace empezar, el hábito te hace continuar.',
    'Un día perfecto no existe; un día cumplido sí. Cúmplelo.',
    'Tu rutina de hoy es el regalo que le haces a tu yo de mañana.',
    'Cinco minutos de hábito valen más que una hora de buenas intenciones.',
    'Cada vez que lo repites, se vuelve más fácil. No lo sueltes.',
    'Si fallaste ayer, hoy es la mejor oportunidad para retomar.',
    'Las rachas se construyen con días normales, no con días heroicos.',
    'Lo que repites cada día es lo que eres. Elige bien.',
    'Cuando el hábito pese, recuerda por qué lo empezaste.',
    'Dormir bien, comer mejor, moverte, aprender: pequeñas victorias que suman una gran vida.',
    'No necesitas más fuerza de voluntad, necesitas una rutina simple. Hazla hoy.',
    'Un hábito pequeño hoy es una gran transformación en 90 días.',
    'Cuida tu mañana: lo que hagas primero marca el resto del día.',
    'Eres capaz de más de lo que crees. Demuéstratelo hoy.',
    'La consistencia no es perfección, es volver a intentarlo.',
    'Tu futuro yo está mirando lo que haces hoy. Hazlo sentir orgulloso.',
    'Un buen hábito es un ahorro que se paga con intereses toda la vida.',
    'Hoy suma uno. Mañana suma otro. Así se llega lejos.',
    'No pares ahora, justo antes de que empiece a notarse.',
  ],
  ahorro: [
    'Ahorrar hoy es comprarte tranquilidad mañana.',
    'Lo que guardas hoy trabaja por ti cuando más lo necesites.',
    'Un aporte pequeño y constante supera a uno grande que nunca llega.',
    'Cada peso que ahorras es libertad que te das a ti mismo.',
    'La riqueza se construye con decisiones pequeñas repetidas muchos meses.',
    'No es cuánto ganas, es cuánto conservas y haces crecer.',
    'Pagarte primero a ti es el hábito de las personas con tranquilidad financiera.',
    'Tu meta no es un sueño lejano: es una suma de aportes. Haz el de hoy.',
    'Gastar con conciencia hoy es poder elegir mañana.',
    'Un fondo de emergencia es dormir tranquilo en cualquier situación.',
    'Antes de comprar, pregúntate: ¿me acerca o me aleja de mi meta?',
    'Aunque sea poco, lo importante es no parar. El hábito vale más que el monto.',
    'El dinero que ahorras hoy es el tiempo libre que tendrás mañana.',
    'Cada aporte te acerca al día en que tus metas dejan de ser sueños.',
    'No se trata de privarte, sino de elegir lo que de verdad importa.',
    'Las deudas se vencen con constancia, igual que las metas se alcanzan.',
    'Ahorrar es decirle a tu futuro: tranquilo, yo me encargo de ti.',
    'La libertad financiera empieza con un solo aporte. Hazlo hoy.',
    'Pequeños ahorros, grandes sueños: tu viaje, tu casa, tu negocio.',
    'Lo que no gastas hoy puede convertirse en una oportunidad mañana.',
    'Cuida tu plata y tu plata te cuidará a ti.',
    'No esperes a tener de sobra para ahorrar: ahorra y verás cómo alcanza.',
    'Cada aporte es una prueba de que te tomas en serio tus sueños.',
    'Quien cuida los pesos pequeños construye una gran tranquilidad.',
    'Hoy puedes elegir entre un gusto de un minuto o un sueño de toda la vida.',
  ],
  tareas: [
    'Una tarea terminada vale más que diez bien planeadas.',
    'Empieza por la más pequeña: el impulso hace lo demás.',
    'Quitarte un pendiente de encima libera tu mente. Hazlo hoy.',
    'Lo que hoy pospones mañana pesa el doble. Tú puedes con esto.',
    'Cada pendiente que cierras te devuelve un poco de paz.',
    'No tienes que hacerlo todo. Haz lo importante y hazlo bien.',
    'Cinco minutos de acción vencen horas de preocupación.',
    'Tu lista no te pide perfección, te pide avance.',
    'Enfócate en una cosa a la vez. Eso es productividad de verdad.',
    'El mejor momento para empezar fue ayer; el segundo mejor es ahora.',
    'Lo que evitas te cansa más que lo que haces.',
    'Termina lo pendiente y ganarás tiempo para lo que disfrutas.',
    'Un paso hoy y el pendiente deja de ser un peso.',
    'Pequeños cierres, gran tranquilidad.',
    'No necesitas motivación: necesitas el primer minuto.',
    'Tú tienes el control de tu día. Empieza por lo que más pesa.',
    'Cuando termines, te sentirás mucho mejor que ahora. Hazlo.',
    'Ordenar tu día es ordenar tu mente.',
    'Los resultados llegan a quien termina lo que empieza.',
    'Eres más capaz de lo que dice tu pereza de hoy.',
    'Hoy un pendiente menos, mañana un sueño más cerca.',
    'Prioriza, respira y avanza. Una tarea a la vez.',
    'Lo urgente se acaba; lo importante te construye. Haz ambos con calma.',
    'Cada tarea cumplida es una promesa que te cumples a ti.',
    'Te falta menos de lo que crees para dejarlo al día.',
  ],
  estudio: [
    'Aprender 20 minutos al día te cambia en un año.',
    'Lo que aprendes nadie te lo quita: es tu mejor inversión.',
    'No necesitas horas: necesitas constancia. Abre tu curso hoy.',
    'Hoy sabes más que ayer si estudias aunque sea un poco.',
    'Cada lección te abre una puerta que hoy no ves.',
    'Aprender es la forma más segura de hacer crecer tus oportunidades.',
    'Invertir en tu mente es la inversión que más rinde.',
    'Quien aprende cada día nunca se queda atrás.',
    'No tienes que saberlo todo, solo avanzar un poco cada día.',
    'Diez minutos de estudio hoy valen más que una tarde que nunca llega.',
    'El conocimiento de hoy es la oportunidad de mañana.',
    'Tu curso te espera. Abrirlo es el paso más difícil, y ya casi lo das.',
    'Estudiar es un regalo que te haces a ti y a los tuyos.',
    'No importa tu edad ni tu punto de partida: aprender siempre suma.',
    'Cada página, cada lección, cada práctica te acerca a tu meta.',
    'Quien sigue aprendiendo sigue creciendo.',
    'Lo que hoy cuesta, mañana se vuelve tu ventaja.',
    'Aprende un poco cada día y asómbrate de lo lejos que llegas.',
    'Tu futuro profesional se construye con lo que estudias hoy.',
    'Equivocarte es parte de aprender. Sigue practicando.',
    'Las personas que más logran son las que nunca dejan de aprender.',
    'Un curso terminado vale más que mil propósitos de año nuevo.',
    'Dedícale un rato a tu mente: es tu herramienta más valiosa.',
    'Poco a poco se llega lejos. Hoy toca un poco.',
    'Tu yo del futuro agradecerá cada minuto que estudies hoy.',
  ],
  fitness: [
    'Cuidar tu cuerpo es la inversión que mejor rinde.',
    'No tienes que ser perfecto, solo moverte hoy.',
    'Tu cuerpo te lleva a todos tus sueños: cuídalo.',
    'Diez minutos de movimiento también cuentan. Muévete hoy.',
    'Tu energía de mañana depende de lo que hagas hoy por tu cuerpo.',
    'No es castigo, es cuidado: muévete porque te quieres.',
    'Un cuerpo activo es una mente tranquila y una vida con más energía.',
    'Hoy no tiene que ser tu mejor entrenamiento, solo tiene que suceder.',
    'La salud es la riqueza que no se compra: se construye cada día.',
    'Después de moverte siempre te sentirás mejor que antes.',
    'Cada paso, cada estiramiento, cada respiración suma.',
    'Tu cuerpo es tu hogar para toda la vida. Cuídalo con constancia.',
    'No busques la rutina perfecta; busca la que puedas repetir.',
    'Un poco de ejercicio hoy es un montón de salud en el futuro.',
    'Mover el cuerpo es la mejor medicina preventiva.',
    'Hoy elige lo que te hace bien, no solo lo que te da pereza.',
    'Tu fuerza crece cada vez que decides aparecer.',
    'Camina, estírate, respira: hoy cualquier movimiento vale.',
    'Cuidarte también es cuidar a quienes te quieren.',
    'El mejor entrenamiento es el que haces, no el que planeas.',
    'No se trata de verte distinto, sino de sentirte mejor.',
    'Tu cuerpo puede más de lo que tu mente cree. Demuéstralo.',
    'Constancia en el movimiento, tranquilidad en la vida.',
    'Cada día que te mueves, ganas años de buena vida.',
    'Empieza suave, termina orgulloso.',
  ],
  fechas: [
    'Las personas que amas merecen que estés presente en sus fechas especiales.',
    'Un mensaje a tiempo vale más que un regalo tarde. Hoy es el día.',
    'Cuidar tus relaciones es cuidar tu felicidad.',
    'Lo que se celebra se multiplica: no dejes pasar este momento.',
    'Los recuerdos con los tuyos son la mayor riqueza de la vida.',
    'Una llamada, un abrazo o un mensaje pueden cambiarle el día a alguien.',
    'Estar presente es el mejor regalo que puedes dar.',
    'Las fechas importantes pasan una vez al año: hazlas inolvidables.',
    'Cuidar tu salud a tiempo es quererte a ti y a quienes te necesitan.',
    'Un trámite hecho a tiempo es una preocupación menos.',
    'Anticiparte te da tranquilidad y te ahorra apuros.',
    'No dejes para última hora lo que puedes resolver hoy con calma.',
    'Cada fecha cumplida es una promesa que mantienes.',
    'Organizar tus fechas es respetar tu tiempo y el de los demás.',
    'Quien recuerda las fechas importantes demuestra cuánto le importan las personas.',
    'Haz que quienes quieres se sientan especiales. Cuesta poco y vale mucho.',
    'Los años pasan rápido: celebra cada momento con quienes importan.',
    'Un gesto pequeño hoy puede ser el mejor recuerdo de alguien.',
    'Prevenir es vivir tranquilo: no olvides tus citas y renovaciones.',
    'Agradece, celebra y comparte: así se vive una vida con sentido.',
    'Tus seres queridos no necesitan un regalo perfecto, sino tu atención.',
    'Planear con tiempo es regalarte paz.',
    'Cada aniversario es una historia que vale la pena celebrar.',
    'No hay mejor inversión que el tiempo con las personas que amas.',
    'Hoy es buen día para decirle a alguien cuánto vale para ti.',
  ],
};
const CATS = [
  ['plan', 'Tu plan de hoy'],
  ['fechas', 'Fechas importantes'],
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
