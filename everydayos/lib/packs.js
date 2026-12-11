// Planes guiados para vender en la Tienda. Al comprarlos se activan solos: NEXORA le dice al usuario
// qué hacer cada día y, al marcarlo, lo registra en la sección que corresponde (Ahorro, Fitness,
// Hábitos, Aprendizaje). Todo es puro: day(n, params) devuelve la tarea del día n sin tocar la base.
// El contenido es orientativo y propio; los de ejercicio no reemplazan a un profesional de la salud.

const MENUS = require('./menus');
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
    priceCop: 4900, days: 21, effect: 'workout', section: 'Fitness', params: [], goal: null, structured: true,
    day(n) {
      const min = 15 + Math.floor((n - 1) / 3) * 5;
      if (n % 7 === 0) return { title: `Caminata suave de ${Math.round(min / 2)} minutos`, detail: 'Hoy más suave: una caminata corta para recuperar. Disfruta el paisaje.', rest: true };
      return { title: `Camina ${min} minutos`, detail: `Día ${n} de 21. Qué hacer: camina ${min} minutos seguidos. Cómo: empieza 3 minutos lento, sube a un ritmo en el que puedas hablar pero no cantar y termina 2 minutos lento y estirando pantorrillas. Usa calzado cómodo y lleva agua. Cuándo: a la misma hora cada día, mejor en la mañana o al atardecer. Listo cuando: completaste los ${min} minutos. ${SAFE}` };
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
    ['Toma 8 vasos de agua', 'Son 2 litros: 2 vasos al despertar, 1 antes de cada comida (3), 2 en la tarde y 1 antes de dormir. Deja una botella visible desde la mañana.'],
    ['Acuéstate a una hora fija', 'Elige tu hora (por ejemplo 10:00 p. m.), apaga pantallas a las 9:30 y baja las luces. Meta: 7 a 8 horas de sueño. Pon una alarma que te avise para ir a la cama.'],
    ['Muévete 20 minutos', 'Camina a paso rápido, baila o haz estiramientos 20 minutos seguidos; mejor entre 5 y 7 p. m. o después del almuerzo. Si llueve, hazlo en casa con música.'],
  ];
  return {
    key: 'habitos-21-dias', type: 'habitos', title: 'Reto 21 días: agua, sueño y movimiento', emoji: '🌱',
    tagline: 'Tres hábitos pequeños que se suman cada semana hasta formar una rutina.',
    description: 'Semana 1: agua. Semana 2: agua + sueño. Semana 3: agua + sueño + movimiento. Cada día marcado queda en tu sección Hábitos y suma a tu racha.',
    priceCop: 4900, days: 21, effect: 'habit', section: 'Hábitos', params: [], goal: null,
    day(n) {
      const w = weekOf(n), todays = sets.slice(0, w);
      return { title: todays.map((s) => s[0]).join(' · '), detail: `Día ${n} de 21 (semana ${w}). Qué hacer hoy: ${todays.map((s) => s[0].toLowerCase()).join(', ')}. Cómo: ${todays.map((s) => s[1]).join(' ')} Listo cuando: cumpliste todo lo de hoy y marcas el día aquí (si hoy falló algo, retómalo mañana sin culpa).` };
    },
  };
}

const STUDY_DAYS = [
  ['Elige tu tema y tu meta', 'Escribe qué vas a aprender y qué sabrás hacer al terminar el mes (por ejemplo: "resolver 20 ejercicios de fracciones").'],
  ['Arma tu horario fijo', 'Elige una hora y un lugar sin ruido, y ponlos en tu calendario de NEXORA todos los días del plan.'],
  ['Reúne tu material', 'Junta libros, apuntes o enlaces en un solo lugar y descarta lo que no necesitas.'],
  ['Divide el tema en 10 partes', 'Haz una lista numerada de 10 partes, de la más fácil a la más difícil.'],
  ['Primer bloque: parte 1', 'Estudia la parte 1 en bloques de 25 minutos con 5 de pausa. Sin celular en la mesa.'],
  ['Segundo bloque: parte 2', 'Estudia la parte 2 en bloques de 25 minutos. Al terminar, resume lo aprendido en 5 líneas.'],
  ['Parte 3 y repaso de la 1', 'Estudia la parte 3 y dedica 10 minutos a repasar la parte 1 sin mirar los apuntes.'],
  ['Parte 4 con preguntas', 'Estudia la parte 4 y escribe 3 preguntas que podrían caer en una evaluación.'],
  ['Parte 5 y repaso de la 2', 'Estudia la parte 5 y repasa la parte 2 explicándola en voz alta.'],
  ['Parte 6 con ejemplos', 'Estudia la parte 6 y busca o inventa 2 ejemplos reales.'],
  ['Repaso de las partes 1 a 3', 'Sin apuntes, escribe todo lo que recuerdes de las partes 1, 2 y 3 y luego compáralo.'],
  ['Parte 7', 'Estudia la parte 7 en bloques de 25 minutos y subraya lo esencial.'],
  ['Parte 8 y repaso de la 4', 'Estudia la parte 8 y repasa la parte 4 respondiendo tus 3 preguntas.'],
  ['Parte 9', 'Estudia la parte 9 y haz un mapa mental con las ideas clave.'],
  ['Parte 10', 'Estudia la parte 10 y conecta con las anteriores: ¿cómo se relacionan?'],
  ['Primer simulacro', 'Resuelve 10 preguntas del tema sin apuntes y mide tu tiempo. Marca las que fallaste.'],
  ['Corrige tus errores', 'Estudia de nuevo solo las partes de las preguntas que fallaste ayer.'],
  ['Explica a otra persona', 'Explica 3 partes del tema a alguien en 10 minutos. Donde te trabes, vuelve a estudiar.'],
  ['Repaso de las partes 4 a 6', 'Sin apuntes, anota lo que recuerdes y completa con el material.'],
  ['Ejercicios difíciles', 'Resuelve los ejercicios más difíciles del tema y anota qué estrategia usaste.'],
  ['Repaso de las partes 7 a 10', 'Sin apuntes, anota lo que recuerdes y completa con el material.'],
  ['Segundo simulacro', 'Resuelve 15 preguntas sin apuntes y compara tu resultado con el primer simulacro.'],
  ['Refuerza tus 3 puntos más débiles', 'Estudia solo esos 3 puntos con ejemplos y ejercicios.'],
  ['Hoja resumen de una página', 'Resume todo el tema en una sola hoja y léela en voz alta.'],
  ['Repaso general guiado', 'Repasa tu hoja resumen y responde 10 preguntas al azar de todo el tema.'],
];
function estudio30() {
  return {
    key: 'estudio-30-dias', type: 'estudios', title: 'Plan de estudio de 30 días', emoji: '📚',
    tagline: 'Hábito, bloques de concentración y repaso espaciado para aprender de verdad.',
    description: 'Un mes para armar tu hábito de estudio, con un paso distinto cada día: organizas tu tema, lo divides en 10 partes, estudias una por día en bloques de 25 minutos, repasas con intervalos y terminas con simulacros. Cada día marcado se registra como sesión en Aprendizaje.',
    priceCop: 9900, days: 30, effect: 'study', section: 'Aprendizaje',
    params: [{ key: 'minutes', label: 'Minutos de estudio por día', def: 45, min: 15, max: 240 }], goal: null, structured: true,
    day(n, q) {
      if (n % 7 === 0) return { title: 'Repaso semanal', detail: `Día ${n} de 30. Qué hacer: repasa todo lo de esta semana. Cómo: sin apuntes, escribe 5 ideas clave y 3 dudas; luego resuelve las dudas con tu material. Cuándo: en tu horario fijo de estudio. Cuánto tiempo: ${q.minutes} minutos. Listo cuando: tienes 5 ideas y las 3 dudas resueltas o agendadas.` };
      if (n === 30) return { title: 'Evaluación final', detail: `Día 30 de 30. Qué hacer: prueba completa. Cómo: resuelve 20 preguntas del tema sin apuntes y mide el tiempo; revisa dónde fallaste. Cuándo: en tu horario fijo de estudio. Cuánto tiempo: ${q.minutes} minutos. Listo cuando: corregiste la prueba y decidiste qué seguirás reforzando.` };
      const [t, d] = STUDY_DAYS[(n - 1 - Math.floor(n / 7)) % STUDY_DAYS.length];
      return { title: `${t} · ${q.minutes} min`, detail: `Día ${n} de 30. Qué hacer: ${t}. Cómo: ${d} Cuándo: en tu horario fijo de estudio, con el celular lejos. Cuánto tiempo: ${q.minutes} minutos. Listo cuando: terminaste el paso y lo registras como sesión.` };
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
    tagline: 'Qué cocinar cada día, con cantidades y cómo prepararlo, usando ingredientes baratos y fáciles de conseguir.',
    description: 'Dos semanas de desayuno, almuerzo y cena con platos colombianos económicos. Cada día te dice qué cocinar, cuánto de cada ingrediente (en gramos y unidades) y cómo prepararlo en una línea, ajustado a tus calorías. Te recuerda hacer tu lista de mercado y aprovechar lo que sobra. Es orientativo y no reemplaza a un nutricionista.',
    priceCop: 7900, days: 14, effect: 'none', section: 'Alimentación', goal: null,
    params: [{ key: 'kcal', label: 'Calorías por día (si no sabes, deja 1.900)', def: 1900, min: 1400, max: 3000 }],
    day(n, q) {
      const d = MENUS.day(n, q.kcal, [['d', 0.3], ['a', 0.4], ['c', 0.3]]);
      const extra = n === 1 || n === 8 ? ' Hoy haz tu lista de mercado de la semana en NEXORA → Alimentación, y compra solo lo de la lista.' : n % 7 === 0 ? ' Hoy revisa qué sobró en la nevera y úsalo antes de comprar más.' : '';
      const a = d.meals.find((m) => m.slot === 'a');
      return { foods: d.foods, title: `Hoy toca: ${a.n}`, detail: `Día ${n} de 14. ${d.text} Total del día ≈ ${d.total.toLocaleString('es-CO')} kcal.${extra} Cocina porciones para dos comidas y congela lo que no vayas a usar.` };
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
    tagline: 'Qué comer cada día y en qué cantidad para llegar a tu meta de calorías, con registro automático.',
    description: 'Fijas tu meta diaria y cada día el plan te da el menú completo: qué comer en desayuno, almuerzo, merienda y cena, en qué cantidad (gramos y unidades) y cómo prepararlo, calculado para sumar tu meta. Es orientativo y no reemplaza a un nutricionista. Además registras lo que comes escribiéndolo normal ("2 huevos y arepa") y NEXORA calcula las calorías solo y te muestra cuánto llevas hoy. Marca cada día cuando lo cumplas.',
    priceCop: 9900, days: 30, effect: 'none', section: 'Alimentación',
    params: [{ key: 'kcal', label: 'Meta de calorías por día', def: 2000, min: 1200, max: 4000 }], goal: null,
    day(n, q) {
      const d = MENUS.day(n, q.kcal, SPLIT.map(([m, f]) => [{ Desayuno: 'd', Almuerzo: 'a', Merienda: 'm', Cena: 'c' }[m], f]));
      const hito = n % 7 === 0 ? ' Semana completada: mira tu promedio y ajusta si hace falta.' : '';
      return { foods: d.foods, title: `Hoy: ${d.total.toLocaleString('es-CO')} kcal (meta ${q.kcal.toLocaleString('es-CO')})`, detail: `Día ${n} de 30. ${d.text} Total del día ≈ ${d.total.toLocaleString('es-CO')} kcal. Registra lo que comas en Alimentación para ver tu total real.${hito} Consejo: ${KTIPS[(n - 1) % KTIPS.length]}` };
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

// ---------------------------------------------------------------- PLANES DE RUTINA (hogar, trabajo, viajes, objetivos, hábitos, estudio, finanzas)
// Fábrica: cada plan rota una lista de pasos diarios y, al marcar el día, deja un registro en su sección.
const STEPS_EXTRA = require('./packs-steps');
// Cuándo y cuánto por defecto según el tipo de plan (cada plan puede traer su propio when/mins).
const WHEN = { habit: 'Por la mañana, a la misma hora todos los días (si no puedes, antes de dormir).', study: 'En tu horario fijo de estudio, con el celular lejos.', item: 'Elige hoy una hora concreta, ponla en tu calendario de NEXORA y cúmplela (mejor en la tarde-noche).', workout: 'A la misma hora cada día, mejor en la mañana o 2 horas después de comer.', none: 'Elige hoy una hora concreta y ponla en tu calendario de NEXORA.' };
const MINS = { habit: 10, study: 30, item: 20, workout: 15, none: 15 };
function routine(o) {
  const steps = o.steps.concat(STEPS_EXTRA[o.key] || []);
  const when = o.when || WHEN[o.effect] || WHEN.none, mins = o.mins || MINS[o.effect] || 15;
  return {
    key: o.key, type: o.type, title: o.title, emoji: o.emoji, tagline: o.tagline, description: o.description,
    priceCop: o.price, days: o.days, effect: o.effect, module: o.module, section: o.section, params: o.params || [], goal: null, structured: true, steps,
    day(n, q) {
      if (o.restEvery && n % o.restEvery === 0) return { title: 'Día libre', detail: o.restText || 'Hoy descansa del plan. Repasa lo que llevas y celebra tu avance.', rest: true };
      const rests = o.restEvery ? Math.floor(n / o.restEvery) : 0; // los días libres no consumen un paso
      const st = steps[(n - 1 - rests) % steps.length];
      const [t, how, m, done] = st;
      const hito = n === o.days ? ' ¡Último día! Marca tu cierre y revisa cuánto lograste.' : n % 7 === 0 ? ` Semana ${weekOf(n)} completa: mira lo que ya cambió.` : '';
      const minutes = o.effect === 'study' ? ((q && q.minutes) || 30) : (m || mins);
      return { title: t, detail: `Día ${n} de ${o.days}. Qué hacer: ${t}. Cómo: ${how} Cuándo: ${when} Cuánto tiempo: unos ${minutes} minutos.${done ? ' Listo cuando: ' + done : ' Listo cuando: terminaste el paso y lo marcas aquí.'}${hito}` };
    },
  };
}
const ROUTINES = [
  routine({ key: 'casa-en-orden-30', type: 'hogar', title: 'Casa en orden: 30 días', emoji: '🏡', section: 'Familia y hogar', effect: 'item', module: 'hogar', price: 7900, days: 30, restEvery: 7,
    tagline: 'Quince minutos al día por zona y tu casa queda ordenada sin maratones de limpieza.',
    description: 'Cada día una zona distinta de la casa y una tarea de 15 minutos. Al terminar el mes tienes todo ordenado y un sistema de mantenimiento. Cada día marcado queda registrado en Familia y hogar.',
    steps: [['Cocina: nevera y despensa', 'Saca lo vencido, limpia una repisa y agrupa lo que usas junto.'], ['Baño: mueble y espejo', 'Limpia el lavamanos y el espejo, bota productos vacíos y ordena lo del día a día.'], ['Cuarto: ropa y cajones', 'Separa lo que ya no usas en una bolsa para donar y dobla el resto.'], ['Sala: superficies y cables', 'Despeja mesas, ordena cables y deja un solo lugar para el control y las llaves.'], ['Entrada y zapatos', 'Define dónde van zapatos, bolsos y llaves para no perderlos cada mañana.'], ['Papeles y documentos', 'Archiva facturas y papeles importantes; tira lo que ya no sirve.'], ['Revisión de gastos del hogar', 'Anota en NEXORA lo que pagas por servicios y detecta algo que puedas reducir.']] }),
  routine({ key: 'enfoque-21', type: 'trabajo', title: 'Enfoque profundo: 21 días', emoji: '🎯', section: 'Proyectos', effect: 'item', module: 'trabajo', price: 9900, days: 21,
    tagline: 'Aprende a trabajar sin distracciones: bloques de foco que crecen cada semana.',
    description: 'Tres semanas para entrenar la concentración: eliges tu tarea más importante cada día y la trabajas en bloques sin interrupciones que crecen de 25 a 60 minutos. Cada día queda como avance en Proyectos.',
    steps: [['Elige tu tarea clave y trabaja 25 minutos', 'Escribe la tarea más importante de hoy, silencia el celular y trabaja 25 minutos seguidos.'], ['Bloque de 25 min + pausa de 5', 'Haz dos bloques de 25 minutos con 5 de pausa. Cierra pestañas que no necesites.'], ['Planea mañana antes de dormir', 'Escribe las 3 tareas de mañana. Empezar con claridad ahorra la primera hora.'], ['Bloque de 40 minutos', 'Un solo bloque de 40 minutos en tu tarea más difícil, la primera cosa del día.'], ['Revisa correos solo 2 veces', 'Agrupa correos y mensajes en dos momentos fijos. El resto del tiempo, foco.'], ['Elimina una distracción', 'Quita notificaciones de una app que te interrumpe. Mide cuánto rindes hoy.'], ['Bloque de 60 minutos', 'Hoy una hora completa de trabajo profundo. Descansa 10 minutos al terminar.']] }),
  routine({ key: 'viaje-sin-estres-30', type: 'viajes', title: 'Prepara tu viaje sin estrés: 30 días', emoji: '🧳', section: 'Viajes', effect: 'item', module: 'viajes', price: 6900, days: 30, restEvery: 7,
    tagline: 'Presupuesto, reservas, documentos y maleta: cada día un paso para viajar tranquilo.',
    description: 'Un plan de 30 días que ordena todo lo que se olvida al viajar: destino y fechas, presupuesto, transporte, alojamiento, documentos, seguro, itinerario y maleta. Cada paso marcado queda en Viajes.',
    steps: [['Define destino y fechas', 'Elige destino, fechas posibles y con quién viajas. Escríbelo en Viajes.'], ['Fija el presupuesto total', 'Suma transporte, alojamiento, comidas, actividades y un 15% de imprevistos.'], ['Compara transporte', 'Mira al menos tres opciones de ida y vuelta y anota precio y horarios.'], ['Compara alojamiento', 'Busca zonas seguras y bien ubicadas; lee reseñas recientes.'], ['Revisa documentos', 'Verifica pasaporte o documento, vigencia y si el destino pide algo adicional.'], ['Consulta el clima y arma el itinerario', 'Anota 2 o 3 planes por día y deja espacio libre.'], ['Prepara maleta y salud', 'Haz tu lista de maleta, botiquín básico y copias de documentos.']] }),
  routine({ key: 'metas-que-se-cumplen-30', type: 'objetivos', title: 'Metas que se cumplen: 30 días', emoji: '🏁', section: 'Objetivos', effect: 'item', module: 'objetivos', price: 8900, days: 30, restEvery: 7,
    tagline: 'Convierte un deseo en una meta medible, con pasos y fecha, y avanza cada día.',
    description: 'Elegirás una meta, la volverás medible, la dividirás en pasos pequeños y revisarás tu avance cada semana. Cada día marcado queda en Objetivos.',
    steps: [['Escribe la meta que más quieres', 'Una sola. Escribe por qué te importa y cómo sabrás que la lograste.'], ['Hazla medible y ponle fecha', 'Cambia “quiero mejorar” por un número y una fecha concreta.'], ['Divídela en 5 pasos', 'Lista cinco pasos pequeños; el primero debe tomar menos de 30 minutos.'], ['Haz el primer paso', 'Hazlo hoy, sin esperar el momento perfecto.'], ['Quita un obstáculo', 'Piensa qué te frenará y deja resuelto un plan B.'], ['Cuéntaselo a alguien', 'Compartir tu meta con alguien te compromete.'], ['Revisa y ajusta', 'Mira qué avanzaste esta semana y qué cambiarías.']] }),
  routine({ key: 'manana-productiva-21', type: 'habitos', title: 'Mañanas productivas: 21 días', emoji: '🌅', section: 'Hábitos', effect: 'habit', price: 4900, days: 21,
    tagline: 'Una rutina simple de mañana que cambia el resto de tu día.',
    description: 'Tres semanas para armar tu mañana: despertar a hora fija, agua, movimiento, definir tus tres prioridades y empezar sin el celular. Cada día marcado suma a tu racha en Hábitos.',
    steps: [['Levántate a tu hora fija y toma agua', 'Pon la alarma lejos de la cama y toma un vaso de agua apenas te levantes.'], ['Sin celular los primeros 20 minutos', 'Antes de revisar mensajes, usa ese rato para ti.'], ['Muévete 5 minutos', 'Estira o camina un poco para activar el cuerpo.'], ['Define tus 3 prioridades', 'Escribe las tres cosas que harían tu día un éxito.'], ['Desayuna sin pantallas', 'Come con calma y sin pantallas.'], ['Empieza por lo más difícil', 'Dedica la primera hora a tu prioridad número uno.'], ['Prepara la mañana de mañana', 'Deja lista la ropa y tus 3 prioridades antes de dormir.']] }),
  routine({ key: 'detox-digital-14', type: 'habitos', title: 'Desintoxicación digital: 14 días', emoji: '📵', section: 'Hábitos', effect: 'habit', price: 4900, days: 14,
    tagline: 'Recupera tiempo y atención reduciendo el celular poco a poco.',
    description: 'Catorce días de pequeños límites: notificaciones, redes, pantalla de noche y momentos sin celular. Cada día marcado suma a tu racha de Hábitos.',
    steps: [['Mide tu tiempo de pantalla', 'Mira cuánto usas el celular hoy y anota el número. Es tu punto de partida.'], ['Apaga notificaciones de redes', 'Deja solo las de llamadas y mensajes importantes.'], ['Comida sin celular', 'Come hoy sin pantallas.'], ['Redes sociales con límite', 'Límite de 30 minutos en tu app más usada.'], ['Una hora antes de dormir, sin pantallas', 'Lee, estira o conversa en vez de mirar el celular.'], ['Paseo sin celular', 'Sal 20 minutos sin llevar el teléfono, o déjalo en silencio.'], ['Revisa tu avance', 'Compara tu tiempo de pantalla con el primer día y decide tu regla permanente.']] }),
  routine({ key: 'sueno-reparador-14', type: 'habitos', title: 'Sueño reparador: 14 días', emoji: '🌙', section: 'Hábitos', effect: 'habit', price: 4900, days: 14,
    tagline: 'Duerme mejor con una rutina de noche sencilla y constante.',
    description: 'Dos semanas para mejorar tu sueño: hora fija, cena ligera, luz baja, sin pantallas y un ritual de calma. Cada noche marcada suma a tu racha en Hábitos. No reemplaza la consulta médica si tienes insomnio persistente.',
    steps: [['Fija tu hora de acostarte', 'Elige una hora y mantenla también el fin de semana.'], ['Cena ligera y sin cafeína tarde', 'Evita café y comidas pesadas en las 3 horas antes de dormir.'], ['Baja las luces', 'Una hora antes, luz tenue y sin pantallas brillantes.'], ['Ritual de calma', 'Ducha tibia, lectura o respiración lenta 5 minutos.'], ['Cuarto oscuro y fresco', 'Revisa que tu cuarto sea oscuro, silencioso y fresco.'], ['Anota lo pendiente', 'Escribe lo que te preocupa para dejar la cabeza libre.'], ['Levántate a la misma hora', 'Aunque hayas dormido poco, mantén la hora para ajustar tu reloj interno.']] }),
  routine({ key: 'ingles-diario-30', type: 'estudios', title: 'Inglés diario: 30 días', emoji: '🗣️', section: 'Aprendizaje', effect: 'study', price: 9900, days: 30, restEvery: 7,
    tagline: 'Una práctica distinta cada día: vocabulario, escucha, lectura y conversación.',
    description: 'Un plan de 30 días con práctica corta y variada: vocabulario, escucha, lectura, escritura y habla. Cada sesión marcada queda registrada en Aprendizaje con tus minutos.',
    params: [{ key: 'minutes', label: 'Minutos de práctica por día', def: 20, min: 10, max: 120 }],
    steps: [['Vocabulario: 10 palabras nuevas', 'Aprende 10 palabras de un tema y escribe una frase con cada una.'], ['Escucha: un video corto con subtítulos', 'Mira un video de 5 minutos, primero con subtítulos y luego sin ellos.'], ['Lectura: un artículo corto', 'Lee un texto sencillo y subraya lo que no entiendas.'], ['Escritura: 5 oraciones sobre tu día', 'Escribe sobre lo que hiciste hoy, aunque sea simple.'], ['Habla en voz alta', 'Grábate 1 minuto presentándote y vuélvelo a escuchar.'], ['Repaso de la semana', 'Repasa las palabras de los días anteriores sin mirar.']] }),
  routine({ key: 'auditoria-gastos-14', type: 'finanzas', title: 'Auditoría de tus gastos: 14 días', emoji: '🔍', section: 'Finanzas', effect: 'none', price: 7900, days: 14,
    tagline: 'Descubre en qué se va tu plata y recorta lo que no te aporta.',
    description: 'Catorce días de revisión guiada: registrar gastos, clasificar, encontrar suscripciones olvidadas, comparar servicios y fijar un presupuesto realista. Los pasos te llevan a registrar y revisar en la sección Finanzas.',
    steps: [['Anota todos tus gastos de hoy', 'Registra cada gasto en Finanzas, incluso el más pequeño.'], ['Clasifica por categoría', 'Revisa tus categorías y mira cuál pesa más.'], ['Lista tus suscripciones', 'Escribe todo lo que se cobra solo cada mes y cuánto cuesta.'], ['Cancela una que no uses', 'Elige una suscripción que no uses y cancélala hoy.'], ['Compara un servicio', 'Compara el precio de internet, celular o seguro con otra oferta.'], ['Detecta tus gastos hormiga', 'Busca gastos diarios pequeños y súmalos al mes.'], ['Fija un presupuesto realista', 'Con lo aprendido, define un tope por categoría en Finanzas → Presupuestos.']] }),
  routine({ key: 'familia-unida-30', type: 'hogar', title: 'Tiempo en familia: 30 días', emoji: '👨‍👩‍👧', section: 'Familia y hogar', effect: 'item', module: 'hogar', price: 6900, days: 30, restEvery: 7,
    tagline: 'Un gesto sencillo cada día para conectar con quienes más quieres.',
    description: 'Cada día una actividad corta para compartir en familia: comidas sin celular, juegos, tareas compartidas, conversaciones y salidas económicas. Cada día marcado queda en Familia y hogar.',
    steps: [['Comida juntos sin pantallas', 'Compartan una comida sin celulares ni televisión y pregunten cómo les fue.'], ['Juego de mesa o de cartas', 'Veinte minutos de juego para reír juntos.'], ['Tarea compartida', 'Hagan juntos una tarea de casa con música.'], ['Pregunta del día', 'Cada uno cuenta lo mejor y lo más difícil de su día.'], ['Paseo cerca de casa', 'Caminen 20 minutos por el barrio o un parque.'], ['Cocinar algo juntos', 'Preparen una receta sencilla entre todos.']] }),
];

// Planes extra: precios bajos (3.900 a 7.900 COP). Misma fábrica: cada día un paso y, al marcarlo, queda en su sección.
function desayunos14() {
  return {
    key: 'desayunos-saludables-14', type: 'nutricion', title: 'Desayunos saludables y baratos: 14 días', emoji: '🥣',
    tagline: 'Un desayuno distinto cada día, con cantidades y cómo prepararlo.',
    description: 'Catorce desayunos con ingredientes comunes y económicos. Cada día te dice qué preparar, cuánto de cada cosa y cómo hacerlo, ajustado a las calorías que quieres en tu desayuno. Es orientativo y no reemplaza a un nutricionista.',
    priceCop: 5900, days: 14, effect: 'none', section: 'Alimentación', goal: null,
    params: [{ key: 'kcal', label: 'Calorías de tu desayuno', def: 450, min: 250, max: 900 }],
    day(n, q) {
      const m = MENUS.build(MENUS.pick(MENUS.M.d, n - 1), q.kcal);
      return { foods: m.items, title: `Hoy: ${m.n}`, detail: `Día ${n} de 14. Desayuno (≈ ${m.kcal} kcal): ${m.text}. ${m.how}${n % 7 === 0 ? ' Semana completa: elige tu favorito y repítelo.' : ''}` };
    },
  };
}
const MORE = [
  routine({ key: 'presupuesto-simple-21', type: 'finanzas', title: 'Tu primer presupuesto: 21 días', emoji: '📒', section: 'Finanzas', effect: 'none', price: 5900, days: 21,
    tagline: 'Un presupuesto simple que sí puedes cumplir, armado paso a paso.',
    description: 'Tres semanas para pasar de no saber a dónde se va tu plata a tener un presupuesto realista: ingresos, gastos fijos, gastos variables, un tope por categoría y una revisión semanal. Los pasos te llevan a registrar y ajustar en Finanzas.',
    steps: [['Anota tus ingresos del mes', 'Escribe lo que de verdad recibes cada mes, sin contar lo incierto.'], ['Lista tus gastos fijos', 'Arriendo, servicios, cuotas, transporte: todo lo que se repite cada mes.'], ['Registra los gastos de hoy en Finanzas', 'Anota cada gasto de hoy, por pequeño que sea.'], ['Separa necesidades y gustos', 'Mira tus últimos gastos y márcalos como necesidad o gusto.'], ['Pon tu tope de comida', 'Mira cuánto gastas en comida y fija un tope mensual realista.'], ['Pon tu tope de transporte y salidas', 'Define cuánto puedes gastar en cada uno sin que te falte para lo fijo.'], ['Revisión de la semana', 'Compara lo que gastaste con tus topes y anota qué te sorprendió.'], ['Ajusta lo que no cuadró', 'Si pasaste un tope, súbelo con realismo o recorta otro gasto.'], ['Separa un ahorro fijo', 'Aparta apenas llegue el ingreso aunque sea el 5%.'], ['Revisa tus suscripciones', 'Cancela una que no uses.'], ['Prepara un colchón para imprevistos', 'Define una cantidad pequeña mensual para lo inesperado.'], ['Registra y compara con el tope', 'Hoy mira cuánto te queda en cada categoría del mes.']] }),
  routine({ key: 'compras-inteligentes-14', type: 'finanzas', title: 'Compras inteligentes: 14 días', emoji: '🛒', section: 'Finanzas', effect: 'none', price: 3900, days: 14,
    tagline: 'Compra lo que necesitas, al mejor precio y sin arrepentirte.',
    description: 'Catorce días de pequeños hábitos para dejar de comprar por impulso: lista, regla de las 24 horas, comparar precios, ofertas reales y revisión de lo que ya tienes. Los pasos te llevan a registrar tus gastos en Finanzas.',
    steps: [['Anota lo último que compraste por impulso', 'Escribe qué fue y cuánto costó. Ser honesto es el primer paso.'], ['Haz una lista antes de salir', 'Escribe solo lo que necesitas y llévala al comprar.'], ['Regla de las 24 horas', 'Antes de una compra que no era planeada, espera un día.'], ['Compara tres precios', 'Antes de comprar algo, mira al menos tres lugares.'], ['Revisa lo que ya tienes', 'Mira tu nevera, tu armario o tu caja de herramientas antes de comprar.'], ['Mira el precio por unidad', 'Compara cuánto cuesta cada gramo, litro o unidad, no solo el empaque.'], ['Evita comprar con hambre o cansancio', 'Come algo antes de ir al supermercado.'], ['Desuscríbete de ofertas', 'Sal de los correos y listas de promociones que te tientan.'], ['Oferta real o falsa', 'Mira si el descuento es sobre un precio real o inflado.'], ['Calidad antes que cantidad', 'Elige una compra donde pagar un poco más te dura mucho más.'], ['Pasa a efectivo o tope semanal', 'Fija un tope de gustos para la semana y respétalo.'], ['Vende algo que no uses', 'Publica un objeto que ya no usas y recupera dinero.'], ['Calcula lo ahorrado', 'Suma lo que no compraste esta semana por impulso.'], ['Escribe tus reglas de compra', 'Deja tus 3 reglas favoritas y úsalas siempre.']] }),
  routine({ key: 'ingresos-extra-21', type: 'finanzas', title: 'Ingresos extra: 21 días', emoji: '💡', section: 'Finanzas', effect: 'none', price: 5900, days: 21,
    tagline: 'Descubre y prueba una forma realista de ganar un poco más.',
    description: 'Tres semanas para pensar, elegir y probar una fuente de ingreso adicional sin dejar tu empleo: habilidades, ideas, primer cliente y seguimiento. Los ingresos que logres los registras en Finanzas.',
    steps: [['Lista lo que sabes hacer', 'Escribe 10 cosas que haces bien: trabajo, hobbies, idiomas, oficios.'], ['Mira qué piden las personas', 'Revisa grupos y vecinos: ¿qué servicio buscan y no encuentran?'], ['Elige una idea sencilla', 'Escoge la que puedas probar con poco dinero y poco tiempo.'], ['Define para quién y cuánto cobras', 'Imagina a tu primer cliente y fija un precio inicial.'], ['Prepara tu oferta en un párrafo', 'Escribe qué ofreces, para quién y cuánto cuesta.'], ['Cuéntaselo a 5 personas', 'Escríbeles hoy: es la forma más barata de conseguir un cliente.'], ['Haz una prueba pequeña', 'Ofrece tu servicio a un conocido, aunque sea con descuento.'], ['Pide una opinión', 'Pregunta a quien lo probó qué mejorarías.'], ['Ajusta tu precio y tu oferta', 'Cambia lo que no funcionó.'], ['Publica tu oferta', 'Compártela en tus redes, grupos o tablones del barrio.'], ['Anota tu tiempo y tus costos', 'Calcula cuánto ganas realmente por hora.'], ['Registra tu primer ingreso en Finanzas', 'Anótalo en Finanzas con una categoría de ingreso extra.'], ['Reserva una parte para ahorrar', 'Separa un porcentaje de lo que ganes con esto.']] }),
  routine({ key: 'historial-credito-21', type: 'finanzas', title: 'Cuida tu historial de crédito: 21 días', emoji: '🏦', section: 'Finanzas', effect: 'none', price: 5900, days: 21,
    tagline: 'Entiende tu historial, paga a tiempo y mejora tus opciones de crédito.',
    description: 'Tres semanas para entender cómo funciona tu historial de crédito, revisar tus deudas, pagar a tiempo y evitar errores comunes. Es orientación general, no asesoría financiera.',
    steps: [['Lista todas tus deudas', 'Tarjetas, préstamos y cuotas: anota a quién, cuánto y cuándo pagas.'], ['Anota las fechas de pago', 'Pon cada fecha de pago en tu calendario con recordatorio.'], ['Mira tu tasa de cada deuda', 'Identifica cuál cobra más interés.'], ['Paga siempre al menos el mínimo', 'Nunca dejes pasar la fecha de pago.'], ['Revisa tus reportes de crédito', 'Pide tu reporte gratuito en una central de riesgo y revísalo con calma.'], ['Busca errores', 'Si ves una deuda que no es tuya o ya pagaste, anota para reclamar.'], ['Reduce el uso de tu cupo', 'Intenta no usar más de la mitad de tu cupo de tarjeta.'], ['Evita abrir créditos nuevos sin necesidad', 'Cada solicitud nueva queda registrada.'], ['Elige a cuál deuda darle prioridad', 'Con más intereses primero, o la más pequeña para ganar impulso.'], ['Programa pagos automáticos', 'Si puedes, activa el débito para no olvidarte.'], ['Negocia si estás apretado', 'Llama a tu banco antes de atrasarte y pregunta por opciones.'], ['Registra lo que pagas en Deudas', 'Anota tus pagos en la sección Deudas para ver cómo bajan.']] }),
  routine({ key: 'finanzas-pareja-21', type: 'finanzas', title: 'Finanzas en pareja: 21 días', emoji: '💞', section: 'Finanzas', effect: 'none', price: 5900, days: 21,
    tagline: 'Hablen de plata con calma y armen metas juntos.',
    description: 'Tres semanas de conversaciones guiadas sobre dinero para parejas: metas, gastos compartidos, deudas, ahorro y acuerdos. Sin culpas y con pasos pequeños.',
    steps: [['Cada uno escribe sus metas', 'Por separado, escriban tres metas de dinero para este año.'], ['Compartan sus metas', 'Léanlas con calma, sin criticar. Busquen lo que coincide.'], ['Cada uno cuenta sus deudas y gastos fijos', 'Sin juzgar: la idea es tener el panorama completo.'], ['Definan los gastos compartidos', 'Arriendo, mercado y servicios: cuánto aporta cada uno.'], ['Acuerden un monto libre para cada uno', 'Una cantidad personal sin dar explicaciones.'], ['Elijan una meta juntos', 'Un viaje, un fondo de emergencia o un mueble: algo concreto.'], ['Abran un ahorro común', 'Pongan un aporte mensual fijo para esa meta.'], ['Revisen el mes juntos', 'Veinte minutos para mirar gastos y celebrar lo logrado.'], ['Hablen de lo que les da miedo', 'Cada uno dice una preocupación de dinero y cómo ayudarse.'], ['Acuerden una regla para compras grandes', 'Por ejemplo, avisarse antes de gastar más de cierto valor.']] }),

  routine({ key: 'hidratacion-14', type: 'habitos', title: 'Hidratación: 14 días', emoji: '💧', section: 'Hábitos', effect: 'habit', price: 3900, days: 14,
    tagline: 'Toma agua con constancia y siente más energía.',
    description: 'Catorce días de pequeños pasos para tomar más agua: un vaso al despertar, una botella a la vista, recordatorios y metas que suben poco a poco. Cada día marcado suma a tu racha en Hábitos. No reemplaza la guía de tu médico.',
    steps: [['Un vaso de agua al despertar', 'Antes del café o del desayuno, toma un vaso de agua.'], ['Pon una botella a la vista', 'Déjala en tu escritorio o bolso para acordarte.'], ['Meta de 4 vasos hoy', 'Cuenta tus vasos de agua y llega a 4.'], ['Un vaso antes de cada comida', 'Tómalo antes de desayunar, almorzar y cenar.'], ['Cambia una bebida azucarada por agua', 'Reemplaza hoy una gaseosa o jugo por agua.'], ['Meta de 6 vasos hoy', 'Sube un poco la meta y anota cómo te sientes.'], ['Agrega sabor natural', 'Prueba agua con limón, menta o pepino si te aburre el sabor.'], ['Pon alarmas suaves', 'Programa dos alarmas al día para acordarte de tomar agua.'], ['Mira el color de tu orina', 'Si es muy oscura, toma más agua. Es una guía sencilla.'], ['Meta de 8 vasos hoy', 'Si tu médico no indicó otra cosa, intenta llegar a 8.'], ['Lleva agua cuando salgas', 'Sal siempre con tu botella.'], ['Toma agua al hacer ejercicio', 'Antes, durante y después de moverte.'], ['Anota cómo te sientes', 'Compara tu energía y tu piel con el primer día.'], ['Define tu meta fija', 'Elige la cantidad que te funciona y hazla tu hábito.']] }),
  routine({ key: 'gratitud-calma-21', type: 'habitos', title: 'Gratitud y calma: 21 días', emoji: '🌿', section: 'Hábitos', effect: 'habit', price: 3900, days: 21,
    tagline: 'Cinco minutos al día para sentirte más tranquilo y agradecido.',
    description: 'Tres semanas de ejercicios cortos de gratitud, respiración y pausa para bajar el estrés y mejorar tu ánimo. Cada día marcado suma a tu racha en Hábitos. No reemplaza apoyo profesional si lo necesitas.',
    steps: [['Escribe 3 cosas buenas de hoy', 'Aunque sean pequeñas: un café, una charla, un rato de sol.'], ['Respira profundo 2 minutos', 'Inhala 4 segundos, sostén 4 y exhala 6. Repite.'], ['Agradece a alguien', 'Envíale un mensaje corto de agradecimiento a una persona.'], ['Camina 10 minutos sin celular', 'Mira a tu alrededor y respira.'], ['Escribe algo que saliste adelante', 'Recuerda un reto que superaste y qué aprendiste.'], ['Una pausa de 5 minutos', 'Siéntate, cierra los ojos y no hagas nada.'], ['Haz algo amable sin esperar nada', 'Un gesto pequeño con alguien.'], ['Apaga las noticias un rato', 'Pasa una hora sin noticias ni redes.'], ['Escribe lo que sí controlas', 'Anota qué parte de tu preocupación depende de ti.'], ['Disfruta algo con atención', 'Come o toma algo despacio, sintiendo cada sabor.'], ['Escribe una carta corta a ti mismo', 'Dite algo amable como lo harías con un amigo.'], ['Ordena un rincón', 'Un espacio ordenado ayuda a la mente.'], ['Revisa tus 3 gracias de la semana', 'Lee lo que escribiste y siente lo que ya tienes.']] }),
  routine({ key: 'lectura-15-21', type: 'habitos', title: 'Leer 15 minutos al día: 21 días', emoji: '📖', section: 'Hábitos', effect: 'habit', price: 3900, days: 21,
    tagline: 'Un libro a tu ritmo, sin presión, con un hábito simple.',
    description: 'Tres semanas para volver a leer: eliges un libro, fijas una hora y lees 15 minutos al día. Cada día marcado suma a tu racha en Hábitos.',
    steps: [['Elige un libro que te llame la atención', 'Uno corto o que te emocione. Déjalo a la vista.'], ['Elige tu hora y tu lugar', 'Decide cuándo y dónde leerás todos los días.'], ['Lee 15 minutos', 'Pon un temporizador y lee sin interrupciones.'], ['Apaga las notificaciones mientras lees', 'Pon el celular en otro cuarto.'], ['Subraya o anota una idea', 'Anota una frase o idea que te haya gustado.'], ['Lee antes de dormir', 'Cambia 15 minutos de pantalla por lectura.'], ['Cuéntale a alguien lo que lees', 'Resume en dos frases de qué va tu libro.'], ['Lee un poco más hoy', 'Si estás enganchado, suma 5 minutos.'], ['Lleva tu libro contigo', 'Aprovecha una fila o un viaje para leer.'], ['Escribe qué aprendiste esta semana', 'Una idea que puedas aplicar.']] }),
  routine({ key: 'respira-y-calma-14', type: 'habitos', title: 'Respira y calma: 14 días', emoji: '🧘', section: 'Hábitos', effect: 'habit', price: 3900, days: 14,
    tagline: 'Pausas cortas de respiración y atención plena para bajar el estrés.',
    description: 'Catorce días de ejercicios de respiración, pausas conscientes y relajación de 3 a 10 minutos. Cada día marcado suma a tu racha en Hábitos. No reemplaza atención profesional.',
    steps: [['Respiración 4-4-6 durante 3 minutos', 'Inhala 4 segundos, sostén 4 y exhala 6.'], ['Escanea tu cuerpo', 'Siéntate y repasa de pies a cabeza dónde sientes tensión.'], ['Pausa consciente antes de comer', 'Respira tres veces antes de tu primer bocado.'], ['Camina atento 5 minutos', 'Siente tus pasos y los sonidos a tu alrededor.'], ['Relaja hombros y mandíbula', 'Suelta los hombros y abre un poco la boca. Repite varias veces.'], ['Respira cuando algo te moleste', 'Antes de responder, respira tres veces.'], ['Cinco minutos de silencio', 'Siéntate sin hacer nada, solo respirando.'], ['Estira cuello y espalda', 'Movimientos suaves; para si sientes dolor.'], ['Nombra lo que sientes', 'Escribe una palabra para tu emoción de hoy.'], ['Respiración antes de dormir', 'Cinco minutos de respiración lenta en la cama.'], ['Un momento al aire libre', 'Sal 10 minutos a ver el cielo o las plantas.'], ['Suelta una preocupación en papel', 'Escríbela y piensa un paso pequeño para manejarla.'], ['Repite tu ejercicio favorito', 'Elige el que más te gustó.'], ['Define tu pausa diaria', 'Decide cuándo harás tu pausa todos los días.']] }),
  routine({ key: 'estiramientos-14', type: 'fitness', title: 'Estiramientos diarios: 14 días', emoji: '🤸', section: 'Fitness', effect: 'workout', price: 4900, days: 14,
    tagline: 'Diez minutos de estiramientos suaves para moverte mejor.',
    description: 'Catorce días de estiramientos suaves para cuello, espalda, caderas y piernas, ideales si pasas mucho tiempo sentado. Cada día marcado queda registrado en Fitness. Orientativo: para si sientes dolor y consulta a tu médico si tienes alguna condición.',
    steps: [['Cuello y hombros', 'Gira el cuello despacio y sube y baja los hombros. Si sientes dolor, para.'], ['Espalda alta', 'Abraza tus rodillas sentado o acostado y respira. Si hay dolor, para.'], ['Espalda baja', 'Acostado, lleva las rodillas al pecho suavemente. Para si duele.'], ['Caderas', 'Haz una zancada baja y mantén 20 segundos por lado. Sin dolor.'], ['Piernas por detrás', 'Estira la parte de atrás del muslo sin rebotar. Para si sientes dolor.'], ['Pantorrillas', 'Apoya las manos en la pared y estira una pierna atrás.'], ['Pecho y brazos', 'Abre los brazos atrás con las manos entrelazadas.'], ['Rutina completa de 10 minutos', 'Haz todos los estiramientos de la semana en orden.'], ['Estira al levantarte', 'Dedica 5 minutos antes de empezar el día.'], ['Estira después de caminar', 'Con los músculos calientes se estira mejor.'], ['Respira mientras estiras', 'Exhala al profundizar suavemente.'], ['Estira tras estar mucho sentado', 'Haz una pausa de 3 minutos cada hora.'], ['Tu rutina favorita', 'Elige 5 estiramientos que más te sirvan.'], ['Cierre del plan', 'Repite tu rutina favorita y anota cómo te sientes.']] }),

  routine({ key: 'azucar-menos-21', type: 'nutricion', title: 'Menos azúcar: 21 días', emoji: '🍎', section: 'Alimentación', effect: 'none', price: 5900, days: 21,
    tagline: 'Reduce el azúcar poco a poco, sin dietas extremas.',
    description: 'Tres semanas para identificar azúcar escondido, cambiar bebidas, controlar antojos y reemplazar postres. Orientación general; si tienes diabetes u otra condición, consulta a tu médico.',
    steps: [['Mira cuánta azúcar tomas hoy', 'Revisa etiquetas de lo que comes y toma. Anota lo que sorprenda.'], ['Cambia una bebida azucarada', 'Reemplaza hoy una gaseosa, jugo de caja o té dulce por agua.'], ['Reduce el azúcar en el café', 'Pon menos azúcar que ayer.'], ['Lee la etiqueta de lo que compras', 'Busca azúcar, jarabe y miel en la lista de ingredientes.'], ['Fruta en lugar de dulce', 'Cuando tengas antojo, come una fruta primero.'], ['Desayuno sin azúcar añadida', 'Prueba un desayuno sin dulces ni jugos.'], ['Revisión de la semana', 'Cuenta cuántas bebidas dulces evitaste.'], ['Cambia el postre', 'Prueba fruta con yogur en vez de helado o torta.'], ['Planea tu antojo', 'Si quieres un dulce, elige una porción pequeña y disfrútala.'], ['Prepara un snack sin azúcar', 'Nueces, fruta o palitos de zanahoria listos en la nevera.'], ['Duerme bien', 'El cansancio aumenta los antojos de dulce.'], ['Pasa un día sin gaseosa', 'Reemplázala por agua con limón.'], ['Cocina una receta sin azúcar extra', 'Prepara algo con fruta como endulzante.'], ['Escribe cómo te sientes', 'Compara tu energía con el primer día.']] }),

  routine({ key: 'memoria-y-estudio-21', type: 'estudios', title: 'Estudia mejor: 21 días', emoji: '🧠', section: 'Aprendizaje', effect: 'study', price: 5900, days: 21, restEvery: 7,
    tagline: 'Técnicas simples para aprender más rápido y recordar mejor.',
    description: 'Tres semanas para practicar técnicas de estudio: sesiones cortas, repaso espaciado, resúmenes, preguntas y descanso. Cada sesión marcada queda en Aprendizaje con tus minutos.',
    params: [{ key: 'minutes', label: 'Minutos de estudio por día', def: 25, min: 10, max: 120 }],
    steps: [['Define qué vas a aprender', 'Escribe el tema y para qué lo necesitas.'], ['Sesión de 25 minutos sin distracciones', 'Estudia con el celular lejos y descansa 5 minutos.'], ['Haz un resumen con tus palabras', 'Cierra el libro y escribe lo que recuerdes.'], ['Hazte preguntas', 'Escribe 5 preguntas sobre lo que estudiaste y respóndelas.'], ['Repasa lo de ayer', 'Dedica los primeros 5 minutos a repasar lo anterior.'], ['Explícaselo a alguien', 'Si puedes explicarlo simple, lo entendiste.'], ['Mapa mental del tema', 'Dibuja las ideas principales y cómo se conectan.'], ['Estudia a la hora que mejor rindes', 'Prueba mañana o noche y anota cuándo te concentras más.'], ['Alterna temas', 'Mezcla dos materias en la sesión para fijar mejor.'], ['Practica con ejercicios reales', 'Resolver problemas enseña más que releer.'], ['Repasa lo de la semana pasada', 'El repaso espaciado fija lo aprendido.'], ['Duerme bien antes de un examen', 'El sueño consolida la memoria.']] }),
  routine({ key: 'habla-en-publico-21', type: 'estudios', title: 'Habla en público sin miedo: 21 días', emoji: '🎤', section: 'Aprendizaje', effect: 'study', price: 5900, days: 21, restEvery: 7,
    tagline: 'Pierde el miedo a hablar con práctica diaria y pequeños retos.',
    description: 'Tres semanas de ejercicios cortos: respiración, voz, estructura de un mensaje, práctica frente al espejo y exposiciones pequeñas. Cada sesión queda en Aprendizaje.',
    params: [{ key: 'minutes', label: 'Minutos de práctica por día', def: 15, min: 10, max: 60 }],
    steps: [['Cuenta qué te da miedo', 'Escribe qué es lo que más temes al hablar.'], ['Respira antes de hablar', 'Inhala 4 segundos y exhala 6, tres veces.'], ['Preséntate en 30 segundos', 'Grábate diciendo quién eres y a qué te dedicas.'], ['Estructura: inicio, desarrollo y cierre', 'Prepara un mensaje de un minuto con esas tres partes.'], ['Habla frente al espejo', 'Practica tu mensaje y mira tu postura.'], ['Grábate y escúchate', 'Mira tus muletillas y anótalas.'], ['Habla más despacio', 'Haz pausas en vez de decir “eh” o “este”.'], ['Cuéntale una historia a alguien', 'Una anécdota corta con inicio y final.'], ['Pregunta en una reunión', 'Haz una pregunta o comentario en voz alta.'], ['Habla frente a una persona de confianza', 'Presenta tu mensaje de un minuto.'], ['Usa gestos naturales', 'Practica con manos y mirada.'], ['Prepara una charla de 3 minutos', 'Elige un tema que conozcas y ensáyala.']] }),

  routine({ key: 'busca-empleo-30', type: 'trabajo', title: 'Busca empleo con método: 30 días', emoji: '💼', section: 'Proyectos', effect: 'item', module: 'trabajo', price: 6900, days: 30, restEvery: 7,
    tagline: 'Hoja de vida, perfil, contactos y postulaciones paso a paso.',
    description: 'Treinta días para buscar empleo con orden: definir qué buscas, mejorar tu hoja de vida y perfil, contactar personas, postularte y prepararte para entrevistas. Cada día marcado queda como avance en Proyectos.',
    steps: [['Define qué tipo de empleo buscas', 'Escribe cargo, sector, salario mínimo y ciudad.'], ['Actualiza tu hoja de vida', 'Una página clara con logros, no solo funciones.'], ['Pide que alguien la revise', 'Un amigo o conocido que te dé opinión sincera.'], ['Crea o mejora tu perfil profesional', 'Foto clara, título y resumen de lo que haces.'], ['Haz una lista de 20 empresas', 'Mira dónde te gustaría trabajar.'], ['Postúlate a 3 ofertas', 'Adapta tu hoja de vida a cada oferta.'], ['Escríbele a un contacto', 'Cuéntale a alguien que buscas trabajo.'], ['Prepara tu presentación de 1 minuto', 'Quién eres, qué sabes hacer y qué buscas.'], ['Ensaya preguntas de entrevista', 'Practica tus fortalezas, debilidades y por qué quieres el cargo.'], ['Investiga una empresa', 'Revisa qué hace antes de una entrevista.'], ['Haz seguimiento a tus postulaciones', 'Anota fecha y estado de cada una.'], ['Aprende algo que te piden', 'Un curso corto o tutorial de una habilidad clave.'], ['Pide una recomendación', 'A un jefe o compañero anterior.'], ['Revisa lo que funcionó', 'Ajusta tu estrategia según las respuestas.']] }),
  routine({ key: 'primer-paso-emprender-30', type: 'trabajo', title: 'Tu idea de negocio: 30 días', emoji: '🚀', section: 'Proyectos', effect: 'item', module: 'trabajo', price: 7900, days: 30, restEvery: 7,
    tagline: 'Valida tu idea, calcula costos y consigue tu primer cliente.',
    description: 'Treinta días para pasar de una idea a una prueba real: problema, cliente, oferta, costos, precio, primeras ventas y aprendizaje. Cada día marcado queda como avance en Proyectos. Orientación general, no asesoría legal ni financiera.',
    steps: [['Escribe tu idea en una frase', 'Qué vendes, a quién y por qué lo necesitan.'], ['Describe a tu cliente ideal', 'Edad, zona, qué problema tiene y cuánto gasta hoy.'], ['Habla con 3 posibles clientes', 'Pregunta qué hacen hoy para resolver ese problema.'], ['Mira a tu competencia', 'Anota qué ofrecen, precios y qué les falta.'], ['Define tu oferta', 'Un producto o servicio simple para empezar.'], ['Calcula tus costos', 'Materiales, tiempo, transporte y publicidad.'], ['Fija un precio', 'Que cubra costos y te deje ganancia.'], ['Prepara una versión mínima', 'Lo más simple que puedas ofrecer ya.'], ['Pon un nombre y una imagen sencilla', 'Algo claro y fácil de recordar.'], ['Anúnciate a tu círculo cercano', 'Cuéntales a 10 personas y pídeles que lo compartan.'], ['Consigue tu primer cliente', 'Ofrécelo directamente a alguien.'], ['Pide opinión y mejora', 'Pregunta qué cambiarían.'], ['Anota ventas y gastos', 'Registra todo en Finanzas para saber si ganas.'], ['Define tu siguiente meta del mes', 'Ejemplo: 5 clientes más.']] }),

  routine({ key: 'ahorra-en-servicios-14', type: 'hogar', title: 'Baja tus facturas de la casa: 14 días', emoji: '💡', section: 'Familia y hogar', effect: 'item', module: 'hogar', price: 4900, days: 14,
    tagline: 'Pequeños cambios en luz, agua, gas e internet que bajan lo que pagas.',
    description: 'Catorce días de acciones sencillas para gastar menos en servicios: apagar lo que no usas, revisar fugas, cambiar bombillos, comparar planes y revisar tus facturas. Cada día marcado queda en Familia y hogar.',
    steps: [['Mira tus últimas facturas', 'Anota cuánto pagas en luz, agua, gas e internet.'], ['Desconecta lo que no usas', 'Cargadores y aparatos en espera siguen gastando.'], ['Cambia a bombillos LED', 'Si todavía tienes bombillos viejos, cámbialos poco a poco.'], ['Revisa fugas de agua', 'Mira grifos y sanitarios: una fuga pequeña se nota en la factura.'], ['Duchas más cortas', 'Reduce un par de minutos y anota la diferencia.'], ['Usa la lavadora llena', 'Espera a tener carga completa.'], ['Aprovecha la luz del día', 'Abre cortinas y apaga luces que no necesitas.'], ['Cocina con tapa', 'Gastas menos gas y tardas menos.'], ['Compara tu plan de internet y celular', 'Mira si hay uno más barato con lo mismo.'], ['Descongela la nevera si hace falta', 'Y revisa que la puerta cierre bien.'], ['Planchar y lavar en horarios convenientes', 'Concentra tareas para ahorrar.'], ['Hablen en casa', 'Pónganse una meta de ahorro entre todos.'], ['Compara tu próxima factura', 'Mira cuánto bajó respecto a la anterior.'], ['Anota lo que ahorraste', 'Celebra y mantén los hábitos.']] }),
  routine({ key: 'minimalismo-14', type: 'hogar', title: 'Menos cosas, más espacio: 14 días', emoji: '🧺', section: 'Familia y hogar', effect: 'item', module: 'hogar', price: 4900, days: 14,
    tagline: 'Suelta lo que no usas y recupera orden y tranquilidad.',
    description: 'Catorce días para ordenar con calma: una zona por día, tres cajas (quedarme, donar, vender) y reglas para no volver a acumular. Cada día marcado queda en Familia y hogar.',
    steps: [['Prepara tres cajas', 'Una para quedarte, otra para donar y otra para vender.'], ['Cajón de la cocina', 'Saca lo que no uses y deja lo útil.'], ['Ropa que no te pones', 'Separa lo que no usas hace un año.'], ['Zapatos y accesorios', 'Quédate con los que de verdad usas.'], ['Baño y botiquín', 'Bota productos vencidos o vacíos.'], ['Papeles y documentos', 'Archiva lo importante y recicla el resto.'], ['Libros y revistas', 'Dona los que ya no vas a leer.'], ['Escritorio', 'Deja solo lo que usas a diario.'], ['Juguetes o recuerdos', 'Elige lo más querido y guarda el resto en una caja.'], ['Revisa tus cables y aparatos', 'Deshazte de lo que no funciona.'], ['Vende lo que juntaste', 'Publica lo que pueda venderse.'], ['Dona lo que no vendiste', 'Llévalo a un lugar que lo aproveche.'], ['Crea tu regla', 'Por cada cosa nueva que entra, una sale.'], ['Disfruta tu espacio', 'Tómate un momento para ver lo que lograste.']] }),

  routine({ key: 'plan-anual-14', type: 'objetivos', title: 'Tu plan del año: 14 días', emoji: '🗓️', section: 'Objetivos', effect: 'item', module: 'objetivos', price: 4900, days: 14,
    tagline: 'Revisa tu año y define pocas metas claras con fechas.',
    description: 'Catorce días para cerrar un año y diseñar el siguiente: balance, aprendizajes, áreas de vida, tres metas principales, pasos trimestrales y rutina de seguimiento. Cada día marcado queda en Objetivos.',
    steps: [['Haz el balance del año', 'Escribe qué salió bien y qué no.'], ['Anota tus mayores aprendizajes', 'Tres cosas que no quieres repetir y tres que sí.'], ['Califica las áreas de tu vida', 'Salud, dinero, familia, trabajo, aprendizaje, descanso: del 1 al 10.'], ['Elige las áreas que más necesitas', 'Máximo tres para este año.'], ['Escribe una meta por área', 'Concreta y con número.'], ['Ponles fecha', 'Cuándo quieres lograr cada una.'], ['Divide cada meta por trimestres', 'Un paso grande por cada tres meses.'], ['Define tu primer paso de cada meta', 'Algo que puedas hacer esta semana.'], ['Identifica obstáculos', 'Qué podría detenerte y cómo lo evitas.'], ['Busca apoyo', 'Cuéntale a alguien tus metas.'], ['Crea tu rutina de seguimiento', 'Elige un día a la semana para revisar.'], ['Haz tu primer paso', 'Cumple hoy lo que planeaste.'], ['Prepara tu tablero', 'Anota tus metas donde las veas todos los días.'], ['Cierra tu plan', 'Léelo completo y prepárate para empezar.']] }),
  routine({ key: 'viaje-economico-14', type: 'viajes', title: 'Viaja gastando menos: 14 días', emoji: '🎒', section: 'Viajes', effect: 'item', module: 'viajes', price: 4900, days: 14,
    tagline: 'Trucos y pasos para viajar bien sin gastar de más.',
    description: 'Catorce días de preparación para un viaje económico: fechas flexibles, comparar transporte, alojamiento, comidas, planes gratis y presupuesto diario. Cada día marcado queda en Viajes.',
    steps: [['Define cuánto puedes gastar', 'Presupuesto total y por día.'], ['Elige fechas flexibles', 'Viajar entre semana o fuera de temporada suele costar menos.'], ['Compara transporte', 'Bus, avión y carro compartido: mira todo.'], ['Compara alojamiento', 'Hostales, casas y hoteles: precio y ubicación.'], ['Planea las comidas', 'Mira dónde comen los locales, no solo los turistas.'], ['Lista planes gratuitos', 'Parques, miradores, museos con día gratis.'], ['Arma un itinerario simple', 'Agrupa lo que queda cerca para ahorrar transporte.'], ['Revisa los documentos', 'Identificación, seguros y reservas.'], ['Prepara una maleta ligera', 'Menos peso, menos costos y menos estrés.'], ['Lleva snacks y una botella', 'Ahorras en el camino.'], ['Reserva con cancelación gratuita', 'Si el plan cambia, no pierdes dinero.'], ['Deja la casa lista', 'Revisa llaves, plantas y mascotas.'], ['Define tu límite diario', 'Y anota lo que gastes cada día.'], ['Revisa tu lista final', 'Cada cosa en su lugar antes de salir.']] }),
  routine({ key: 'espalda-sana-21', type: 'fitness', title: 'Espalda sana: 21 días', emoji: '🦴', section: 'Fitness', effect: 'workout', price: 5900, days: 21, restEvery: 7,
    tagline: 'Ejercicios suaves y hábitos de postura para aliviar la tensión de la espalda.',
    description: 'Tres semanas de ejercicios suaves de movilidad y fuerza para espalda, abdomen y caderas, más hábitos de postura para el trabajo y la casa. Cada día dice qué hacer, cuántas repeticiones y cuánto tiempo. Cada día marcado queda en Fitness. Orientativo: para si sientes dolor y consulta a tu médico si tienes una lesión o dolor persistente.',
    steps: [['Gato-vaca: 2 series de 10', 'En cuatro apoyos, arquea y redondea la espalda lento. Si sientes dolor, para y consulta a tu médico.'], ['Rodillas al pecho: 3 de 20 segundos', 'Acostado boca arriba, abraza una rodilla y luego la otra. Sin dolor.'], ['Puente de glúteos: 2 series de 12', 'Acostado, rodillas dobladas, sube la cadera y aprieta glúteos 2 segundos. Para si duele.'], ['Postura en el trabajo: 5 minutos', 'Pantalla a la altura de los ojos, pies apoyados y espalda recta. Revisa tu puesto.'], ['Pausa activa: 2 minutos cada hora', 'Levántate, camina y estira hombros y cuello cada hora sentado.'], ['Plancha sobre rodillas: 3 de 20 segundos', 'Abdomen firme, espalda recta. Descansa 30 segundos entre series.'], ['Giro suave de columna: 2 de 10 por lado', 'Sentado, gira el tronco despacio sin forzar.'], ['Estiramiento de caderas: 30 segundos por lado', 'Zancada baja con la espalda recta. Sin rebotes.'], ['Pájaro-perro: 2 series de 8 por lado', 'En cuatro apoyos, estira brazo y pierna opuestos y sostén 3 segundos.'], ['Camina 20 minutos', 'Caminar suave es una de las mejores medicinas para la espalda.'], ['Cargar bien: dobla las rodillas', 'Hoy al levantar peso, dobla rodillas y pega la carga al cuerpo.'], ['Estiramiento de pecho y hombros: 30 segundos', 'Abre los brazos atrás en una puerta o pared.']] }),
  routine({ key: 'energia-todo-el-dia-21', type: 'habitos', title: 'Más energía todo el día: 21 días', emoji: '⚡', section: 'Hábitos', effect: 'habit', price: 4900, days: 21,
    tagline: 'Sueño, agua, comida y movimiento: hábitos concretos para sentirte con más energía.',
    description: 'Tres semanas de pasos pequeños y medibles para mejorar tu energía: hora de dormir, agua, desayuno con proteína, caminatas, sol, pausas y menos cafeína tarde. Cada día marcado suma a tu racha en Hábitos. No reemplaza una consulta médica si tu cansancio es persistente.',
    steps: [['Acuéstate hoy 30 minutos antes', 'Fija una hora y cúmplela. Dormir entre 7 y 9 horas es la base de la energía.'], ['Toma 2 vasos de agua al despertar', 'Son unos 500 ml antes del café.'], ['Desayuno con proteína', 'Agrega 2 huevos, yogur natural o queso a tu desayuno para sentirte lleno más tiempo.'], ['Camina 15 minutos al sol', 'La luz de la mañana ayuda a regular tu reloj interno.'], ['Café solo hasta el mediodía', 'Evita cafeína en la tarde para dormir mejor.'], ['Pausa de 5 minutos cada 90 minutos', 'Levántate, estírate y toma agua.'], ['Mete verdura en dos comidas', 'Medio plato de verdura en almuerzo y cena.'], ['Una merienda real, no dulce', 'Una fruta con un puñado de nueces (30 g) en vez de galletas.'], ['10 minutos de movimiento', 'Cualquier cosa: bailar, subir escaleras, estiramientos.'], ['Pantallas fuera 1 hora antes de dormir', 'Deja el celular lejos de la cama.'], ['Llega a 6 vasos de agua hoy', 'Cuéntalos a lo largo del día.'], ['Revisa tu semana', 'Anota en qué día te sentiste con más energía y qué hiciste.']] }),
  routine({ key: 'digestion-sana-14', type: 'nutricion', title: 'Mejora tu digestión: 14 días', emoji: '🥬', section: 'Alimentación', effect: 'none', price: 4900, days: 14,
    tagline: 'Fibra, agua y hábitos de comida con cantidades concretas para sentirte mejor.',
    description: 'Catorce días de ajustes simples en lo que comes y cómo comes: fibra, agua, masticar, horarios y movimiento después de comer. Cada día dice cuánto y qué. Orientativo: si tienes síntomas persistentes, dolor fuerte o sangre, consulta a tu médico.',
    steps: [['Medio plato de verduras en el almuerzo', 'Llena la mitad de tu plato con verduras o ensalada (unos 150 g).'], ['Toma 6 vasos de agua hoy', 'Unos 1,5 litros repartidos en el día.'], ['Come despacio: 20 masticadas por bocado', 'Cuenta hoy en el almuerzo; tu digestión empieza en la boca.'], ['Una fruta con cáscara', 'Una manzana o pera con cáscara bien lavada (aporta unos 4 g de fibra).'], ['Agrega frijoles o lentejas', 'Media taza (unos 100 g cocidos) en el almuerzo.'], ['Camina 10 minutos después de comer', 'Ayuda a la digestión y a la glucosa.'], ['Horario fijo de comidas', 'Come a horas similares todos los días.'], ['Yogur natural en el desayuno', 'Un vaso (unos 150 g) sin azúcar añadida.'], ['Reduce fritos y ultraprocesados', 'Cambia hoy uno por una opción casera.'], ['Cena ligera 2 horas antes de dormir', 'Evita comidas pesadas tarde.'], ['Avena en el desayuno', '40 g de avena aportan fibra suave.'], ['Anota cómo te sientes', 'Cómo estuvo tu digestión hoy comparada con el día 1.'], ['Evita saltarte comidas', 'Tres comidas y una merienda, sin atracones.'], ['Define tus 3 hábitos favoritos', 'Elige los que más te ayudaron y manténlos.']] }),
  routine({ key: 'corazon-sano-30', type: 'habitos', title: 'Corazón sano: 30 días', emoji: '❤️', section: 'Hábitos', effect: 'habit', price: 6900, days: 30, restEvery: 7,
    tagline: 'Hábitos diarios medibles para cuidar tu corazón: sal, movimiento, grasas buenas y descanso.',
    description: 'Treinta días de hábitos concretos para la salud del corazón: menos sal, caminata diaria, grasas buenas, porciones, sueño, manejo del estrés y control de tus cifras. Cada día marcado suma a tu racha en Hábitos. No reemplaza el control médico: si tienes presión alta, diabetes o colesterol, sigue las indicaciones de tu médico.',
    steps: [['Camina 30 minutos', 'A paso rápido: que puedas hablar pero no cantar.'], ['No agregues sal en la mesa', 'Prueba la comida antes. Meta: menos de una cucharadita de sal en todo el día (5 g).'], ['Cambia un frito por horneado', 'Hornea o asa en vez de freír hoy.'], ['Un puñado de nueces (30 g)', 'Son grasas buenas; no más de un puñado.'], ['Pescado o legumbres en una comida', 'Pescado, lentejas o frijoles en lugar de carne roja.'], ['Mide tu presión si tienes tensiómetro', 'Siéntate 5 minutos, mide y anota. Si es alta varias veces, consulta a tu médico.'], ['Fruta y verdura 5 porciones', 'Una porción es una fruta mediana o una taza de verdura.'], ['Sube escaleras', 'Cada vez que puedas, elige escaleras.'], ['Respira 5 minutos', 'El estrés sostenido afecta el corazón.'], ['Reduce embutidos', 'Cambia hoy un embutido por pollo, huevo o atún.'], ['Duerme 7 horas', 'Acuéstate a tu hora fija.'], ['Lee la etiqueta de sodio', 'Elige el producto con menos sodio.'], ['Evita el cigarrillo y limita el alcohol', 'Si fumas, hoy es buen día para pedir ayuda.'], ['Anota cómo te sientes', 'Energía, respiración al caminar y ánimo.']] }),
  routine({ key: 'cuida-tu-vista-14', type: 'habitos', title: 'Cuida tu vista: 14 días', emoji: '👀', section: 'Hábitos', effect: 'habit', price: 3900, days: 14,
    tagline: 'Pausas, luz y distancia para descansar los ojos si pasas horas frente a pantallas.',
    description: 'Catorce días de pequeños hábitos para aliviar la fatiga visual: regla 20-20-20, parpadeo, distancia, luz y descanso. Cada día marcado suma a tu racha en Hábitos. No reemplaza un examen visual: si tienes molestias, visita a un optómetra.',
    steps: [['Regla 20-20-20', 'Cada 20 minutos mira algo a 6 metros durante 20 segundos.'], ['Parpadea conscientemente', 'Parpadea completo 10 veces cada hora frente a la pantalla.'], ['Distancia correcta', 'La pantalla a un brazo de distancia (unos 60 cm) y un poco por debajo de tus ojos.'], ['Luz sin reflejos', 'Evita que la luz de ventana o lámpara se refleje en tu pantalla.'], ['Brillo igual al de la habitación', 'Ajusta el brillo para que no sea más fuerte que el entorno.'], ['Palmas sobre los ojos: 1 minuto', 'Frota las manos, tápate los ojos sin presionar y respira.'], ['Letra más grande', 'Sube el tamaño de texto en tu celular.'], ['Sal al aire libre 15 minutos', 'La luz natural ayuda a tus ojos.'], ['Gotas solo si tu médico lo indica', 'Si tienes ojo seco frecuente, consulta antes de usar gotas.'], ['Pantallas fuera 1 hora antes de dormir', 'Descansan tus ojos y mejoras el sueño.'], ['Toma agua', 'La hidratación ayuda a la lubricación de los ojos.'], ['Come algo de color', 'Zanahoria, espinaca o naranja en tu comida de hoy.'], ['Agenda un examen visual', 'Si hace más de un año que no vas, pide una cita.'], ['Repite tu pausa favorita', 'Elige el hábito que más te alivió y mantenlo.']] }),
];

const PACKS = [reto30(), reto52(), alcancia90(), fondoEmergencia(), ahorro503020(), hormiga21(), deudas90(), plancha30(), casa4(), caminar21(), correr8(), habitos21(), estudio30(), menu14(), quema14(), calorias30(), hiit4(), ...ROUTINES, desayunos14(), ...MORE, ...require('./packs-new')(routine, MENUS)];

// Cómo, cuándo y "listo cuando" para los planes que no traen su propio formato (ahorro, ejercicio, comida).
const SCHED = {
  deposit: ' Cómo: transfiere o guarda hoy ese valor en una cuenta o alcancía aparte de la que usas a diario. Cuándo: apenas recibas tu ingreso o, si no, hoy antes de las 8 p. m. Listo cuando: ves el dinero apartado y marcas el día aquí. Si hoy no pudiste, guárdalo mañana junto con el de mañana.',
  workout: ' Cuándo: a la misma hora cada día, mejor en la mañana o 2 horas después de comer. Ten agua a mano y pon tu alarma. Listo cuando: terminaste todo lo indicado y lo marcas aquí.',
  food: ' Cuándo: desayuna antes de las 9 a. m., almuerza entre 12 y 2 p. m., merienda a media tarde y cena antes de las 8 p. m. Prepara esta noche lo del día siguiente. Listo cuando: comiste lo indicado y lo marcas aquí.',
};
for (const p of PACKS) {
  if (p.structured) continue;
  const kind = p.effect === 'deposit' ? 'deposit' : p.effect === 'workout' ? 'workout' : ['menu-economico-14-dias', 'control-calorias-30', 'desayunos-saludables-14'].includes(p.key) ? 'food' : null;
  if (!kind) continue;
  const f = p.day;
  p.day = (n, q) => { const d = f(n, q); return d && !d.rest ? Object.assign({}, d, { detail: d.detail + SCHED[kind] }) : d; };
}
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
