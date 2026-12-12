const TYPES = {
  musica: ['Música y audio', '🎵'], letra: ['Letra o poema', '✍️'], libro: ['Libro', '📘'], texto: ['Texto', '📄'],
  imagen: ['Imagen o ilustración', '🖼️'], logo: ['Logo o marca', '🎨'], foto: ['Fotografía', '📷'], diseno: ['Diseño', '📐'],
  video: ['Video', '🎬'], guion: ['Guion', '🎞️'], software: ['Software o código', '💻'], otro: ['Otro', '📁'],
};
const LICENSES = {
  'todos-los-derechos': 'Todos los derechos reservados', 'cc-by': 'Creative Commons BY (atribución)',
  'cc-by-sa': 'Creative Commons BY-SA', 'cc-by-nc': 'Creative Commons BY-NC (no comercial)',
  'cc-by-nd': 'Creative Commons BY-ND (sin derivadas)', cc0: 'CC0 (dominio público)', comercial: 'Licencia comercial (con precio)',
};
module.exports = { TYPES, LICENSES };
