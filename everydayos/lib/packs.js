// Planes guiados para vender en la Tienda. Al comprarlos se activan solos: NEXORA le dice al usuario
// qué hacer cada día y, al marcarlo, lo registra en la sección que corresponde (Ahorro, Fitness,
// Hábitos, Aprendizaje). Todo es puro: day(n, params) devuelve la tarea del día n sin tocar la base.
// El contenido es orientativo y propio; los de ejercicio no reemplazan a un profesional de la salud.

const money = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');
const clamp = (n, a, b) => Math.min(b, Math.max(a, Number(n) || 0));
const weekOf = (n) => Math.ceil(n / 7);
const dow = (n) => (n - 1) % 7; // 0 = primer día del plan
const pick = (arr, i) => arr[(i + arr.length * 1000) % arr.length];

const SAFE = 'Calienta 3 minutos antes y para si sientes dolor (no cansancio normal). Este plan es orientativo; si tienes alguna condición de salud, consulta primero a tu médico.';

// ---------------------------------------------------------------- AHORRO
const TIPS = [
  'Ahorra apenas te llegue el dinero, antes de gastar: lo que sobra rara vez alcanza.',
  'Guárdalo en un lugar donde no lo veas a diario: una cuenta aparte o una alcancía.',
  'Antes de una compra no planeada, espera 24 horas. La mayoría de antojos se van.',
  'Anota cada gasto de hoy en NEXORA, aunque sea pequeño: lo que se mide, se controla.',
  'Cocinar en casa una vez más por semana suele ahorrar más que cualquier cupón.',
  'Cancela una suscripción que no uses este mes. Es ahorro que se repite solo.',
  'Compara precios de lo que compras seguido: pequeñas diferencias se acumulan.',
  'Celebra tus avances con algo gratis o muy barato: así el hábito se mantiene.',
  'Si un día fallas, no abandones: retómalo mañana y pon al día lo que falte.',
  'Cuéntale a alguien tu meta: es más difícil abandonar algo que otros saben.',
];

function reto30(p) {
  return {
    key: 'reto-ahorro-30', type: 'finanzas', title: 'Reto de ahorro de 30 días', emoji: '🪙',
    tagline: 'Cada día ahorras un poco más que el anterior: el hábito se arma solo.',
    description: 'Un reto de 30 días donde cada día ahorras el número del día por tu valor base (día 1: 1 × base, día 2: 2 × base…). NEXORA te dice cada mañana cuánto toca y, al marcarlo, lo suma a tu meta de ahorro.',
    priceCop: 0, days: 30, effect: 'deposit', section: 'Ahorro',
    params: [{ key: 'base', label: 'Valor base por día', def: 1000, min: 500, max: 50000 }],
    goal: (q) => ({ title: 'Reto de ahorro 30 días', target: q.base * 465 }),
    day(n, q) {
      const amount = n * q.base, soFar = q.base * (n * (n + 1)) / 2;
      const hito = n === 10 ? ' ¡Ya pasó un tercio del reto!' : n === 20 ? ' ¡Dos tercios! Lo más difícil ya pasó.' : n === 30 ? ' ¡Último día! Al marcarlo cierras tu meta.' : '';
      return { title: `Ahorra ${money(amount)}`, detail: `Día ${n} de 30. Aparta ${money(amount)} hoy. Llevarás ${money(soFar)} en total.${hito} Consejo: ${pick(TIPS, n)}`, amount };
    },
  };
}

function reto52(p) {
  return {
    key: 'reto-52-semanas', type: 'finanzas', title: 'Reto de las 52 semanas', emoji: '📅',
    tagline: 'Un año ahorrando un poco más cada semana. Con $1.000 de base juntas $1.378.000.',
    description: 'La semana 1 ahorras 1 × tu base, la semana 2 ahorras 2 ×, y así hasta la semana 52. NEXORA te avisa el día de abonar y te prepara el día anterior para que no te sorprenda el monto.',
    priceCop: 9900, days: 364, effect: 'deposit', section: 'Ahorro',
    params: [{ key: 'base', label: 'Valor base por semana', def: 1000, min: 500, max: 50000 }],
    goal: (q) => ({ title: 'Reto de las 52 semanas', target: q.base * 1378 }),
    day(n, q) {
      const w = weekOf(n), d = dow(n);
      if (d === 0) return { title: `Semana ${w}: abona ${money(w * q.base)}`, detail: `Hoy toca el abono de la semana ${w} de 52. Llevas ${money(q.base * ((w - 1) * w) / 2)} y con este abono sumas ${money(q.base * (w * (w + 1)) / 2)}. ${pick(TIPS, w)}`, amount: w * q.base };
      if (d === 6) return { title: 'Prepárate para el abono de mañana', detail: `Mañana abonas ${money((w + 1) * q.base)}. Sepáralo hoy para no improvisar. Si vas a pasar de semana, ${pick(TIPS, w + 3).toLowerCase()}` };
      return { title: 'Hoy no abonas', detail: `Esta semana (${w}) ya tienes tu abono definido. Hoy solo cuida tus gastos: anota lo que gastes en NEXORA. ${pick(TIPS, n)}` };
    },
  };
}

function alcancia90() {
  return {
    key: 'alcancia-90-dias', type: 'finanzas', title: 'Alcancía de 90 días', emoji: '🐷',
    tagline: 'Una cantidad fija todos los días durante 90 días. Simple y constante.',
    description: 'Eliges cuánto ahorrar por día y NEXORA te lo recuerda 90 días seguidos. Cada día marcado se suma a tu meta. Ideal para quien quiere un método sin matemáticas.',
    priceCop: 6900, days: 90, effect: 'deposit', section: 'Ahorro',
    params: [{ key: 'daily', label: 'Ahorro por día', def: 5000, min: 1000, max: 200000 }],
    goal: (q) => ({ title: 'Alcancía de 90 días', target: q.daily * 90 }),
    day(n, q) {
      const hito = n % 30 === 0 ? ` ¡Cumpliste ${n / 30} mes${n === 30 ? '' : 'es'}! Llevas ${money(q.daily * n)}.` : n % 7 === 0 ? ` Semana completada: llevas ${money(q.daily * n)}.` : '';
      return { title: `Guarda ${money(q.daily)} hoy`, detail: `Día ${n} de 90.${hito} ${pick(TIPS, n)}`, amount: q.daily };
    },
  };
}

function fondoEmergencia() {
  return {
    key: 'fondo-emergencia-24', type: 'finanzas', title: 'Fondo de emergencia en 24 semanas', emoji: '🛟',
    tagline: 'Junta el equivalente a 3 meses de gastos con un abono semanal.',
    description: 'Dime cuánto gastas al mes y NEXORA calcula el abono semanal para juntar 3 meses de gastos en 24 semanas. Cada semana te avisa el día de abonar y cuánto te falta.',
    priceCop: 12900, days: 168, effect: 'deposit', section: 'Ahorro',
    params: [{ key: 'monthly', label: 'Tus gastos mensuales', def: 1500000, min: 300000, max: 30000000 }],
    goal: (q) => ({ title: 'Fondo de emergencia', target: Math.ceil((q.monthly * 3) / 24 / 100) * 100 * 24 }),
    day(n, q) {
      const weekly = Math.ceil((q.monthly * 3) / 24 / 100) * 100, w = weekOf(n), d = dow(n);
      if (d === 0) return { title: `Semana ${w}: abona ${money(weekly)}`, detail: `Abono ${w} de 24. Con este quedas en ${money(weekly * w)} de ${money(weekly * 24)}. Guárdalo en una cuenta aparte, separada de tu dinero del día a día.`, amount: weekly };
      const edu = [
        'Un fondo de emergencia es para imprevistos reales (salud, perder ingresos, daños), no para ofertas.',
        'Guárdalo donde sea fácil sacarlo pero difícil gastarlo por impulso.',
        'Tres meses de gastos es una primera meta; luego puedes subir a seis.',
        'Si usas el fondo, repón primero eso antes de otras metas.',
      ];
      return { title: 'Hoy no abonas', detail: pick(edu, w + d) + ` Esta semana (${w}) tu abono ya está definido.` };
    },
  };
}

function ahorro503020() {
  return {
    key: 'regla-50-30-20', type: 'finanzas', title: 'Método 50/30/20 en 30 días', emoji: '🧮',
    tagline: 'Divide tu ingreso: 50 % necesidades, 30 % deseos, 20 % ahorro. NEXORA te guía el mes.',
    description: 'Ingresas lo que ganas al mes y el plan calcula cuánto cabe en necesidades, deseos y ahorro. Cada día ahorras la parte diaria del 20 % y sigues una micro-tarea para ordenar tu plata.',
    priceCop: 7900, days: 30, effect: 'deposit', section: 'Ahorro',
    params: [{ key: 'income', label: 'Tu ingreso mensual', def: 2000000, min: 500000, max: 100000000 }],
    goal: (q) => ({ title: 'Ahorro 20 % del mes', target: Math.round((q.income * 0.2) / 30) * 30 }),
    day(n, q) {
      const daily = Math.round((q.income * 0.2) / 30), w = weekOf(n);
      const steps = {
        1: ['Anota tus ingresos y tus gastos fijos', 'Lista arriendo, servicios, transporte, mercado y deudas. Eso son tus necesidades.'],
        2: ['Clasifica tus gastos', 'Marca cada gasto como necesidad (lo que no puedes dejar de pagar) o deseo (lo que puedes recortar).'],
        3: ['Revisa que tus necesidades no pasen del 50 %', `Tu tope de necesidades es ${money(q.income * 0.5)} al mes. Si lo pasas, busca cuál puedes bajar.`],
        7: ['Revisión de la semana', 'Compara lo que gastaste con tus topes. Ajusta sin culpa.'],
        14: ['Revisión de la semana 2', 'Mira dónde se fue más plata de la que pensabas. Esa es tu mejor oportunidad de ahorro.'],
        21: ['Revisión de la semana 3', 'Si vas bien, mantén el ritmo. Si te pasaste en deseos, baja el ritmo esta semana.'],
        30: ['Cierre del mes', `Compara tu ahorro (${money(daily * 30)}) con la meta. Define el ingreso del próximo mes y repite.`],
      };
      const [t, dtl] = steps[n] || [`Cuida tu tope de deseos: ${money(q.income * 0.3)} al mes`, `Día ${n} de 30 (semana ${w}). Antes de un gasto de deseo pregúntate si cabe en tu 30 %. ${pick(TIPS, n)}`];
      return { title: `${t} · ahorra ${money(daily)}`, detail: `${dtl} Tu ahorro de hoy: ${money(daily)} (parte diaria de tu 20 %).`, amount: daily };
    },
  };
}

const HORMIGA = [
  'Hoy lleva tu tinto o café de casa en vez de comprarlo.', 'Hoy no pidas domicilio: cocina algo simple.', 'Hoy no compres gaseosa ni snacks de tienda.',
  'Hoy usa transporte más barato o camina un tramo si puedes.', 'Hoy no compres nada por impulso en el supermercado: ve con lista.', 'Hoy lleva tu almuerzo.',
  'Hoy no compres cigarrillos, dulces o antojos del camino.', 'Hoy evita pagar comisión por retirar en un cajero ajeno: usa el tuyo.', 'Hoy revisa suscripciones y cancela una que no uses.',
  'Hoy toma agua de casa en vez de comprar botella.', 'Hoy no compres ropa ni accesorios en línea.', 'Hoy prepara tu desayuno en casa.', 'Hoy busca un plan gratis en lugar de uno de pago.',
  'Hoy no uses apps de domicilio.', 'Hoy lleva tus propias onces al trabajo o estudio.', 'Hoy revisa el recibo de un servicio: ¿puedes bajar el consumo?', 'Hoy compra solo lo de la lista, sin extras.',
  'Hoy cambia una salida de pago por una caminata o una llamada.', 'Hoy anota cada gasto, incluso el más pequeño.', 'Hoy no compres café ni postre fuera de casa.', 'Último día: ¡mira cuánto juntaste y decide cuál hábito conservas!',
];

function hormiga21() {
  return {
    key: 'reto-gasto-hormiga-21', type: 'finanzas', title: 'Reto 21 días contra el gasto hormiga', emoji: '🐜',
    tagline: 'Un reto distinto cada día para frenar los gastos pequeños que se escapan sin notarlos.',
    description: 'Durante 21 días recibes un reto concreto para evitar un gasto pequeño. Cuando lo cumples marcas el día y NEXORA suma lo que te ahorraste a tu meta. Al final sabrás qué gastos hormiga te pesan más.',
    priceCop: 7900, days: 21, effect: 'deposit', section: 'Ahorro',
    params: [{ key: 'daily', label: 'Lo que ahorras al evitar el gasto', def: 5000, min: 1000, max: 100000 }],
    goal: (q) => ({ title: 'Reto gasto hormiga 21 días', target: q.daily * 21 }),
    day(n, q) {
      return { title: HORMIGA[n - 1], detail: `Día ${n} de 21. Si lo cumples, marca el día: se suman ${money(q.daily)} a tu meta. Si hoy no pudiste, no pasa nada: puedes ponerte al día mañana.`, amount: q.daily };
    },
  };
}

function deudas90() {
  const weeks = [
    ['Mira todas tus deudas de frente', 'Anótalas en NEXORA → Deudas: cuánto debes, cuota, día de pago y tasa. No juzgues: solo ordena.'],
    ['Entiende lo que pagas', 'Busca la tasa de cada deuda. La que tiene el interés más alto es la que más te cuesta cada mes.'],
    ['Elige tu método', 'Avalancha: paga primero la de mayor interés (ahorras más). Bola de nieve: paga primero la de menor saldo (te motiva más).'],
    ['Recorta para abonar extra', 'Elige un gasto de deseo que puedas pausar y destina ese dinero a abonar extra a tu deuda objetivo.'],
    ['Habla con tus acreedores', 'Pregunta por reducir la tasa, unificar o ampliar plazo si estás ahogado. Pedirlo no cuesta nada.'],
    ['Evita deuda nueva', 'Define una regla: sin nuevas compras a cuotas hasta terminar la primera deuda.'],
    ['Primera revisión', 'Compara tu saldo de hoy con el del inicio en Deudas. Celebra el avance.'],
    ['Automatiza', 'Programa el pago de tus cuotas para que nunca te lleguen mora ni cargos.'],
    ['Ataca la deuda objetivo', 'Paga cuota + el extra que definiste a la deuda objetivo. Las demás, solo el mínimo.'],
    ['Sube un poco tus ingresos', 'Piensa en una venta pequeña, un servicio o una hora extra para acelerar el pago.'],
    ['Segunda revisión', 'Actualiza saldos en Deudas y mira cuántos meses te quedan.'],
    ['Cuando liquides una, rueda su cuota', 'Pasa lo que pagabas a la siguiente deuda: ese “efecto bola de nieve” acelera todo.'],
    ['Cierre de 90 días', 'Revisa cuánto bajó tu deuda total. Fija tu siguiente meta: terminar, ahorrar o invertir.'],
  ];
  return {
    key: 'ordena-tus-deudas-90', type: 'finanzas', title: 'Plan de 90 días para ordenar tus deudas', emoji: '🧭',
    tagline: 'Una acción por semana y un recordatorio diario para tomar el control de lo que debes.',
    description: 'Un plan de 13 semanas para pasar del desorden a tener claro cuánto debes, qué pagar primero y cómo terminar. Se conecta con el módulo Deudas de NEXORA para ver cómo baja tu saldo.',
    priceCop: 14900, days: 91, effect: 'none', section: 'Deudas',
    params: [],
    goal: null,
    day(n) {
      const w = weekOf(n), d = dow(n), [t, dtl] = weeks[w - 1];
      if (d === 0) return { title: `Semana ${w}: ${t}`, detail: `${dtl} Ve a NEXORA → Deudas para hacerlo.` };
      return { title: `Sigue con: ${t}`, detail: `Día ${d + 1} de la semana ${w}. ${dtl} Dedícale 10 minutos hoy.` };
    },
  };
}

// ---------------------------------------------------------------- EJERCICIO
function plancha30() {
  return {
    key: 'reto-plancha-30', type: 'fitness', title: 'Reto de plancha 30 días', emoji: '💪',
    tagline: 'Fortalece el abdomen y la espalda con tres series diarias que aumentan poco a poco.',
    description: 'Cada día tienes tres series de plancha con un tiempo que sube gradualmente. Hay días de descanso activo y un día final de prueba. Cada día marcado queda registrado en tu sección Fitness.',
    priceCop: 6900, days: 30, effect: 'workout', section: 'Fitness', params: [], goal: null,
    day(n) {
      if (n % 7 === 0) return { title: 'Descanso activo', detail: 'Camina 15 a 20 minutos y estira cuello, hombros, espalda baja y piernas 5 minutos. Hoy el cuerpo se recupera.', rest: true };
      if (n === 30) return { title: 'Día de prueba: tu plancha más larga', detail: `Haz una sola plancha, la más larga que logres con buena postura. Anota el tiempo y compáralo con el primer día (20 segundos). ${SAFE}` };
      const rests = Math.floor(n / 7), sec = Math.min(100, 20 + (n - rests - 1) * 3);
      return { title: `3 series de plancha de ${sec} segundos`, detail: `Descansa 45 segundos entre series. Codos bajo los hombros, cuerpo en línea, abdomen firme y respiración tranquila. Si pierdes la postura, para y descansa. ${SAFE}` };
    },
  };
}

const CASA = {
  A: ['Sentadillas', 'Zancadas alternas', 'Puente de glúteos', 'Plancha corta'],
  B: ['Flexiones inclinadas (manos en una silla)', 'Fondos de tríceps en silla', 'Remo con mochila cargada', 'Superman (espalda)'],
  C: ['Sentadilla + salto suave', 'Escaladores lentos', 'Paso lateral con sentadilla', 'Abdominal bicicleta'],
};
function casa4() {
  return {
    key: 'rutina-casa-4-semanas', type: 'fitness', title: 'Rutina en casa sin equipo: 4 semanas', emoji: '🏠',
    tagline: 'Tres entrenamientos por semana, sin pesas, con días de caminata y descanso.',
    description: 'Un programa de 28 días para ponerte en forma en casa. Alterna tres entrenamientos (piernas, empuje y cuerpo completo) con caminatas y descanso, y sube las repeticiones cada semana. Cada día queda registrado en Fitness.',
    priceCop: 12900, days: 28, effect: 'workout', section: 'Fitness', params: [], goal: null,
    day(n) {
      const w = weekOf(n), d = dow(n), reps = 8 + (w - 1) * 2;
      const circuit = (k, name) => ({ title: `Entrenamiento ${name}`, detail: `Calentamiento 3 min (marcha en el lugar y círculos de brazos). Luego ${w < 3 ? 3 : 4} rondas: ${CASA[k].map((e) => `${e} × ${reps}`).join(', ')}. Descansa 40 segundos entre ejercicios. Termina estirando 3 minutos. ${SAFE}` });
      if (d === 0) return circuit('A', 'A: piernas y abdomen');
      if (d === 2) return circuit('B', 'B: empuje y espalda');
      if (d === 4) return circuit('C', 'C: cuerpo completo');
      if (d === 1 || d === 5) return { title: 'Caminata activa', detail: `Camina ${20 + w * 5} minutos a paso ligero. Si puedes, hazlo al aire libre.`, rest: true };
      return { title: 'Descanso', detail: 'Hoy descansa. Toma agua, duerme bien y, si quieres, haz 5 minutos de estiramientos suaves.', rest: true };
    },
  };
}

function caminar21() {
  return {
    key: 'camina-21-dias', type: 'fitness', title: 'Camina 21 días: de 15 a 45 minutos', emoji: '🚶',
    tagline: 'El plan más suave para volver a moverte: caminatas que aumentan poco a poco.',
    description: 'Ideal si estás empezando o retomando. Cada día tienes una caminata con duración definida que sube cada tres días. Sin equipo y sin presión: lo importante es la constancia. Cada caminata queda registrada en Fitness.',
    priceCop: 4900, days: 21, effect: 'workout', section: 'Fitness', params: [], goal: null,
    day(n) {
      const min = 15 + Math.floor((n - 1) / 3) * 5;
      if (n % 7 === 0) return { title: `Caminata suave de ${Math.round(min / 2)} minutos`, detail: 'Hoy más suave: una caminata corta para recuperar. Disfruta el paisaje.', rest: true };
      return { title: `Camina ${min} minutos`, detail: `Día ${n} de 21. Camina a un ritmo en el que puedas hablar pero no cantar. Usa calzado cómodo y lleva agua. ${SAFE}` };
    },
  };
}

const RUN = { 1: [6, 1, 2], 2: [6, 2, 2], 3: [5, 3, 2], 4: [4, 5, 2], 5: [3, 8, 2], 6: [2, 12, 2] };
function correr8() {
  return {
    key: 'empieza-a-correr-8-semanas', type: 'fitness', title: 'Empieza a correr en 8 semanas', emoji: '🏃',
    tagline: 'Alterna trote y caminata hasta correr 30 minutos seguidos, tres días por semana.',
    description: 'Un plan progresivo para quien nunca ha corrido (o lo dejó hace tiempo). Tres salidas por semana alternando trote y caminata, que se van acercando a correr de corrido. Cada salida queda registrada en Fitness.',
    priceCop: 14900, days: 56, effect: 'workout', section: 'Fitness', params: [], goal: null,
    day(n) {
      const w = weekOf(n), d = dow(n);
      if (d === 0 || d === 2 || d === 4) {
        if (w <= 6) { const [r, t, c] = RUN[w]; return { title: `Salida de ${r} × (${t} min trote + ${c} min caminata)`, detail: `Empieza caminando 5 minutos. Luego repite ${r} veces: trota ${t} minuto${t === 1 ? '' : 's'} suave y camina ${c}. Termina caminando 5 minutos y estirando. Trota a un ritmo en el que puedas hablar. ${SAFE}` }; }
        const mins = w === 7 ? 20 : 30;
        return { title: `Trota ${mins} minutos seguidos`, detail: `Calienta caminando 5 minutos. Trota ${mins} minutos a ritmo suave y constante; si necesitas, camina 1 minuto y sigue. Termina caminando y estirando. ${SAFE}` };
      }
      if (d === 6) return { title: 'Descanso completo', detail: 'Descansa y toma agua. Tu cuerpo se adapta en los días de descanso.', rest: true };
      return { title: 'Descanso o caminata ligera', detail: 'Si quieres, camina 20 minutos suaves. Si estás cansado, descansa.', rest: true };
    },
  };
}

// ---------------------------------------------------------------- HÁBITOS, ESTUDIO, COMIDA
function habitos21() {
  const sets = [
    ['Toma 8 vasos de agua', 'Deja una botella visible desde la mañana y tómala completa antes de la noche.'],
    ['Acuéstate a una hora fija', 'Elige una hora y apaga pantallas 30 minutos antes. Dormir parejo mejora tu energía.'],
    ['Muévete 20 minutos', 'Camina, baila o estira. Lo importante es moverte sin excusas.'],
  ];
  return {
    key: 'habitos-21-dias', type: 'habitos', title: 'Reto 21 días: agua, sueño y movimiento', emoji: '🌱',
    tagline: 'Tres hábitos pequeños que se suman cada semana hasta formar una rutina.',
    description: 'Semana 1: agua. Semana 2: agua + sueño. Semana 3: agua + sueño + movimiento. Cada día marcado queda en tu sección Hábitos y suma a tu racha.',
    priceCop: 4900, days: 21, effect: 'habit', section: 'Hábitos', params: [], goal: null,
    day(n) {
      const w = weekOf(n), todays = sets.slice(0, w);
      return { title: todays.map((s) => s[0]).join(' · '), detail: `Día ${n} de 21 (semana ${w}). ${todays.map((s) => s[1]).join(' ')} Marca el día cuando lo cumplas.` };
    },
  };
}

function estudio30() {
  const wk = {
    1: ['Organiza tu plan', 'Define qué vas a estudiar, divide el tema en partes y elige un horario fijo y un lugar sin distracciones.'],
    2: ['Estudia con bloques', 'Usa bloques de 25 minutos de estudio y 5 de pausa. Sin celular en la mesa.'],
    3: ['Repasa en intervalos', 'Hoy repasa lo de hace 1, 3 y 7 días. Explicarlo en voz alta sin mirar tus apuntes cuenta como repaso.'],
    4: ['Practica como en el examen', 'Resuelve ejercicios o preguntas sin apuntes y mide tu tiempo. Corrige tus errores.'],
  };
  return {
    key: 'estudio-30-dias', type: 'estudios', title: 'Plan de estudio de 30 días', emoji: '📚',
    tagline: 'Hábito, bloques de concentración y repaso espaciado para aprender de verdad.',
    description: 'Un mes para armar tu hábito de estudio: primero organizas, luego estudias en bloques, después repasas con intervalos y terminas practicando como en la evaluación. Cada día marcado se registra como sesión en Aprendizaje.',
    priceCop: 9900, days: 30, effect: 'study', section: 'Aprendizaje',
    params: [{ key: 'minutes', label: 'Minutos de estudio por día', def: 45, min: 15, max: 240 }], goal: null,
    day(n, q) {
      const w = Math.min(4, weekOf(n));
      if (n % 7 === 0) return { title: 'Repaso semanal', detail: `Repasa todo lo de esta semana en ${q.minutes} minutos: anota 5 ideas clave y 3 dudas para resolver la próxima semana.` };
      if (n === 30) return { title: 'Evaluación final', detail: `Hoy haz una prueba completa de ${q.minutes} minutos sin apuntes. Revisa dónde fallaste y decide qué seguirás reforzando.` };
      return { title: `${wk[w][0]} · ${q.minutes} min`, detail: `Día ${n} de 30. ${wk[w][1]}` };
    },
  };
}

const MENU = [
  ['Huevos con arepa y café', 'Lentejas con arroz y ensalada', 'Sopa de verduras con pollo desmenuzado'],
  ['Avena con banano', 'Pollo guisado con papa y arroz', 'Arepa con queso y huevo'],
  ['Pan con huevo y fruta', 'Frijoles con arroz, plátano y ensalada', 'Crema de ahuyama'],
  ['Changua o caldo de costilla', 'Arroz con pollo y vegetales', 'Tortilla de verduras con arroz'],
  ['Batido de fruta con avena', 'Pasta con salsa casera y atún', 'Sopa de lentejas con pan'],
  ['Arepa con huevo y tomate', 'Pescado al horno con papa y ensalada', 'Sándwich de pollo desmenuzado'],
  ['Calentado con huevo', 'Sancocho sencillo', 'Fruta con yogur y granola'],
];
function menu14() {
  return {
    key: 'menu-economico-14-dias', type: 'nutricion', title: 'Menú económico de 14 días', emoji: '🍲',
    tagline: 'Qué cocinar cada día de dos semanas, con ingredientes baratos y fáciles de conseguir.',
    description: 'Dos semanas de desayuno, almuerzo y cena con ingredientes comunes y económicos, pensados para ahorrar en el mercado y no improvisar cada día. El plan te dice qué toca hoy y te recuerda planear tu mercado.',
    priceCop: 7900, days: 14, effect: 'none', section: 'Alimentación', params: [], goal: null,
    day(n) {
      const [d, a, c] = MENU[(n - 1) % 7];
      const extra = n === 1 || n === 8 ? ' Hoy haz tu lista de mercado de la semana en NEXORA → Alimentación, y compra solo lo de la lista.' : n % 7 === 0 ? ' Hoy revisa qué sobró en la nevera y úsalo antes de comprar más.' : '';
      return { title: `Hoy toca: ${a}`, detail: `Desayuno: ${d}. Almuerzo: ${a}. Cena: ${c}.${extra} Cocina porciones para dos comidas y congela lo que no vayas a usar.` };
    },
  };
}

// ---------------------------------------------------------------- CALORÍAS (usan lib/health.js: cada día queda con minutos y NEXORA calcula las kcal)
const minutesFor = (met, kcal, kg) => Math.max(10, Math.round(kcal / (met * kg / 60) / 5) * 5);
const BURN = [['Caminata rápida', 4.3], ['Bicicleta', 7.5], ['Baile', 5.5], ['Trote suave', 7], ['Pesas', 5], ['HIIT en casa', 8]];
function quema14() {
  return {
    key: 'quema-calorias-14', type: 'fitness', title: 'Quema tus calorías: 14 días a tu meta', emoji: '🔥',
    tagline: 'Dime cuántas calorías quieres quemar al día y NEXORA arma la actividad y los minutos exactos.',
    description: 'Eliges tu meta diaria de calorías y tu peso. Cada día el plan te propone una actividad distinta (caminata, bicicleta, baile, trote, pesas, HIIT) con los minutos necesarios para llegar a tu meta. Al marcarlo queda en Fitness con sus calorías calculadas, y un día a la semana descansas.',
    priceCop: 8900, days: 14, effect: 'workout', section: 'Fitness',
    params: [{ key: 'kcal', label: 'Calorías a quemar por día', def: 300, min: 100, max: 900 }, { key: 'kg', label: 'Tu peso en kg', def: 70, min: 35, max: 200 }], goal: null,
    day(n, q) {
      if (n % 7 === 0) return { title: 'Descanso activo', detail: 'Hoy descansa: camina suave 15 minutos y estira. Tu cuerpo también quema calorías recuperándose.', rest: true };
      const [name, met] = BURN[(n - 1) % BURN.length], min = minutesFor(met, q.kcal, q.kg);
      return { title: `${name}: ${min} minutos`, detail: `Día ${n} de 14. ${min} minutos de ${name.toLowerCase()} queman cerca de ${q.kcal} kcal con ${q.kg} kg. Al marcarlo, NEXORA lo suma a tus calorías quemadas de Fitness. ${SAFE}`, activity: name, minutes: min };
    },
  };
}

const SPLIT = [['Desayuno', 0.25], ['Almuerzo', 0.35], ['Merienda', 0.15], ['Cena', 0.25]];
const KTIPS = [
  'Llena la mitad del plato con verduras: ocupa espacio y casi no suma calorías.',
  'Las bebidas azucaradas suman calorías que no sacian. Cambia una por agua hoy.',
  'Come despacio: la saciedad tarda unos 20 minutos en llegar.',
  'Incluye proteína en cada comida (huevo, pollo, legumbres): te mantiene lleno más tiempo.',
  'Planea la merienda para no llegar con hambre extrema a la cena.',
  'Los fritos y las salsas esconden muchas calorías: pide o cocina al horno cuando puedas.',
  'Un día no define el plan. Si te pasaste, vuelve a tu meta en la siguiente comida.',
];
function calorias30() {
  return {
    key: 'control-calorias-30', type: 'nutricion', title: 'Control de calorías: 30 días', emoji: '🥗',
    tagline: 'Tu meta diaria de calorías repartida por comida, con registro automático en Alimentación.',
    description: 'Fijas tu meta diaria y el plan te dice cuántas calorías te tocan en desayuno, almuerzo, merienda y cena. Registras lo que comes escribiéndolo normal ("2 huevos y arepa") y NEXORA calcula las calorías solo y te muestra cuánto llevas hoy. Marca cada día cuando lo cumplas.',
    priceCop: 9900, days: 30, effect: 'none', section: 'Alimentación',
    params: [{ key: 'kcal', label: 'Meta de calorías por día', def: 2000, min: 1200, max: 4000 }], goal: null,
    day(n, q) {
      const split = SPLIT.map(([m, f]) => `${m} ≈ ${Math.round(q.kcal * f / 10) * 10}`).join(' · ');
      const hito = n % 7 === 0 ? ' Semana completada: mira tu promedio y ajusta si hace falta.' : '';
      return { title: `Hoy: hasta ${q.kcal.toLocaleString('es-CO')} kcal`, detail: `Día ${n} de 30. Reparte así (kcal): ${split}. Registra cada comida en Alimentación y mira el total del día.${hito} Consejo: ${KTIPS[(n - 1) % KTIPS.length]}` };
    },
  };
}

function hiit4() {
  return {
    key: 'hiit-quema-grasa-4-semanas', type: 'fitness', title: 'HIIT en casa: 4 semanas', emoji: '⚡',
    tagline: 'Sesiones cortas e intensas que suben de 10 a 25 minutos, con las calorías calculadas.',
    description: 'Cuatro semanas de intervalos de alta intensidad sin equipo: cada sesión alterna esfuerzo y pausa y dura un poco más que la anterior. Tres sesiones por semana y caminata en los demás días. Cada sesión queda en Fitness con sus calorías estimadas según tu peso.',
    priceCop: 11900, days: 28, effect: 'workout', section: 'Fitness', params: [], goal: null,
    day(n) {
      const w = weekOf(n), d = dow(n), min = 10 + (w - 1) * 5;
      if (d === 0 || d === 2 || d === 4) return { title: `HIIT de ${min} minutos`, detail: `Calienta 3 minutos. Luego alterna ${30 + w * 5} segundos fuerte (saltos, sentadillas con salto, escaladores, burpees suaves) y ${40 - w * 5} segundos de pausa hasta completar ${min} minutos. Estira 3 minutos al final. ${SAFE}`, activity: 'HIIT', minutes: min };
      if (d === 6) return { title: 'Descanso', detail: 'Hoy descansa, toma agua y duerme bien: es cuando el cuerpo se adapta.', rest: true };
      return { title: 'Caminata de 20 minutos', detail: 'Camina a paso ligero 20 minutos. Recuperas sin parar del todo.', rest: true };
    },
  };
}

const PACKS = [reto30(), reto52(), alcancia90(), fondoEmergencia(), ahorro503020(), hormiga21(), deudas90(), plancha30(), casa4(), caminar21(), correr8(), habitos21(), estudio30(), menu14(), quema14(), calorias30(), hiit4()];
const BY_KEY = Object.fromEntries(PACKS.map((p) => [p.key, p]));

const get = (key) => BY_KEY[key] || null;

// Parámetros válidos del usuario (con tope y valor por defecto).
function resolveParams(pack, raw) {
  const out = {};
  (pack.params || []).forEach((q) => { const v = raw && raw[q.key] !== undefined && raw[q.key] !== '' ? Number(raw[q.key]) : q.def; out[q.key] = Number.isFinite(v) ? Math.round(clamp(v, q.min, q.max)) : q.def; });
  return out;
}

// Texto completo del plan (para "Mis compras" y la página del producto).
function syllabus(pack) {
  const p = resolveParams(pack, {});
  const lines = [`${pack.title}`, '', pack.tagline, '', `Duración: ${pack.days} días. Se activa solo al comprar y NEXORA te dice cada día qué hacer en la sección ${pack.section}.`, ''];
  const sample = [1, 2, 3, 7].filter((n) => n <= pack.days);
  lines.push('Así se ve:');
  sample.forEach((n) => { const t = pack.day(n, p); lines.push(`• Día ${n}: ${t.title}`); });
  return lines.join('\n');
}

// Día del plan (1..days) para una fecha, o null si aún no empieza. 'YYYY-MM-DD'.
function dayIndex(start, today) {
  const ms = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((ms(today) - ms(start)) / 86400000) + 1;
}

module.exports = { PACKS, get, resolveParams, syllabus, dayIndex, money };
