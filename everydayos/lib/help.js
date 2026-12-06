// Base de conocimiento de la guía de NEXORA: una sola fuente para el recorrido
// interactivo, el panel "¿Cómo funciona?", el Centro de ayuda y el asistente.
// Los pasos usan selectores reales o atajos que resuelve public/js/guide.js:
//   @form  = el formulario principal para crear algo
//   @kpis  = la fila de indicadores
//   @chart = la primera gráfica
//   @list  = la lista de registros (o su aviso de "vacío")
//   @search/@notif/@menu/@help = elementos fijos de la plataforma

const PAGES = {
  dashboard: {
    label: 'Mi espacio', icon: 'home', path: '/dashboard',
    intro: 'Tu pantalla de inicio: un resumen de tu día, tus finanzas, tus hábitos y tus proyectos, todo en un solo lugar.',
    does: ['Ver cuántas tareas, eventos y gastos tienes hoy.', 'Entrar rápido a lo que más usas con los accesos rápidos.', 'Ver cómo vas con tus metas y tu actividad reciente.'],
    steps: [
      { sel: '@kpis', title: 'Tu resumen de hoy', text: 'Aquí ves de un vistazo cuántas tareas, eventos, gastos y hábitos tienes hoy.' },
      { sel: '@chart', title: 'Tus gráficas', text: 'Las gráficas se llenan solas a medida que registras información. Al principio verás un anillo gris: es normal.' },
    ],
    tips: ['Empieza registrando una tarea o un gasto: el resumen se actualiza al instante.'],
    faq: [{ q: '¿Por qué todo está en cero?', a: 'Porque todavía no has registrado nada. Entra a cualquier sección, guarda tu primer registro y vuelve aquí.' }],
    keywords: ['inicio', 'resumen', 'principal', 'mi espacio', 'panel'],
  },
  tareas: {
    label: 'Mi día (Tareas)', icon: 'check', path: '/tareas',
    intro: 'Aquí anotas lo que tienes pendiente, le pones una fecha y lo marcas cuando lo terminas.',
    does: ['Crear tareas con fecha límite y prioridad.', 'Marcar una tarea como hecha.', 'Ver cuáles están vencidas.'],
    steps: [
      { sel: '@kpis', title: 'Cómo vas', text: 'Pendientes, vencidas y completadas. El círculo muestra tu progreso total.' },
      { sel: '@form', title: 'Añade una tarea', text: 'Escribe qué tienes que hacer. La fecha, la prioridad y el área son opcionales.' },
      { sel: '@list', title: 'Tu lista', text: 'Aquí aparecen tus tareas. Pulsa el círculo de una tarea para marcarla como hecha.' },
    ],
    tips: ['Ponle fecha a lo importante: así te avisamos cuando se acerque.', 'Usa el área (Trabajo, Hogar…) para agrupar tus tareas.'],
    faq: [{ q: '¿Cómo marco una tarea como hecha?', a: 'Pulsa el círculo que está a la izquierda de la tarea.' }, { q: '¿Cómo borro una tarea?', a: 'Pulsa "Eliminar" en la tarea. Pide confirmación solo si es necesario.' }],
    keywords: ['tarea', 'tareas', 'pendiente', 'pendientes', 'mi dia', 'hacer', 'lista'],
  },
  calendario: {
    label: 'Calendario', icon: 'calendar', path: '/calendario',
    intro: 'Tu agenda: citas, eventos y actividades con día y hora. Todo lo que programes queda aquí.',
    does: ['Agendar eventos con fecha y hora.', 'Ver tu mes completo de un vistazo.', 'Ver tus próximos eventos.'],
    steps: [
      { sel: '@form', title: 'Nuevo evento', text: 'Escribe el nombre del evento, elige el día y, si quieres, la hora.' },
      { sel: '@list', title: 'Tus próximos eventos', text: 'Aquí aparecen tus eventos ordenados por fecha.' },
    ],
    tips: ['Las rutinas que compres en la tienda con horario aparecen aquí solas.'],
    faq: [{ q: '¿Me avisa antes de un evento?', a: 'Sí, si activaste las notificaciones. Te llega un aviso antes de la hora.' }],
    keywords: ['calendario', 'evento', 'eventos', 'cita', 'citas', 'agenda', 'fecha', 'hora', 'recordatorio'],
  },
  facturas: {
    label: 'Facturas', icon: 'calendar', path: '/facturas',
    intro: 'Anota tus facturas y pagos con fecha límite (servicios, arriendo, SOAT, impuestos, cuotas). Te avisamos antes de que se venzan.',
    does: ['Guardar lo que hay que pagar o renovar, con su fecha y valor.', 'Recibir un aviso antes de la fecha.', 'Marcarlo como pagado (y registrarlo como gasto en Finanzas).', 'Ver qué meses vienen más pesados.'],
    steps: [
      { sel: '@kpis', title: 'Cómo vas', text: 'Cuántos están vencidos, cuántos vencen esta semana y cuánto tienes por pagar este mes.' },
      { sel: '@form', title: 'Agrega una factura', text: 'Usa una plantilla (Luz, SOAT, Arriendo…) o escribe el tuyo. Elige la fecha, y si se repite cada mes o año.' },
      { sel: '@list', title: 'Lo que viene', text: 'Ordenado por fecha. Pulsa “Pagar” para abrir la página oficial y “✓ Pagado” cuando termines.' },
      { sel: '@chart', title: 'Próximos 6 meses', text: 'Te muestra cuánto tienes por pagar cada mes para que te prepares.' },
    ],
    tips: ['Si algo se repite (luz, arriendo, SOAT), elige “Se repite”: al marcarlo pagado, el siguiente queda programado solo.', 'Activa las notificaciones del navegador para recibir los avisos en tu celular.', 'NEXORA no maneja tu dinero: “Pagar” abre la página oficial que tú indiques.'],
    faq: [{ q: '¿Cuándo me avisan?', a: 'El número de días que elijas antes de la fecha (por defecto 3). Un solo aviso por factura, entre las 7 am y las 9 pm.' }, { q: '¿Se paga desde NEXORA?', a: 'No. Tú pagas en la página oficial de la empresa; aquí solo llevas el control y marcas cuando pagaste.' }, { q: '¿Qué pasa al marcar pagado un vencimiento que se repite?', a: 'La fecha pasa al siguiente mes o año y vuelve a quedar pendiente.' }],
    keywords: ['vencimiento', 'vencimientos', 'factura', 'facturas', 'servicio', 'servicios', 'soat', 'impuesto', 'impuestos', 'pagar', 'pago', 'cuota', 'arriendo', 'vence', 'recibo'],
  },
  resumen: {
    label: 'Mi semana', icon: 'chart', path: '/resumen',
    intro: 'Un resumen de tus últimos 7 días comparado con la semana anterior: gastos, hábitos, tareas, facturas, estudio y sueño, con conclusiones claras.',
    does: ['Ver cómo te fue esta semana de un vistazo.', 'Leer qué cambió frente a la semana anterior.', 'Recibir el resumen por correo los domingos (opcional).'],
    steps: [
      { sel: '@kpis', title: 'Tu semana en números', text: 'Gastos, días con hábitos, tareas hechas y facturas por pagar.' },
      { sel: '@list', title: 'Lo que notamos', text: 'Conclusiones escritas con lo que registraste. Cada una te lleva a la sección para actuar.' },
      { sel: '@chart', title: 'Gráficas', text: 'Tus gastos por día contra la semana anterior y tus hábitos por día.' },
    ],
    tips: ['El resumen es tan bueno como lo que registras: anota tus gastos y hábitos el mismo día.', 'Activa el correo para recibirlo cada domingo sin abrir la app.'],
    faq: [{ q: '¿De dónde salen las conclusiones?', a: 'Solo de tus propios registros. Si no registraste algo, no se menciona.' }, { q: '¿Por qué las tareas se cuentan por fecha?', a: 'NEXORA todavía no guarda cuándo completaste cada tarea, así que cuenta las que tenían fecha dentro de la semana.' }],
    keywords: ['resumen', 'semana', 'semanal', 'conclusiones', 'reporte', 'informe', 'como voy', 'correo semanal'],
  },
  finanzas: {
    label: 'Finanzas', icon: 'money', path: '/finanzas',
    intro: 'Organiza tus ingresos, controla tus gastos y define cuánto quieres gastar por categoría.',
    does: ['Registrar lo que ganas y lo que gastas.', 'Crear presupuestos por categoría.', 'Ver en qué se va tu dinero.'],
    steps: [
      { sel: '@kpis', title: 'Tu balance del mes', text: 'Ingresos, gastos y lo que te queda este mes, comparado con el mes anterior.' },
      { sel: '@form', title: 'Registra un movimiento', text: 'Anota aquí cada ingreso o gasto. Elige si es ingreso o gasto, el valor y la fecha.' },
      { sel: '@chart', title: 'Tus gráficas', text: 'Se dibujan solas con lo que registras: evolución del balance y gastos por categoría.' },
    ],
    tips: ['Registra tus gastos el mismo día: así no se te olvida ninguno.', 'Crea un presupuesto por categoría para saber cuánto te queda.'],
    faq: [{ q: '¿Cómo registro un gasto?', a: 'En "Registrar movimiento": elige "Gasto", escribe en qué gastaste, cuánto y la fecha, y pulsa Guardar.' }, { q: '¿Dónde veo lo que registré?', a: 'En la lista de movimientos de esta misma página y en Estadísticas.' }],
    keywords: ['gasto', 'gastos', 'ingreso', 'ingresos', 'dinero', 'finanzas', 'plata', 'presupuesto', 'ahorro', 'deuda', 'balance'],
  },
  habitos: {
    label: 'Hábitos', icon: 'flame', path: '/habitos',
    intro: 'Crea hábitos que quieras incorporar a tu rutina y llévalos día a día para mantener la constancia.',
    does: ['Registrar un hábito cada día.', 'Ver tu constancia de las últimas semanas.', 'Comparar esta semana con la anterior.'],
    steps: [
      { sel: '@form', title: 'Registra un hábito', text: 'Escribe el hábito (por ejemplo "Tomar agua") y guárdalo cada vez que lo cumplas.' },
      { sel: '@chart', title: 'Tu constancia', text: 'Las barras y el calendario muestran qué días cumpliste.' },
    ],
    tips: ['Empieza con un solo hábito pequeño y fácil de cumplir.'],
    faq: [{ q: '¿Qué hábito puedo registrar?', a: 'Cualquiera: tomar agua, caminar, leer, dormir temprano…' }],
    keywords: ['habito', 'habitos', 'rutina', 'constancia', 'racha', 'agua'],
  },
  nutricion: {
    label: 'Alimentación', icon: 'food', path: '/nutricion',
    intro: 'Guarda tus recetas, planea tu semana de comidas, arma listas de compras y registra lo que comes.',
    does: ['Guardar recetas.', 'Planear el menú de la semana.', 'Crear listas de compras.', 'Registrar tus comidas.'],
    steps: [
      { sel: '@form', title: 'Agrega una receta', text: 'Escribe el nombre y las instrucciones. Después podrás ponerla en tu plan semanal.' },
      { sel: '[action="/nutricion/compras"]', title: 'Crea una lista de compras', text: 'Ponle un nombre (por ejemplo "Super del sábado") y luego añade los productos que necesitas.' },
      { sel: '[action="/nutricion/registro"]', title: 'Registra lo que comes', text: 'Anota cada comida del día. Con eso se llena la gráfica de comidas.' },
    ],
    tips: ['Arma tu lista de compras desde tus recetas.'],
    faq: [{ q: '¿Cómo planeo mi semana?', a: 'En "Plan semanal" elige una receta para cada comida del día.' }],
    keywords: ['comida', 'receta', 'recetas', 'alimentacion', 'nutricion', 'menu', 'compras', 'dieta'],
  },
  estudios: {
    label: 'Aprendizaje', icon: 'book', path: '/estudios',
    intro: 'Organiza tus cursos, tus lecciones y tus metas de aprendizaje, y registra cuánto estudias.',
    does: ['Crear cursos y lecciones.', 'Marcar tu avance.', 'Registrar sesiones de estudio.'],
    steps: [
      { sel: '[action="/estudios/objetivos"]', title: 'Define una meta', text: 'Escribe qué quieres lograr y para cuándo. Luego irás subiendo tu progreso.' },
      { sel: '@form', title: 'Crea un curso', text: 'Escribe el nombre de lo que estás aprendiendo. Después podrás añadirle lecciones y marcarlas.' },
      { sel: '[action="/estudios/sesiones"]', title: 'Registra una sesión de estudio', text: 'Indica cuántos minutos estudiaste hoy. Así se llena tu gráfica de estudio.' },
    ],
    tips: ['Divide un curso en lecciones pequeñas para avanzar sin presión.'],
    faq: [{ q: '¿Cómo registro que estudié hoy?', a: 'Usa "Registrar sesión de estudio" e indica cuántos minutos.' }],
    keywords: ['curso', 'cursos', 'estudio', 'estudios', 'aprender', 'aprendizaje', 'leccion', 'clase'],
  },
  trabajo: {
    label: 'Proyectos', icon: 'briefcase', path: '/trabajo',
    intro: 'Organiza tus proyectos en columnas según su estado: por hacer, en curso y terminado.',
    does: ['Crear proyectos.', 'Cambiar su estado a medida que avanzan.'],
    steps: [{ sel: '@form', title: 'Nuevo proyecto', text: 'Ponle nombre a tu proyecto y guárdalo. Aparecerá en la columna "Por hacer".' }],
    tips: ['Mueve el proyecto de columna cuando cambie su estado.'],
    faq: [{ q: '¿Cómo cambio el estado de un proyecto?', a: 'Dentro del proyecto elige el nuevo estado.' }],
    keywords: ['proyecto', 'proyectos', 'trabajo', 'tablero', 'kanban', 'pendientes laborales'],
  },
  documentos: {
    label: 'Documentos', icon: 'file', path: '/documentos',
    intro: 'Guarda aquí tus documentos importantes para encontrarlos fácilmente cuando los necesites.',
    does: ['Subir archivos.', 'Organizarlos en carpetas.', 'Marcar favoritos y descargarlos.'],
    steps: [{ sel: '@form', title: 'Sube un documento', text: 'Elige el archivo, ponle un nombre y, si quieres, una categoría.' }],
    tips: ['Marca con estrella tus documentos favoritos para tenerlos a mano.'],
    faq: [{ q: '¿Qué archivos puedo subir?', a: 'PDF, imágenes y documentos comunes, hasta el tamaño máximo permitido.' }],
    keywords: ['documento', 'documentos', 'archivo', 'archivos', 'subir', 'pdf', 'carpeta'],
  },
  salud: {
    label: 'Salud', icon: 'heart', path: '/salud',
    intro: 'Registra tu peso, tu sueño y tus citas médicas para cuidar mejor de ti.',
    does: ['Anotar tu peso y horas de sueño.', 'Agendar citas médicas.'],
    steps: [{ sel: '@form', title: 'Registra cómo estás hoy', text: 'Anota tu peso o tus horas de sueño. Con el tiempo verás tu evolución.' }],
    tips: ['Registra tu peso siempre a la misma hora para comparar mejor.'],
    faq: [{ q: '¿Cómo agendo una cita médica?', a: 'Usa "Agendar cita médica" más abajo en esta misma página.' }],
    keywords: ['salud', 'peso', 'sueno', 'medico', 'cita medica', 'medicina'],
  },
  estadisticas: {
    label: 'Estadísticas', icon: 'chart', path: '/estadisticas',
    intro: 'Un resumen visual de tu vida: hábitos, tareas y finanzas en gráficas fáciles de leer.',
    does: ['Ver tu progreso en gráficas.', 'Comparar semanas y meses.'],
    steps: [{ sel: '@chart', title: 'Tus gráficas', text: 'Cada gráfica resume una parte de tu vida. Se llenan con lo que registras en las demás secciones.' }],
    tips: ['Si una gráfica está vacía, registra algo en la sección correspondiente.'],
    faq: [{ q: '¿Por qué mis gráficas están vacías?', a: 'Se alimentan de lo que registras en Tareas, Hábitos y Finanzas.' }],
    keywords: ['estadistica', 'estadisticas', 'grafica', 'graficas', 'progreso', 'resumen'],
  },
  asistente: {
    label: 'Asistente', icon: 'bot', path: '/asistente',
    intro: 'Tu guía dentro de NEXORA: te explica cómo hacer cada cosa y responde preguntas sobre tus datos, como cuánto gastaste este mes o qué facturas tienes.',
    does: ['Explicarte para qué sirve cada sección.', 'Llevarte directo a donde necesitas ir.'],
    steps: [{ sel: '@form', title: 'Pregunta lo que quieras', text: 'Escribe, por ejemplo: "no sé cómo organizar mis gastos".' }],
    tips: ['Usa las sugerencias de abajo si no sabes qué preguntar.'],
    faq: [],
    keywords: ['asistente', 'ayuda', 'guia'],
  },
  familia: {
    label: 'Familia', icon: 'home', path: '/familia',
    intro: 'Un espacio compartido con tu familia o pareja: tareas de la casa, facturas, lista de compras y gastos del hogar. Lo demás de tu cuenta sigue siendo solo tuyo.',
    does: ['Crear un hogar e invitar a tu familia con un código.', 'Compartir tareas, facturas y compras.', 'Anotar gastos del hogar y ver quién le debe a quién.'],
    steps: [{ sel: '@form', title: 'Anota algo para todos', text: 'Elige el tipo, escribe de qué se trata y guárdalo: todos en el hogar lo ven.' }],
    tips: ['El código de invitación vale 7 días.', 'Solo se comparte lo que anotas en Hogar; tus finanzas y hábitos personales no.'],
    faq: [{ q: '¿Mis datos personales se comparten?', a: 'No. Solo lo que anotas dentro de Hogar lo ven los miembros.' }, { q: '¿Cómo se calcula quién debe?', a: 'Se suma lo que cada persona puso este mes en gastos del hogar y se reparte en partes iguales.' }],
    keywords: ['familia', 'pareja', 'compartir', 'casa', 'compras', 'mercado', 'deudas'],
  },
  deudas: {
    label: 'Deudas', icon: 'chart', path: '/deudas',
    intro: 'Registra tus deudas y cuotas (tarjeta, préstamo, vehículo…) y mira cuánto debes en total, cuánto pagas al mes y en qué fecha terminas.',
    does: ['Ver tu deuda total y tus cuotas del mes.', 'Saber cuándo quedas libre de deudas y cuánto pagarás en intereses.', 'Registrar pagos y recibir un aviso antes de cada cuota.'],
    steps: [{ sel: '@form', title: 'Registra una deuda', text: 'Pon cuánto debes hoy, la cuota mensual y, si la sabes, la tasa de interés anual.' }, { sel: '@list', title: 'Paga y mira cómo baja', text: 'Cada pago reduce el saldo y acerca la fecha en que terminas.' }],
    tips: ['Con la cuota y la tasa calculamos los meses que faltan.', 'Si pagas más que la cuota, terminas antes: se nota en la fecha.', 'Pagar primero la de mayor interés te ahorra dinero.'],
    faq: [{ q: '¿Los intereses se suman solos al saldo?', a: 'No. El saldo baja con tus pagos; si el banco te cobra intereses o cargos, usa “Corregir saldo” para ponerlo igual al del banco.' }, { q: '¿Qué significa que la cuota no alcanza?', a: 'Que la cuota es menor o igual a los intereses del mes: la deuda nunca bajaría. Te decimos la cuota mínima para que baje.' }],
    keywords: ['deuda', 'deudas', 'cuota', 'cuotas', 'prestamo', 'credito', 'tarjeta', 'debo'],
  },
  planes: {
    label: 'Mis planes', icon: 'target', path: '/planes',
    intro: 'Aquí viven los planes guiados que activas desde la Tienda (retos de ahorro, rutinas de ejercicio, hábitos, estudio). Cada día te decimos qué toca.',
    does: ['Ver qué te toca hoy en cada plan.', 'Marcar el día como hecho y que se registre en su sección.', 'Ponerte al día con los días que se te pasaron.'],
    steps: [{ sel: '@list', title: 'Tu plan de hoy', text: 'Lee lo que toca y pulsa “Ya lo hice” cuando lo cumplas.' }],
    tips: ['Si un día se te pasa, puedes marcarlo después en “Días que te faltan por marcar”.', 'Cada mañana te llega un correo con lo de hoy (puedes apagarlo en Avisos).'],
    faq: [{ q: '¿Qué pasa si marco un día por error?', a: 'Pulsa “Deshacer” en el día de hoy: se borra también lo que se registró en Ahorro, Fitness, Hábitos o Aprendizaje.' }, { q: '¿Puedo cambiar el valor del plan?', a: 'Sí, antes de marcar el primer día, en “Ajustar el plan a mi medida”.' }],
    keywords: ['plan', 'planes', 'reto', 'retos', 'rutina', 'hoy', 'que toca', 'comprado'],
  },
  ahorro: {
    label: 'Ahorro', icon: 'chart', path: '/ahorro',
    intro: 'Define una meta (vacaciones, moto, fondo de emergencia), abona lo que vayas ahorrando y mira cuánto te falta y si vas a tiempo.',
    does: ['Crear metas con valor y fecha límite opcional.', 'Abonar o retirar y ver el historial.', 'Saber cuánto ahorrar al mes para llegar a tiempo.'],
    steps: [{ sel: '@form', title: 'Crea tu primera meta', text: 'Ponle nombre, el valor que quieres juntar y, si quieres, una fecha.' }, { sel: '@list', title: 'Abona', text: 'Cada abono mueve la barra de progreso.' }],
    tips: ['Con fecha límite te decimos cuánto ahorrar cada mes.', 'Te avisamos por correo al llegar a la mitad y al cumplirla.'],
    faq: [{ q: '¿Esto descuenta de mis finanzas?', a: 'No: las metas son un registro aparte. Tus gastos e ingresos de Finanzas no cambian.' }, { q: '¿Cómo sé si voy atrasado?', a: 'Comparamos tu avance con el tiempo transcurrido desde que creaste la meta hasta su fecha límite.' }],
    keywords: ['ahorro', 'ahorrar', 'meta', 'metas', 'alcancia', 'objetivo de ahorro'],
  },
  avisos: {
    label: 'Avisos', icon: 'bot', path: '/avisos',
    intro: 'Elige qué te llega a tu correo: facturas por vencer, presupuestos, novedades de tu familia y tu resumen semanal.',
    does: ['Activar o apagar cada tipo de aviso.', 'Ver a qué correo te escribimos.'],
    steps: [{ sel: '@form', title: 'Elige tus avisos', text: 'Marca los que quieras y pulsa Guardar.' }],
    tips: ['Los avisos de facturas llegan el día que empieza tu aviso previo y no se repiten.', 'Las novedades de Familia se agrupan en un solo correo.'],
    faq: [{ q: '¿A qué correo llegan?', a: 'Al correo con el que te registraste.' }],
    keywords: ['avisos', 'correo', 'email', 'notificaciones', 'alertas'],
  },
  telegram: {
    label: 'Telegram', icon: 'bot', path: '/telegram',
    intro: 'Anota gastos, ingresos y tareas desde Telegram escribiendo un mensaje corto, sin abrir NEXORA.',
    does: ['Vincular tu Telegram con un código de un solo uso.', 'Escribir "almuerzo 18000" y que quede como gasto.', 'Consultar tu día y tus facturas desde el chat.'],
    steps: [{ sel: '@form', title: 'Genera tu código', text: 'Pulsa el botón, abre el bot en Telegram y envíale el código.' }],
    tips: ['El código dura 15 minutos y sirve una sola vez.', 'Solo responde en chats privados que tú vinculaste.'],
    faq: [{ q: '¿Cómo registro un ingreso?', a: 'Escribe "ingreso 500000 salario" o "+500000 salario".' }, { q: '¿Y una tarea?', a: 'Escribe "tarea llamar al banco mañana".' }],
    keywords: ['telegram', 'bot', 'rapido', 'mensaje', 'chat'],
  },
  tienda: {
    label: 'Tienda', icon: 'store', path: '/tienda',
    intro: 'Encuentra rutinas, recetas, cursos y planes ya preparados. Al obtenerlos se agregan solos a la sección que les corresponde.',
    does: ['Ver productos gratis y de pago.', 'Obtenerlos y encontrarlos en tu cuenta.'],
    steps: [{ sel: '@list', title: 'Productos disponibles', text: 'Pulsa un producto para ver los detalles y obtenerlo.' }],
    tips: ['Lo que obtienes se agrega solo a la sección correspondiente (por ejemplo, una rutina en Fitness).'],
    faq: [{ q: '¿Dónde veo lo que compré?', a: 'En "Mis compras" y también dentro de su sección.' }],
    keywords: ['tienda', 'comprar', 'compra', 'rutina', 'producto', 'pagar', 'pago'],
  },
  'mis-compras': {
    label: 'Mis compras', icon: 'bag', path: '/mis-compras',
    intro: 'Todo lo que has obtenido en la tienda, con acceso directo a su sección.',
    does: ['Ver tus compras.', 'Ir directo a donde quedó cada una.'],
    steps: [{ sel: '@list', title: 'Tus compras', text: 'Pulsa "Abrir" para ir a la sección donde quedó cada producto.' }],
    tips: [], faq: [],
    keywords: ['mis compras', 'compré', 'compras'],
  },
};

// Secciones tipo "módulo" (misma pantalla con distinto contenido).
const MODULE_HELP = {
  fitness: ['Fitness', 'fit', 'Registra tus entrenamientos y tu actividad física: qué hiciste, cuánto duró y cuándo.', 'Anota una actividad, por ejemplo "Caminata" con su duración en minutos.', ['fitness', 'ejercicio', 'entrenamiento', 'gimnasio', 'rutina de ejercicio']],
  hogar: ['Familia y hogar', 'home2', 'Lleva las tareas y pendientes de tu casa y tu familia.', 'Anota algo pendiente del hogar, por ejemplo "Pagar el recibo de luz".', ['hogar', 'casa', 'familia']],
  relaciones: ['Relaciones', 'heart', 'Acuérdate de las personas importantes y de cada cuándo hablar con ellas.', 'Anota a una persona o un recordatorio, por ejemplo "Llamar a mamá".', ['relaciones', 'contactos', 'amigos', 'pareja']],
  viajes: ['Viajes', 'plane', 'Planea tus viajes y controla su presupuesto.', 'Anota un destino con su fecha y presupuesto.', ['viaje', 'viajes', 'vacaciones', 'destino']],
  vehiculos: ['Vehículos', 'car', 'Controla el mantenimiento y los gastos de tus vehículos.', 'Anota un mantenimiento o gasto, por ejemplo "Cambio de aceite".', ['vehiculo', 'vehiculos', 'carro', 'moto', 'mantenimiento']],
  mascotas: ['Mascotas', 'paw', 'Cuida a tus mascotas: vacunas, citas con el veterinario y cuidados.', 'Anota un cuidado, por ejemplo "Vacuna de Luna".', ['mascota', 'mascotas', 'perro', 'gato', 'veterinario']],
  entretenimiento: ['Entretenimiento', 'film', 'Lleva tu lista de series, películas y planes de ocio.', 'Anota algo que quieras ver o hacer.', ['serie', 'series', 'pelicula', 'peliculas', 'ocio', 'entretenimiento']],
  objetivos: ['Objetivos', 'target', 'Define tus metas personales y mide su avance.', 'Escribe una meta y su progreso en porcentaje.', ['objetivo', 'objetivos', 'meta', 'metas']],
};
Object.entries(MODULE_HELP).forEach(([key, [label, icon, intro, example, keywords]]) => {
  PAGES[key] = {
    label, icon, path: '/' + key, intro,
    does: ['Anotar registros nuevos.', 'Ver tu historial ordenado.', 'Eliminar lo que ya no necesites.'],
    steps: [
      { sel: '@form', title: 'Nuevo registro', text: example },
      { sel: '@list', title: 'Tu historial', text: 'Todo lo que guardes aparece aquí, ordenado por fecha.' },
    ],
    tips: ['Los campos con "opcional" puedes dejarlos vacíos.'],
    faq: [{ q: '¿Qué pasa cuando guardo?', a: 'El registro aparece al instante en tu historial, justo debajo del formulario.' }],
    keywords,
  };
});

// Recorrido general (primera visita y "Ver recorrido de NEXORA").
const GLOBAL_TOUR = [
  { sel: null, title: '¡Bienvenido a NEXORA!', text: 'Este es tu espacio para organizar tu vida, administrar tus actividades y alcanzar tus objetivos. Te muestro cómo funciona en 6 pasos cortos.' },
  { sel: '@menu', title: 'Tu menú', text: 'Aquí están todas las secciones: tareas, calendario, finanzas, hábitos y más. Pulsa cualquiera para entrar.' },
  { sel: '@search', title: 'Buscador', text: 'Escribe lo que necesites (una tarea, un gasto, una sección) y te lo encuentra. También con Ctrl + K.' },
  { sel: '@notif', title: 'Avisos', text: 'Aquí te avisamos de tus eventos y tareas próximas.' },
  { sel: '@help', title: 'Ayuda siempre a mano', text: 'Este botón "¿Cómo funciona?" explica la página en la que estás. Úsalo cuando quieras.' },
  { sel: null, title: 'Empieza con algo sencillo', text: 'Entra a "Mi día" y añade tu primera tarea, o a "Finanzas" y anota un gasto. Cada sección te explica qué hacer.' },
];

const TIPS = [
  'Pulsa Ctrl + K para buscar cualquier cosa en NEXORA.',
  'Ponle fecha a tus tareas importantes: así te aparecen como vencidas si se te pasan.',
  'Registra tus gastos el mismo día para no olvidarlos.',
  'En "¿Cómo funciona?" encuentras la explicación de cada página.',
  'Las gráficas se llenan solas con lo que registras: no tienes que hacer nada más.',
  'Empieza con un solo hábito pequeño; es más fácil mantenerlo.',
  'Lo que obtienes en la Tienda se agrega solo a su sección.',
  'Puedes repetir cualquier recorrido guiado desde el Centro de ayuda.',
];

function publicKB() {
  return { pages: PAGES, globalTour: GLOBAL_TOUR, tips: TIPS };
}

module.exports = { PAGES, GLOBAL_TOUR, TIPS, publicKB };
