// Asistente de ayuda de NEXORA (guiado por reglas, sin servicio de IA externo).
// Entiende preguntas sencillas en español, explica cómo hacerlo y lleva al
// usuario a la sección correcta. NO modifica datos: solo orienta.
const { PAGES } = require('./help');

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ\s]/g, ' ').replace(/\s+/g, ' ').trim();

// Verbos/acciones que orientan hacia "cómo hacerlo".
const HOW = /(como|donde|que|para que|no se|ayuda|explica|enseña|ensena|registro|registrar|anotar|agregar|añadir|anadir|crear|organizar|guardar|ver)/;

const STOP = new Set(['donde', 'puedo', 'sirve', 'hacer', 'cuando', 'estas', 'tiene', 'tengo']);
const SUGGESTIONS = ['¿Cuánto gasté este mes?', '¿Qué facturas tengo pendientes?', '¿Cómo va mi racha de hábitos?', '¿Qué tareas tengo para hoy?', '¿Cómo creo una tarea?'];

function score(question, key, page) {
  const q = ' ' + question + ' ';
  let s = 0;
  for (const kw of page.keywords || []) {
    const k = norm(kw);
    if (k && q.includes(' ' + k + ' ')) s += k.includes(' ') ? 3 : 2;
    else if (k.length > 4 && q.includes(k.slice(0, -1))) s += 1; // plural/singular
  }
  if (q.includes(' ' + norm(page.label) + ' ')) s += 3;
  return s;
}

function answer(rawQuestion) {
  const q = norm(rawQuestion);
  if (!q) return { answer: 'Escríbeme qué quieres hacer, por ejemplo: "no sé cómo organizar mis gastos".', suggestions: SUGGESTIONS };

  if (/^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey)\b/.test(q) && q.split(' ').length <= 3) {
    return { answer: '¡Hola! Soy tu guía en NEXORA. Cuéntame qué quieres hacer y te explico cómo, paso a paso.', suggestions: SUGGESTIONS };
  }
  if (/^(gracias|ok|vale|listo|perfecto)\b/.test(q)) {
    return { answer: '¡Con gusto! Si necesitas algo más, aquí estoy.', suggestions: SUGGESTIONS };
  }
  if (/(todo|todas|que (puedo|ofrece|hace)|para que sirve nexora|que es nexora|funciones|secciones)/.test(q) && /(nexora|plataforma|app|aplicacion|puedo hacer|ofrece|secciones|funciones)/.test(q)) {
    return {
      answer: 'NEXORA es tu espacio para organizar tu vida. Puedes llevar tus tareas, tu calendario, tus finanzas, tus hábitos, tu alimentación, tus estudios, tus proyectos y tus documentos, entre otras cosas. Cada sección te explica qué hacer.',
      steps: ['Mira el menú de la izquierda: cada opción es una sección.', 'Pulsa "¿Cómo funciona?" en cualquier página para ver su explicación.', 'Empieza por "Mi día" o por "Finanzas".'],
      links: [{ href: '/ayuda', label: 'Abrir el Centro de ayuda' }],
      suggestions: SUGGESTIONS,
    };
  }

  const ranked = Object.entries(PAGES).map(([key, p]) => ({ key, p, s: score(q, key, p) })).filter((r) => r.s > 0).sort((a, b) => b.s - a.s);
  if (!ranked.length) {
    return {
      answer: 'No estoy seguro de haber entendido. ¿Puedes decirlo con otras palabras? Por ejemplo: "cómo registro un gasto" o "para qué sirve el calendario".',
      links: [{ href: '/ayuda', label: 'Buscar en el Centro de ayuda' }],
      suggestions: SUGGESTIONS,
    };
  }

  const { key, p } = ranked[0];
  const faq = (p.faq || []).find((f) => {
    const fq = norm(f.q).split(' ').filter((w) => w.length >= 5 && !STOP.has(w));
    return fq.length >= 2 && fq.filter((w) => q.includes(w.slice(0, 5))).length >= 2;
  });
  const asksPurpose = /(para que sirve|que es|que hace)/.test(q);
  const out = { suggestions: SUGGESTIONS, links: [{ href: p.path, label: `Ir a ${p.label}` }, { href: p.path + '?tour=1', label: 'Ver el recorrido de esta sección' }] };

  if (faq && !asksPurpose) {
    out.answer = faq.a;
    out.steps = (p.steps || []).slice(0, 3).map((s) => s.text);
  } else {
    out.answer = p.intro;
    out.steps = asksPurpose ? p.does : (p.steps || []).map((s) => `${s.title}: ${s.text}`);
  }
  out.section = key;
  return out;
}

module.exports = { answer, norm, SUGGESTIONS };
