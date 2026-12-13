// Guías de la sección Recursos. Regla: lo que se dice de Autoría corresponde a lo que el sistema hace; lo legal se mantiene general y recomienda consultar a un abogado.
const P = (...a) => a;
module.exports = {
  'probar-autoria-de-una-cancion': {
    title: 'Cómo probar la autoría de una canción', kicker: 'Guía · Música', mins: 6,
    desc: 'Qué pruebas conviene tener de una canción, cómo guardarlas y cómo un registro con fecha te ayuda si alguien la copia o la publica como suya.',
    lead: 'Si alguien publica tu canción como suya, la discusión casi siempre se reduce a una pregunta: ¿quién puede demostrar que la tuvo primero? Esta guía explica qué reunir y cómo hacerlo antes de que haga falta.',
    sections: [
      { id: 'idea', h: 'La idea central', p: P('Probar autoría no es un solo documento: es un conjunto de pruebas que, juntas, cuentan una historia creíble. Las más valiosas son las que tienen una fecha que nadie puede cambiar después.', 'Un registro con fecha comprobable no dice quién es el autor por sí solo, pero demuestra que un archivo concreto existía en un momento concreto. Eso suele ser lo que se discute primero.') },
      { id: 'reunir', h: 'Qué conviene guardar', p: P('Cuanto más completo sea el rastro de creación, más difícil es discutirlo.'), list: P('El archivo final de la canción (WAV sin comprimir si lo tienes, y el MP3 que publicas).', 'El proyecto de tu programa de producción (Ableton, Logic, FL Studio, Pro Tools) con sus pistas.', 'Maquetas, borradores, grabaciones de voz del celular y versiones intermedias, con su fecha.', 'La letra y sus borradores, y las partituras o acordes si existen.', 'Correos o mensajes donde envías la canción a alguien, con fecha.') },
      { id: 'registrar', h: 'Cómo ayuda un registro con fecha', p: P('Al registrar un archivo en Autoría se calcula su huella digital (SHA-256) en tu navegador: el archivo no se sube. La huella queda en un libro encadenado y se registra en un sello de tiempo en Bitcoin (OpenTimestamps), de modo que la fecha puede comprobarse por separado.', 'Recibes un certificado en PDF con un enlace público: cualquiera puede verificar que ese archivo exacto fue registrado en esa fecha, sin ver el archivo.') },
      { id: 'orden', h: 'En qué orden hacerlo', list: P('Registra la maqueta cuando la termines, no solo la versión final.', 'Registra la versión final antes de enviarla a nadie y antes de subirla a plataformas.', 'Si haces cambios importantes, registra cada versión: cada una queda con su propia fecha.') },
      { id: 'limites', h: 'Qué no hace un registro privado', p: P('Un registro privado no reemplaza el registro oficial de derechos de autor de tu país y no decide por sí solo quién es el autor. Es una prueba de fecha y de contenido que se suma a las demás.', 'Para disputas serias, consulta a un abogado especializado en propiedad intelectual.') },
    ],
  },
  'registrar-antes-de-publicar': {
    title: 'Por qué registrar tu obra antes de publicarla', kicker: 'Guía · Buenas prácticas', mins: 4,
    desc: 'El mejor momento para dejar constancia de una obra es antes de enviarla o subirla. Estos son los momentos clave y por qué importan.',
    lead: 'La fecha de un registro vale más cuanto más antigua sea respecto a la publicación. Registrar después de que alguien ya la haya copiado deja menos margen.',
    sections: [
      { id: 'por-que', h: 'Por qué importa el orden', p: P('Quien demuestra que tuvo un archivo antes parte con ventaja. Si tu registro es anterior a la publicación de la otra persona, tu fecha respalda que el archivo ya existía antes.') },
      { id: 'momentos', h: 'Los momentos que más se agradecen', list: P('Antes de enviar una maqueta a un productor, una disquera o un cliente.', 'Antes de subir la canción a una plataforma de música o a redes sociales.', 'Antes de compartir un manuscrito, un guion o un diseño con un editor o un cliente.', 'Antes de participar en un concurso o convocatoria.', 'Cuando entregas un trabajo por encargo, para dejar constancia de lo que entregaste y cuándo.') },
      { id: 'versiones', h: 'Registra también las versiones', p: P('Una obra cambia. Registrar cada versión importante te permite demostrar la evolución y no solo el resultado final. En Autoría cada versión queda como un registro nuevo, enlazado a la misma obra, con su propia fecha.') },
      { id: 'costo', h: 'Es rápido y no sube tu archivo', p: P('Elegir el archivo y calcular su huella toma segundos. El archivo no sale de tu dispositivo, salvo que tú elijas guardar una copia cifrada de respaldo en tu plan.') },
    ],
  },
  'huella-digital-sha-256': {
    title: 'Qué es una huella digital (SHA-256) y por qué sirve', kicker: 'Guía · Conceptos', mins: 5,
    desc: 'Explicación sencilla de la huella digital SHA-256: qué es, por qué no revela tu archivo y cómo permite comprobar que no fue modificado.',
    lead: 'Es la base de todo registro: una forma de identificar un archivo sin tener que entregarlo.',
    sections: [
      { id: 'que-es', h: 'Qué es', p: P('Una huella digital SHA-256 es una cadena de 64 caracteres que se calcula a partir del contenido exacto de un archivo. Es como una firma matemática del archivo.', 'Si el archivo cambia aunque sea un solo byte, la huella resultante es completamente distinta.') },
      { id: 'propiedades', h: 'Por qué es útil', list: P('Es única en la práctica: dos archivos distintos no producen la misma huella.', 'Es de un solo sentido: desde la huella no se puede reconstruir el archivo.', 'Es reproducible: cualquiera con el mismo archivo obtiene la misma huella y puede comprobarla.') },
      { id: 'privacidad', h: 'Qué significa para tu privacidad', p: P('Como la huella no permite recuperar el archivo, se puede registrar y publicar sin exponer tu obra. En Autoría la huella se calcula en tu navegador y solo se envía esa cadena.') },
      { id: 'limite', h: 'Una limitación importante', p: P('La huella identifica el archivo exacto. Si conviertes un WAV a MP3 o recortas el audio, ya es otro archivo con otra huella. Por eso conviene registrar la versión original y, además, Autoría compara la huella acústica del audio para detectar la misma grabación en otro formato.') },
      { id: 'verificar', h: 'Cómo se verifica', p: P('Quien tenga el archivo puede calcular su huella y compararla con la del certificado. Si coinciden, es el mismo archivo. En Autoría esa comprobación es pública y gratuita desde la página de verificación.') },
    ],
  },
  'registro-privado-y-registro-oficial': {
    title: 'Registro privado vs. registro oficial de derechos de autor', kicker: 'Guía · Conceptos', mins: 5,
    desc: 'Qué diferencia hay entre dejar constancia privada de una obra y registrarla ante la oficina oficial de derechos de autor, y cuándo conviene cada uno.',
    lead: 'No son lo mismo ni compiten: cumplen funciones distintas, y a menudo se complementan.',
    sections: [
      { id: 'oficial', h: 'El registro oficial', p: P('Es el que se hace ante la oficina de derechos de autor de tu país (en Colombia, la Dirección Nacional de Derecho de Autor). Es un trámite público que deja constancia oficial de la obra y su titular. Los requisitos y costos cambian, así que consulta los vigentes en la entidad.') },
      { id: 'privado', h: 'El registro privado', p: P('Es una constancia técnica de que un archivo existía en una fecha y fue registrado por una cuenta. No tiene la naturaleza de un trámite oficial. Su fortaleza es la rapidez, el bajo costo y que la fecha pueda comprobarse de forma independiente.') },
      { id: 'cuando', h: 'Cuándo conviene cada uno', list: P('Privado: para dejar constancia rápida de borradores, versiones y entregas, antes de compartir una obra.', 'Oficial: para obras importantes o comerciales, o cuando necesitas el respaldo de un registro público.', 'Ambos: lo más sólido es combinarlos. El privado cubre el proceso creativo; el oficial, la obra terminada.') },
      { id: 'importante', h: 'Un punto importante', p: P('En muchos países los derechos de autor nacen con la creación de la obra, no con el registro. El registro es una prueba y una herramienta, no lo que concede el derecho. Para casos concretos, consulta a un abogado.') },
    ],
  },
  'evidencia-ante-un-plagio': {
    title: 'Qué hacer si alguien copia tu obra: reunir evidencia', kicker: 'Guía · Plagio', mins: 6,
    desc: 'Pasos prácticos para reunir evidencia cuando sospechas que copiaron tu obra: qué guardar, qué documentar y cuándo buscar ayuda legal.',
    lead: 'Si descubres que alguien usa tu obra sin permiso, lo primero es conservar pruebas con calma. Esta guía no es asesoría legal: es una lista práctica para empezar.',
    sections: [
      { id: 'calma', h: 'Primero, no reacciones a ciegas', p: P('Evita borrar tus propios archivos o discutir en público de inmediato. Lo más útil es documentar lo que ves antes de que cambie o desaparezca.') },
      { id: 'documentar', h: 'Documenta la copia', list: P('Guarda el enlace exacto donde aparece la obra copiada.', 'Haz capturas de pantalla con la fecha y la hora visibles.', 'Guarda una copia de la página como evidencia. En Autoría, desde el plan Creador puedes certificar una página web: se guarda una imagen completa y su código HTML, y se registran con fecha.', 'Anota quién la publicó, dónde y cuándo.') },
      { id: 'tuya', h: 'Reúne tus pruebas de autoría', list: P('Tu registro con fecha y su certificado.', 'Proyecto de producción, maquetas y versiones anteriores.', 'Correos o mensajes que muestren que la tuviste antes.', 'Si registraste en Autoría, la verificación pública permite a un tercero comprobar la fecha sin ver tu archivo.') },
      { id: 'comparar', h: 'Cómo ayuda la huella acústica', p: P('Si el audio es el mismo en otro formato, la huella acústica puede detectar que se trata de la misma grabación. Autoría la usa para avisarte cuando alguien registra una obra de audio muy parecida a una tuya ya registrada, sin revelar sus datos.') },
      { id: 'ayuda', h: 'Cuándo buscar ayuda legal', p: P('Si hay un uso comercial, una publicación masiva o daños económicos, consulta a un abogado de propiedad intelectual. Llevar tus pruebas ordenadas ahorra tiempo y costos. Autoría deja constancia de fechas; no decide quién es el autor ni reemplaza un proceso legal.') },
    ],
  },
  'llevar-tu-registro-a-un-proceso': {
    title: 'Cómo usar tu registro si tienes que defender tu autoría', kicker: 'Guía · Disputas', mins: 7,
    desc: 'Qué reunir, cómo presentar tu paquete de evidencia y ante quién acudir en Colombia si alguien disputa o copia tu obra. Guía práctica, no asesoría legal.',
    lead: 'Un registro privado no concede el derecho, pero ordena tus pruebas. Esta guía explica cómo llegar preparado a una disputa. No es asesoría legal: sirve para conversar mejor con un abogado.',
    sections: [
      { id: 'base', h: 'Dónde nace tu derecho', p: P('En Colombia el derecho de autor nace con la creación de la obra; el registro no es lo que lo concede. Por eso la clave en una disputa es probar que la creaste y cuándo, no tener un papel.', 'La Decisión Andina 351 presume autor, salvo prueba en contrario, a quien aparece identificado en la obra por su nombre, seudónimo u otro signo. Publica tus obras con tu nombre o seudónimo de forma consistente: ayuda más de lo que parece.') },
      { id: 'reunir', h: 'Qué reunir antes de actuar', list: P('El paquete de evidencia de cada registro (ZIP): certificado, sellos, llave pública y guía para verificarlos sin depender de Autoría.', 'La declaración de autoría sellada, con coautores y material de terceros.', 'La evidencia de proceso: bocetos, stems, sesiones del programa y versiones anteriores, cada una con su fecha.', 'El registro de divulgación: dónde y cuándo publicaste, y capturas web de esas publicaciones.', 'Correos, mensajes y testigos que muestren que tuviste la obra antes que la otra parte.') },
      { id: 'valor', h: 'Qué valor tiene', p: P('Los mensajes de datos son admisibles como prueba en Colombia (Ley 527 de 1999) y el juez los valora según la sana crítica, considerando qué tan confiable es el sistema que los generó y si se conservaron íntegros. Un sello de tiempo de una entidad acreditada por ONAC tiene un régimen propio (Decreto 333 de 2014); los sellos gratuitos de Autoría son verificables técnicamente, pero no tienen esa acreditación.', 'Tu registro prueba que un archivo existía en una fecha y que tu cuenta lo registró. No prueba por sí solo que seas el autor: por eso se combina con el proceso, la declaración y los testigos.') },
      { id: 'oficial', h: 'Registro oficial', p: P('Para obras importantes o comerciales, registra la obra ante la Dirección Nacional de Derecho de Autor (DNDA). Es independiente de Autoría y se suma a tus pruebas. Consulta en su sitio los requisitos vigentes de cada tipo de obra.') },
      { id: 'donde', h: 'Ante quién acudir', list: P('Una conversación o carta de un abogado de propiedad intelectual suele resolver muchos casos sin juicio.', 'Conciliación: es un paso común antes de demandar.', 'La DNDA tiene funciones jurisdiccionales en controversias civiles de derecho de autor (art. 24 del Código General del Proceso), con competencia a prevención frente a los jueces ordinarios. Verifica con tu abogado cuál conviene en tu caso.', 'Si hay uso comercial masivo, una denuncia penal puede ser una vía; también es un tema para tu abogado.') },
      { id: 'perito', h: 'El peritaje', p: P('En casos de plagio musical o visual, la similitud la valora un perito (por ejemplo, un musicólogo forense). Tu evidencia de proceso y de acceso previo es lo que más pesa para esa comparación: llévala ordenada.') },
      { id: 'limites', h: 'Límites', p: P('Autoría no es asesoría legal ni garantiza el resultado de un proceso. Las normas y trámites cambian: confirma siempre su texto vigente con un abogado especializado en propiedad intelectual.') },
    ],
  },
  'certificar-una-pagina-web': {
    title: 'Cómo dejar evidencia de lo que publica una página web', kicker: 'Guía · Evidencia digital', mins: 4,
    desc: 'Las páginas web cambian o desaparecen. Así puedes guardar una prueba de lo que estaba publicado en una fecha determinada.',
    lead: 'Una publicación, una oferta o una copia de tu obra pueden borrarse en minutos. Guardar la evidencia a tiempo marca la diferencia.',
    sections: [
      { id: 'problema', h: 'El problema', p: P('Una captura de pantalla casera es fácil de cuestionar: no tiene una fecha verificable ni demuestra que no fue editada. Y si el contenido se elimina, no hay forma de volver a verlo.') },
      { id: 'como', h: 'Cómo lo resuelve Autoría', p: P('Con la función Capturar web (desde el plan Creador), nuestro servidor abre la página, guarda una imagen completa tal como la ve y su código HTML, y registra ambos con fecha en el libro encadenado. Recibes un certificado con la huella.') },
      { id: 'alcance', h: 'Qué prueba y qué no', p: P('Es una prueba privada de lo que vio nuestro servidor en ese momento. Para un proceso judicial, un perito o un tercero de confianza puede darle más peso. Úsala como evidencia inicial y consúltalo con un abogado.') },
      { id: 'usos', h: 'Cuándo usarla', list: P('Cuando encuentras tu obra publicada por otra persona.', 'Para guardar una oferta, promoción o condiciones publicadas en un sitio.', 'Para dejar constancia de tu propia publicación en una fecha concreta.') },
    ],
  },
  'guardar-evidencia-de-una-conversacion': {
    title: 'Cómo guardar evidencia de una conversación (chat o correo)', kicker: 'Guía · Evidencia digital', mins: 5,
    desc: 'Cómo conservar y registrar con fecha una conversación de WhatsApp, un correo o un chat con IA para tener una prueba de lo que se dijo y cuándo.',
    lead: 'Los mensajes se borran, los correos se pierden y las capturas se cuestionan. Guardar la evidencia bien y a tiempo marca la diferencia.',
    sections: [
      { id: 'porque', h: 'Por qué una captura suelta no basta', p: P('Una imagen guardada en el celular no tiene una fecha que alguien más pueda comprobar y es fácil decir que fue editada. Un registro con fecha permite demostrar que ese archivo exacto existía en ese momento.') },
      { id: 'exportar', h: 'Guarda el original', list: P('WhatsApp: abre el chat, elige Exportar chat y guarda el archivo (con o sin archivos adjuntos).', 'Correo: guarda el mensaje completo como archivo (.eml o .pdf) y no solo una captura.', 'Chats con IA: usa la opción de exportar o descargar la conversación; si no existe, guarda capturas completas con la fecha visible.', 'No edites el archivo: cualquier cambio produce otra huella.') },
      { id: 'registrar', h: 'Regístralo con fecha', p: P('En Autoría elige el tipo Evidencia digital (chat, correo, captura) y sube el archivo: se calcula su huella en tu navegador y no sale de tu dispositivo. En la descripción anota quiénes participaron, en qué plataforma y cuándo ocurrió.') },
      { id: 'limites', h: 'Qué prueba y qué no', p: P('Prueba que ese archivo existía en esa fecha y fue registrado por tu cuenta. No prueba por sí solo que el contenido sea cierto ni que los mensajes no se hayan manipulado antes de exportarlos. Para un proceso legal, un perito puede darle más peso. Consulta a un abogado.') },
    ],
  },
};
