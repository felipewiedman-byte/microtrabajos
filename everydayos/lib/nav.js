// Menú agrupado: 9 secciones con pestañas. Las rutas no cambian, solo cómo se llega a ellas.
const TABS = {
  dashboard: ["Mi espacio", "<path d=\"M3 10l9-7 9 7v9a2 2 0 01-2 2H5a2 2 0 01-2-2v-9z\" stroke=\"currentColor\" stroke-width=\"1.8\"/>"],
  planes: ["Mi plan de hoy", "<path d=\"M5 4h14v16H5zM9 9l2 2 4-4M9 15h6\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"],
  tareas: ["Mi día", "<circle cx=\"12\" cy=\"12\" r=\"9\" stroke=\"currentColor\" stroke-width=\"1.6\"/><path d=\"M12 7v6l4 2\" stroke=\"currentColor\" stroke-width=\"1.6\"/>"],
  calendario: ["Calendario", "<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\" stroke=\"currentColor\" stroke-width=\"1.6\"/><path d=\"M3 10h18M8 3v4M16 3v4\" stroke=\"currentColor\" stroke-width=\"1.6\"/>"],
  facturas: ["Facturas", "<path d=\"M6 3h12v18l-3-2-3 2-3-2-3 2V3z\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/><path d=\"M9 8h6M9 12h4\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\"/>"],
  finanzas: ["Finanzas", "<path d=\"M12 2v20M17 6.5c0-1.9-2.2-3.5-5-3.5s-5 1.6-5 3.5 2.2 3 5 3.5 5 1.6 5 3.5-2.2 3.5-5 3.5-5-1.6-5-3.5\" stroke=\"currentColor\" stroke-width=\"1.6\"/>"],
  deudas: ["Deudas", "<rect x=\"3\" y=\"6\" width=\"18\" height=\"12\" rx=\"2\" stroke=\"currentColor\" stroke-width=\"1.6\"/><path d=\"M3 10h18M7 15h3\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\"/>"],
  ahorro: ["Ahorro", "<path d=\"M12 3v18M7 8h7a3 3 0 010 6H8a3 3 0 000 6h9\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\"/>"],
  habitos: ["Hábitos", "<path d=\"M12 3c3 4 6 7.2 6 10.5A6 6 0 016 13.5C6 10.2 9 7 12 3z\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/>"],
  nutricion: ["Alimentación", "<path d=\"M7 3v7a2 2 0 002 2v9M9 3v6M11 3v6M17 3c-1.5 2-2 4-2 7a2 2 0 002 2v9\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"],
  estudios: ["Aprendizaje", "<path d=\"M4 5.5A2.5 2.5 0 016.5 3H12v16H6.5A2.5 2.5 0 004 16.5v-11zM20 5.5A2.5 2.5 0 0017.5 3H12v16h5.5a2.5 2.5 0 012.5 2.5v-16z\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linejoin=\"round\"/>"],
  trabajo: ["Proyectos", "<path d=\"M9 11l2 2 4-4\" stroke=\"currentColor\" stroke-width=\"2\"/><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"4\" stroke=\"currentColor\" stroke-width=\"1.6\"/>"],
  documentos: ["Documentos", "<path d=\"M7 3h7l5 5v12a1 1 0 01-1 1H7a1 1 0 01-1-1V4a1 1 0 011-1z\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/><path d=\"M14 3v5h5\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/>"],
  asistente: ["Asistente", "<rect x=\"5\" y=\"8\" width=\"14\" height=\"11\" rx=\"2\" stroke=\"currentColor\" stroke-width=\"1.6\"/><path d=\"M12 3v5M9 13v2M15 13v2\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\"/><circle cx=\"12\" cy=\"3\" r=\"1\" fill=\"currentColor\"/>"],
  familia: ["Familia", "<path d=\"M4 11l8-7 8 7v9a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1v-9z\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/>"],
  resumen: ["Mi semana", "<path d=\"M4 19V9M10 19V5M16 19v-7M21 19H3\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\"/><circle cx=\"18\" cy=\"6\" r=\"2.2\" stroke=\"currentColor\" stroke-width=\"1.6\"/>"],
  avisos: ["Avisos", "<path d=\"M4 6h16v12H4zM4 7l8 6 8-6\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/>"],
  estadisticas: ["Estadísticas", "<path d=\"M4 20V10M11 20V4M18 20v-7\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\"/>"],
  tienda: ["Tienda", "<path d=\"M4 9l1.5-5h13L20 9M4 9h16M4 9v10a1 1 0 001 1h14a1 1 0 001-1V9\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/>"],
  fechas: ["Fechas importantes", "<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\" stroke=\"currentColor\" stroke-width=\"1.6\"/><path d=\"M3 10h18M8 3v4M16 3v4\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\"/><path d=\"M12 17.2l-2.3-2.2a1.5 1.5 0 012.3-1.9 1.5 1.5 0 012.3 1.9z\" stroke=\"currentColor\" stroke-width=\"1.4\"/>"],
  calculadoras: ["Calculadoras", "<rect x=\"5\" y=\"3\" width=\"14\" height=\"18\" rx=\"2\" stroke=\"currentColor\" stroke-width=\"1.6\"/><path d=\"M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>"],
  pro: ["Life Pro", "<path d=\"M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7L12 3z\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/>"],
  ayuda: ["Centro de ayuda", "<circle cx=\"12\" cy=\"12\" r=\"9\" stroke=\"currentColor\" stroke-width=\"1.6\"/><path d=\"M9.5 9.5a2.5 2.5 0 114 2c-.8.6-1.5 1-1.5 2M12 17h.01\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\"/>"],
  "mis-compras": ["Mis compras", "<rect x=\"3\" y=\"7\" width=\"18\" height=\"13\" rx=\"2\" stroke=\"currentColor\" stroke-width=\"1.6\"/><path d=\"M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2\" stroke=\"currentColor\" stroke-width=\"1.6\"/>"],
  salud: ["Salud", "<path d=\"M12 21s-7-4.35-9.5-8.5C.8 9 2 5 6 5c2 0 3.5 1.2 4 2 0.5-0.8 2-2 4-2 4 0 5.2 4 3.5 7.5C19 16.65 12 21 12 21z\" stroke=\"currentColor\" stroke-width=\"1.6\"/>"],
  fitness: ["Fitness", "<path d=\"M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\"/>"],
  hogar: ["Hogar", "<path d=\"M4 10l8-6 8 6v8a2 2 0 01-2 2H6a2 2 0 01-2-2v-8z\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/><path d=\"M9 20v-6h6v6\" stroke=\"currentColor\" stroke-width=\"1.6\"/>"],
  viajes: ["Viajes", "<path d=\"M3 13l6-1.5L14 4l2 1-3.5 7.5L19 11l2 2-6 2-2 5-2-1 1-4.5-5 1.5-2-2z\" stroke=\"currentColor\" stroke-width=\"1.4\" stroke-linejoin=\"round\"/>"],
  objetivos: ["Objetivos", "<circle cx=\"12\" cy=\"12\" r=\"8.5\" stroke=\"currentColor\" stroke-width=\"1.6\"/><circle cx=\"12\" cy=\"12\" r=\"4.5\" stroke=\"currentColor\" stroke-width=\"1.6\"/><circle cx=\"12\" cy=\"12\" r=\"1.2\" fill=\"currentColor\"/>"],
};
const NAMES = { tareas: 'Mi día', resumen: 'Mi semana', planes: 'Plan de hoy', nutricion: 'Alimentación', estudios: 'Aprendizaje', trabajo: 'Proyectos', ayuda: 'Centro de ayuda' };
const GROUPS = [
  { title: "Inicio", href: '/dashboard', icon: TABS.dashboard[1], items: [['dashboard', NAMES['dashboard'] || TABS.dashboard[0]]] },
  { title: "Mi tiempo", href: '/tareas', icon: TABS.tareas[1], items: [['tareas', NAMES['tareas'] || TABS.tareas[0]], ['planes', NAMES['planes'] || TABS.planes[0]], ['resumen', NAMES['resumen'] || TABS.resumen[0]], ['calendario', NAMES['calendario'] || TABS.calendario[0]], ['fechas', TABS.fechas[0]], ['avisos', NAMES['avisos'] || TABS.avisos[0]]] },
  { title: "Mi plata", href: '/finanzas', icon: TABS.finanzas[1], items: [['finanzas', NAMES['finanzas'] || TABS.finanzas[0]], ['facturas', NAMES['facturas'] || TABS.facturas[0]], ['deudas', NAMES['deudas'] || TABS.deudas[0]], ['ahorro', NAMES['ahorro'] || TABS.ahorro[0]], ['estadisticas', NAMES['estadisticas'] || TABS.estadisticas[0]], ['calculadoras', TABS.calculadoras[0]]] },
  { title: "Hábitos y metas", href: '/habitos', icon: TABS.habitos[1], items: [['habitos', NAMES['habitos'] || TABS.habitos[0]], ['objetivos', NAMES['objetivos'] || TABS.objetivos[0]]] },
  { title: "Bienestar", href: '/nutricion', icon: TABS.nutricion[1], items: [['nutricion', NAMES['nutricion'] || TABS.nutricion[0]], ['fitness', NAMES['fitness'] || TABS.fitness[0]], ['salud', NAMES['salud'] || TABS.salud[0]]] },
  { title: "Aprender y trabajar", href: '/estudios', icon: TABS.estudios[1], items: [['estudios', NAMES['estudios'] || TABS.estudios[0]], ['trabajo', NAMES['trabajo'] || TABS.trabajo[0]], ['documentos', NAMES['documentos'] || TABS.documentos[0]]] },
  { title: "Hogar y viajes", href: '/hogar', icon: TABS.hogar[1], items: [['hogar', NAMES['hogar'] || TABS.hogar[0]], ['familia', NAMES['familia'] || TABS.familia[0]], ['viajes', NAMES['viajes'] || TABS.viajes[0]]] },
  { title: "Tienda", href: '/tienda', icon: TABS.tienda[1], items: [['tienda', NAMES['tienda'] || TABS.tienda[0]], ['pro', TABS.pro[0]], ['mis-compras', NAMES['mis-compras'] || TABS['mis-compras'][0]]] },
  { title: "Ayuda", href: '/ayuda', icon: TABS.ayuda[1], items: [['ayuda', NAMES['ayuda'] || TABS.ayuda[0]], ['asistente', NAMES['asistente'] || TABS.asistente[0]]] },
];
const BY_SLUG = {};
GROUPS.forEach((g, i) => g.items.forEach(([slug]) => { BY_SLUG[slug] = i; }));
// 'mis-compras', '/modulos/x' etc. -> índice de grupo (o -1)
function groupOf(slug) { const i = BY_SLUG[slug]; return i === undefined ? -1 : i; }
module.exports = { GROUPS, groupOf };
