const assert = require('assert');
const path = require('path');
const ejs = require('ejs');

function render(file, data) {
  return ejs.renderFile(path.join(__dirname, '..', 'views', file), Object.assign({ safeJson: require('../lib/security').safeJson }, data), { views: [path.join(__dirname, '..', 'views')] });
}

const fakeUser = { name: 'Ana Pérez', plan: 'free' };

async function run() {
  await render('login.ejs', { error: null });
  console.log('ok - login.ejs renders');
  await render('landing.ejs', {});
  console.log('ok - landing.ejs renders');

  await render('register.ejs', { error: null });
  console.log('ok - register.ejs renders');

  const stats = {
    tasks: [{ id: 1 }, { id: 2 }],
    todaysTasks: [{ title: 'Llamar al banco', is_done: 0 }],
    overdueTasks: [],
    doneThisWeekCount: 3,
    pendingTasks: [{ id: 1 }],
    balance: 150000,
    income: 500000,
    expense: 350000,
    balanceChangePct: 12,
    incomeChangePct: -5,
    expenseChangePct: null,
    upcomingEvents: [{ title: 'Dentista', category: 'Salud', event_date: '2026-12-10', event_time: '09:00:00' }],
    transactions: [{ type: 'gasto', amount: 200000, category: 'Comida', description: 'Mercado', tx_date: '2026-12-01' }],
    topCategories: [{ category: 'Comida', total: 200000 }],
    habitsThisWeekCount: 4,
    weekdayNames7: ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'],
    habitsByWeekday: [1, 0, 2, 0, 1, 0, 0],
    projectItems: [{ title: 'Proyecto Personal', category: 'Personal', item_date: '2026-12-02', number_value: 70 }],
    habitStreak: 3,
    activityChangePct: 12,
    objectiveItem: { title: 'Ser más saludable', number_value: 78 },
    recentActivity: [
      { kind: 'tx', label: 'Gasto: Comida', at: '2026-12-04 10:00:00' },
      { kind: 'event', label: 'Evento: Dentista', at: '2026-12-03 09:00:00' },
      { kind: 'task', label: 'Tarea completada: Entregar informe', at: '2026-12-02 18:00:00' },
    ],
    todayEventsCount: 1,
    todayExpense: 20000,
    todayHabitsCount: 2,
    monthlyTrend: [
      { label: 'Jul', balance: 100000, income: 300000, expense: 200000 }, { label: 'Ago', balance: 120000 }, { label: 'Sep', balance: 90000 },
      { label: 'Oct', balance: 140000 }, { label: 'Nov', balance: 160000 }, { label: 'Dic', balance: 150000 },
    ],
    weekTasks: [{ label: 'Lun', done: 1, pending: 2 }, { label: 'Mar', done: 0, pending: 1 }],
    calendarItems: [{ k: 'task', id: 1, d: '2026-12-04', t: 'Llamar al banco', l: '/tareas', x: '' }],
    taskTotal: 3, taskDoneCount: 1, completionPct: 33, savingsPct: 20, events7: 1,
    todayAgenda: [
      { kind: 'task', time: null, label: 'Llamar al banco', done: false, href: '/tareas' },
      { kind: 'event', time: '09:00', label: 'Dentista', done: false, href: '/calendario' },
    ],
  };
  await render('dashboard.ejs', { user: fakeUser, stats });
  console.log('ok - dashboard.ejs renders with real-shaped data');

  await render('estadisticas.ejs', { user: fakeUser, stats });
  console.log('ok - estadisticas.ejs renders');

  await render('estadisticas.ejs', {
    user: fakeUser,
    stats: {
      ...stats,
      topCategories: [],
      objectiveItem: null,
      income: 0,
      expense: 0,
      balance: 0,
      habitsByWeekday: [0,0,0,0,0,0,0],
      upcomingEvents: [],
      activityChangePct: null,
    },
  });
  console.log('ok - estadisticas.ejs renders with empty state');

  await render('habitos.ejs', {
    user: fakeUser,
    flash: null,
    items: [{ id: 1, title: 'Beber agua', category: 'Agua', item_date: '2026-12-04', number_value: 2000, notes: null }],
    currentStreak: 3,
    bestStreak: 10,
    weekdayNames7: ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'],
    weekCounts: [1,0,2,0,1,0,0],
    weekCompletionPct: 57,
    prevWeekCompletionPct: 43,
    calendarDays: Array.from({length:35}, (_,i) => ({ key: '2026-11-' + (i+1), day: i+1, filled: i % 2 === 0 })),
    habitList: [{ name: 'Agua', count: 4, lastDate: '2026-12-04' }],
  });
  console.log('ok - habitos.ejs renders');

  await render('habitos.ejs', {
    user: fakeUser, flash: null, items: [], currentStreak: 0, bestStreak: 0,
    weekdayNames7: ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'], weekCounts: [0,0,0,0,0,0,0],
    weekCompletionPct: 0, prevWeekCompletionPct: 0, calendarDays: [], habitList: [],
  });
  console.log('ok - habitos.ejs renders with empty state');

  await render('trabajo.ejs', {
    user: fakeUser, flash: null,
    items: [{ id: 1, title: 'Lanzamiento v2', category: 'Proyecto X', item_date: '2026-12-20', status: 'en_progreso' }],
    byStatus: { pendiente: [], en_progreso: [{ id: 1, title: 'Lanzamiento v2', category: 'Proyecto X', item_date: '2026-12-20' }], completado: [] },
    total: 1, completedPct: 0,
  });
  console.log('ok - trabajo.ejs renders');

  await render('trabajo.ejs', {
    user: fakeUser, flash: null, items: [], byStatus: { pendiente: [], en_progreso: [], completado: [] }, total: 0, completedPct: 0,
  });
  console.log('ok - trabajo.ejs renders with empty state');

  await render('asistente.ejs', { user: fakeUser });
  console.log('ok - asistente.ejs renders');

  await render('tareas.ejs', {
    user: fakeUser,
    flash: null,
    taskTotal: 4, doneTotal: 1, hiddenDone: 0, extraAreas: [],
    tasks: [
      { id: 1, title: 'Pagar arriendo', is_done: 0, priority: 'alta', area: 'Hogar', due_date: '2026-12-05' },
      { id: 2, title: 'Factura vencida', is_done: 0, priority: 'alta', area: 'Finanzas', due_date: '2026-11-20' },
      { id: 3, title: 'Planear vacaciones', is_done: 0, priority: 'baja', area: null, due_date: '2026-12-20' },
      { id: 4, title: 'Enviar correo', is_done: 1, priority: 'media', area: 'Trabajo', due_date: '2026-12-01' },
    ],
  });
  console.log('ok - tareas.ejs renders');

  await render('tareas.ejs', { user: fakeUser, flash: null, tasks: [], taskTotal: 0, doneTotal: 0, hiddenDone: 0, extraAreas: [] });
  console.log('ok - tareas.ejs renders with empty state');

  await render('calendario.ejs', {
    user: fakeUser,
    flash: null,
    events: [{ id: 1, title: 'Reunión', category: 'Trabajo', event_date: '2026-12-10', event_time: '10:00:00' }],
  });
  console.log('ok - calendario.ejs renders');

  await render('finanzas.ejs', {
    user: fakeUser,
    flash: null,
    catTotals: { Comida: 50000 }, totalTx: 1, showAll: false,
    balance: 50000,
    income: 100000,
    expense: 50000,
    incomeChangePct: 10,
    expenseChangePct: -5,
    balanceChangePct: null,
    monthlySeries: [
      { label: 'Jul 26', income: 80000, expense: 40000, balance: 40000 },
      { label: 'Ago 26', income: 90000, expense: 45000, balance: 45000 },
      { label: 'Sep 26', income: 85000, expense: 50000, balance: 35000 },
      { label: 'Oct 26', income: 95000, expense: 48000, balance: 47000 },
      { label: 'Nov 26', income: 100000, expense: 55000, balance: 45000 },
      { label: 'Dic 26', income: 100000, expense: 50000, balance: 50000 },
    ],
    budgetRows: [{ id: 1, category: 'Comida', monthly_limit: 300000, spent: 50000 }],
    transactions: [{ id: 1, type: 'gasto', amount: 50000, category: 'Comida', description: 'Mercado', tx_date: '2026-12-01' }],
  });
  console.log('ok - finanzas.ejs renders');

  await render('finanzas.ejs', {
    user: fakeUser,
    flash: null,
    catTotals: {}, totalTx: 0, showAll: false,
    balance: 0,
    income: 0,
    expense: 0,
    incomeChangePct: null,
    expenseChangePct: null,
    balanceChangePct: null,
    monthlySeries: [],
    budgetRows: [],
    transactions: [],
  });
  console.log('ok - finanzas.ejs renders with empty state');

  await render('salud.ejs', {
    user: fakeUser,
    flash: null,
    logs: [{ id: 1, log_date: '2026-12-04', weight_kg: 70.5, sleep_hours: 7.5, mood: 'bien', notes: 'Buen día' }],
    upcomingAppointments: [{ id: 1, title: 'Control odontólogo', specialty: 'Odontología', appt_date: '2026-12-10', appt_time: '09:00:00' }],
    latest: { log_date: '2026-12-04', weight_kg: 70.5 },
    avgSleep: 7.5,
  });
  console.log('ok - salud.ejs renders');

  await render('salud.ejs', {
    user: fakeUser,
    flash: null,
    logs: [],
    upcomingAppointments: [],
    latest: null,
    avgSleep: null,
  });
  console.log('ok - salud.ejs renders with empty state');

  // empty-state variants (no tasks/events/transactions) must not throw
  await render('dashboard.ejs', {
    user: fakeUser,
    stats: { weekTasks: [], calendarItems: [], taskTotal: 0, taskDoneCount: 0, completionPct: 0, savingsPct: 0, events7: 0, tasks: [], todaysTasks: [], overdueTasks: [], doneThisWeekCount: 0, pendingTasks: [], balance: 0, income: 0, expense: 0, balanceChangePct: null, incomeChangePct: null, expenseChangePct: null, upcomingEvents: [], transactions: [], topCategories: [], habitsThisWeekCount: 0, weekdayNames7: ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'], habitsByWeekday: [0,0,0,0,0,0,0], projectItems: [], habitStreak: 0, activityChangePct: null, objectiveItem: null, recentActivity: [], todayEventsCount: 0, todayExpense: 0, todayHabitsCount: 0, monthlyTrend: [], todayAgenda: [] },
  });
  console.log('ok - dashboard.ejs renders with empty state');

  const moduleCfg = { title: 'Fitness', subtitle: 'Tus entrenamientos', icon: '🏋️', titleLabel: 'Actividad', categoryLabel: 'Tipo', categoryPlaceholder: 'Cardio...', dateLabel: 'Fecha', numberLabel: 'Duración (min)', numberStep: '1' };
  await render('module.ejs', {
    user: fakeUser,
    mod: 'fitness',
    cfg: moduleCfg,
    flash: null,
    items: [{ id: 1, title: 'Trote', category: 'Cardio', item_date: '2026-12-01', number_value: 30, notes: null }],
  });
  console.log('ok - module.ejs renders');

  await render('module.ejs', { user: fakeUser, mod: 'fitness', cfg: moduleCfg, flash: null, items: [] });
  console.log('ok - module.ejs renders with empty state');

  await render('modulos.ejs', {
    user: fakeUser,
    modules: { fitness: { title: 'Fitness', subtitle: 'Entrenamientos', icon: '🏋️' } },
  });
  console.log('ok - modulos.ejs renders');

  await render('nutricion.ejs', {
    user: fakeUser,
    flash: null,
    recipes: [{ id: 1, title: 'Ensalada César', category: 'Almuerzo', image_url: null, prep_minutes: 20 }],
    weekStart: '2026-12-01',
    planByCell: { '0_desayuno': { recipe_id: 1, title: null } },
    mealTypes: ['desayuno', 'almuerzo', 'cena', 'merienda'],
    shoppingLists: [{ id: 1, title: 'Mercado semanal' }],
    itemsByList: { 1: [{ id: 1, name: 'Tomates', quantity: '1kg', is_checked: 0 }] },
    recentLogs: [{ id: 1, title: 'Avena con fruta', meal_type: 'desayuno', log_date: '2026-12-04' }],
    mealTypeCounts: [3, 5, 4, 1],
  });
  console.log('ok - nutricion.ejs renders');

  await render('nutricion.ejs', {
    user: fakeUser,
    flash: null,
    recipes: [],
    weekStart: '2026-12-01',
    planByCell: {},
    mealTypes: ['desayuno', 'almuerzo', 'cena', 'merienda'],
    shoppingLists: [],
    itemsByList: {},
    recentLogs: [],
    mealTypeCounts: [0, 0, 0, 0],
  });
  console.log('ok - nutricion.ejs renders with empty state');

  await render('receta.ejs', {
    user: fakeUser,
    flash: null,
    recipe: { id: 1, title: 'Ensalada César', category: 'Almuerzo', image_url: null, prep_minutes: 20, servings: 2, instructions: 'Mezclar todo.' },
    ingredients: [{ id: 1, quantity: '1 unidad', name: 'Lechuga' }],
  });
  console.log('ok - receta.ejs renders');

  await render('receta.ejs', {
    user: fakeUser,
    flash: null,
    recipe: { id: 1, title: 'Receta vacía', category: null, image_url: null, prep_minutes: null, servings: null, instructions: null },
    ingredients: [],
  });
  console.log('ok - receta.ejs renders with empty state');

  await render('estudios.ejs', {
    user: fakeUser,
    flash: null,
    courses: [{ id: 1, title: 'Inglés B2', category: 'Idiomas', status: 'activo', progress_pct: 45 }],
    lessonsByCourse: { 1: [{ id: 1, title: 'Unidad 1', is_done: 1 }] },
    sessions: [{ id: 1, minutes: 30, notes: 'Repaso', session_date: '2026-12-03' }],
    notes: [{ id: 1, title: 'Verbos irregulares' }],
    materials: [{ id: 1, title: 'Guía PDF', url: 'https://example.com/guia.pdf' }],
    goals: [{ id: 1, title: 'Alcanzar nivel B2', description: 'Aprobar el examen', start_date: '2026-11-01', due_date: '2027-02-01', progress_pct: 40, status: 'activo' }],
    totalMinutes: 120,
    minutesThisWeek: 60,
    weekdayNames7: ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'],
    minutesByWeekday: [30, 0, 30, 0, 0, 0, 0],
  });
  console.log('ok - estudios.ejs renders');

  await render('estudios.ejs', {
    user: fakeUser,
    flash: null,
    courses: [],
    lessonsByCourse: {},
    sessions: [],
    notes: [],
    materials: [],
    goals: [],
    totalMinutes: 0,
    minutesThisWeek: 0,
    weekdayNames7: ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'],
    minutesByWeekday: [0,0,0,0,0,0,0],
  });
  console.log('ok - estudios.ejs renders with empty state');

  await render('documentos.ejs', {
    user: fakeUser,
    flash: null,
    folders: [{ id: 1, name: 'Contratos' }],
    documents: [
      { id: 1, title: 'Contrato arriendo', category: 'Legal', file_url: 'https://example.com/doc.pdf', file_path: null, file_size: null, is_favorite: 1, expires_at: '2027-01-01' },
      { id: 2, title: 'Cédula escaneada', category: 'Identidad', file_url: null, file_path: '2/173-abc.pdf', file_size: 204800, is_favorite: 0, expires_at: null },
    ],
    favorites: [{ id: 1, title: 'Contrato arriendo' }],
    recent: [{ id: 1, title: 'Contrato arriendo' }],
    currentFolder: null,
    view: 'grid',
    q: '',
    totalDocs: 2,
    totalBytes: 204800,
    categoryRows: [{ category: 'Legal', c: 1 }, { category: 'Identidad', c: 1 }],
    expiringSoonCount: 1,
  });
  console.log('ok - documentos.ejs renders (grid)');

  await render('documentos.ejs', {
    user: fakeUser,
    flash: null,
    folders: [{ id: 1, name: 'Contratos' }],
    documents: [
      { id: 2, title: 'Cédula escaneada', category: 'Identidad', file_url: null, file_path: '2/173-abc.pdf', file_size: 204800, is_favorite: 0, expires_at: null },
    ],
    favorites: [],
    recent: [],
    currentFolder: { id: 1, name: 'Contratos' },
    view: 'list',
    q: '',
    totalDocs: 1,
    totalBytes: 204800,
    categoryRows: [{ category: 'Identidad', c: 1 }],
    expiringSoonCount: 0,
  });
  console.log('ok - documentos.ejs renders (list, con archivo subido)');

  await render('documentos.ejs', {
    user: fakeUser,
    flash: null,
    folders: [],
    documents: [],
    favorites: [],
    recent: [],
    currentFolder: null,
    view: 'list',
    q: '',
    totalDocs: 0,
    totalBytes: 0,
    categoryRows: [],
    expiringSoonCount: 0,
  });
  console.log('ok - documentos.ejs renders with empty state (list)');

  console.log('Todos los tests pasaron.');
}

run().catch((err) => {
  console.error('FALLÓ:', err);
  process.exit(1);
});

// --- Seguridad: inyección de token CSRF en formularios renderizados ---
{
  const { injectToken } = require('../lib/security');
  const out = injectToken('<head></head><form method="post" action="/a"></form><form method="get" action="/b"></form><form method="post" enctype="multipart/form-data" action="/c"></form>', 'TKN');
  const ok = (c, m) => { if (!c) { console.error('FAIL - ' + m); process.exit(1); } console.log('ok - ' + m); };
  ok(out.includes('<meta name="csrf-token" content="TKN">'), 'csrf: meta en <head>');
  ok(out.includes('<form method="post" action="/a"><input type="hidden" name="_csrf" value="TKN">'), 'csrf: campo oculto en form POST');
  ok(!out.includes('action="/b"><input'), 'csrf: no toca forms GET');
  ok(out.includes('action="/c?_csrf=TKN"'), 'csrf: multipart lleva token en la URL');
}

{
  const { safeJson } = require('../lib/security');
  const out = safeJson({ a: '</script><script>alert(1)</script>', b: 'x&y\u2028' });
  if (out.includes('<') || out.includes('>') || out.includes('\u2028')) { console.error('FAIL - safeJson no escapa'); process.exit(1); }
  if (JSON.parse(out).a !== '</script><script>alert(1)</script>') { console.error('FAIL - safeJson altera el valor'); process.exit(1); }
  console.log('ok - safeJson escapa </script> y conserva el valor');
}
