'use strict';
// "Tu siguiente mejor paso": propone el plan de la Tienda que mejor encaja con lo que el usuario ya registra.
// Lógica pura (sin base de datos ni servicios externos): recibe señales ya calculadas y los planes disponibles.
// Es una guía de hábitos y finanzas personales, no asesoría financiera ni médica.

const money = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');

// Categorías de gasto "pequeño y frecuente" donde suele haber ahorro fácil.
const SMALL = /(comida|restaur|caf[eé]|antojo|domicilio|rappi|ocio|entreten|snack|dulce|mercado|salida|bar|licor)/i;

// Opciones para cuentas nuevas (sin datos todavía): cada objetivo lleva a un plan gratuito o muy barato.
const GOALS = [
  { key: 'ahorrar', label: 'Ahorrar', pack: 'reto-ahorro-30', text: 'Un reto de 30 días: cada día ahorras un poco más.' },
  { key: 'gastos', label: 'Ordenar mis gastos', pack: 'auditoria-gastos-14', text: 'Descubre en qué se va tu plata en 14 días.' },
  { key: 'moverme', label: 'Moverme más', pack: 'camina-21-dias', text: 'Caminatas suaves que aumentan poco a poco.' },
  { key: 'habitos', label: 'Crear hábitos', pack: 'habitos-21-dias', text: 'Agua, sueño y movimiento en 21 días.' },
  { key: 'enfoque', label: 'Organizar mi día', pack: 'manana-productiva-21', text: 'Una rutina de mañana que ordena el resto del día.' },
];

/**
 * sig: { income, expense, topCategories:[{category,total}], habitStreak, hasFitness, hasGoals, hasDebts, hasData }
 * products: [{ id, title, pack_key, price_cents, is_free }]  (solo los que el usuario aún no tiene)
 * Devuelve hasta 3 recomendaciones { productId, title, reason, free, price } ordenadas por relevancia.
 */
function recommend(sig, products) {
  const byKey = {};
  (products || []).forEach((p) => { if (p.pack_key) byKey[p.pack_key] = p; });
  const c = []; // candidatos { key, score, reason }
  const add = (key, score, reason) => { if (byKey[key]) c.push({ key, score, reason }); };

  const income = Number(sig.income) || 0, expense = Number(sig.expense) || 0;
  const top = (sig.topCategories || [])[0];
  const small = (sig.topCategories || []).find((t) => SMALL.test(t.category));

  if (sig.hasDebts) add('ordena-tus-deudas-90', 90, 'Tienes deudas registradas: un plan de 90 días las ordena de a una.');
  if (income > 0 && expense > income * 0.9) add('auditoria-gastos-14', 88, `Este mes gastaste ${money(expense)} de ${money(income)} que ingresaron: casi todo se va.`);
  if (small) add('reto-gasto-hormiga-21', 80, `Gastaste ${money(small.total)} en ${small.category} este mes: ahí suele haber ahorro fácil.`);
  else if (top && expense > 0) add('reto-gasto-hormiga-21', 55, `Tu mayor gasto del mes fue ${top.category} (${money(top.total)}).`);
  if (!sig.hasGoals && income > 0) add('reto-ahorro-30', 76, 'Aún no tienes una meta de ahorro. Empieza con un reto de 30 días.');
  if (income > 0 && income > expense) add('fondo-emergencia-24', 62, `Este mes te sobraron ${money(income - expense)}: puedes empezar tu fondo de emergencia.`);
  if (sig.hasGoals) add('alcancia-90-dias', 45, 'Ya ahorras: la alcancía de 90 días te da constancia diaria.');
  if (!sig.hasFitness) { add('camina-21-dias', 64, 'No hay ejercicio registrado en las últimas 2 semanas: empieza suave.'); add('quema-calorias-14', 50, 'Elige cuántas calorías quemar y el plan arma la actividad.'); }
  if (!sig.habitStreak) { add('manana-productiva-21', 58, 'No tienes racha de hábitos esta semana: una rutina de mañana ayuda a retomarla.'); add('sueno-reparador-14', 48, 'Dormir mejor hace más fáciles todos los demás hábitos.'); }
  add('enfoque-21', 40, 'Si trabajas con proyectos, el enfoque profundo sube tu productividad.');

  const seen = new Set(), out = [];
  c.sort((a, b) => b.score - a.score).forEach((r) => {
    if (seen.has(r.key) || out.length >= 3) return;
    seen.add(r.key);
    const p = byKey[r.key];
    // a igual relevancia el plan gratuito va primero (entrada sin fricción); el de pago llega cuando ya hay interés
    out.push({ productId: p.id, key: r.key, title: p.title, reason: r.reason, free: !!p.is_free || Number(p.price_cents) === 0, price: Math.round(Number(p.price_cents) / 100) });
  });
  return out;
}

// Cuenta nueva: objetivos entre los que elegir (solo los que existen en la Tienda).
function starterGoals(products) {
  const byKey = {};
  (products || []).forEach((p) => { if (p.pack_key) byKey[p.pack_key] = p; });
  return GOALS.filter((g) => byKey[g.pack]).map((g) => ({ key: g.pack, goal: g.key, label: g.label, text: g.text, productId: byKey[g.pack].id, free: !!byKey[g.pack].is_free || Number(byKey[g.pack].price_cents) === 0 }));
}

module.exports = { recommend, starterGoals, money };
