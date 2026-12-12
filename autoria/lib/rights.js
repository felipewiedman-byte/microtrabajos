// Datos de derechos que declara el titular (no los verificamos con la disquera ni la sociedad: se muestran como "declarados")
const SOCIETIES = ['BMI', 'ASCAP', 'SESAC', 'SAYCO', 'ACINPRO', 'SGAE', 'SACM', 'SADAIC', 'SAYCE', 'APDAYC', 'SCD', 'PRS for Music', 'SOCAN', 'GEMA', 'SACEM', 'SIAE', 'ECAD', 'UBC'];
const DISTRIBUTORS = ['TuneCore', 'DistroKid', 'CD Baby', 'Amuse', 'Ditto Music', 'ONErpm', 'Believe', 'The Orchard', 'Symphonic', 'RouteNote', 'UnitedMasters', 'Stem'];
const squash = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
// Campo: [clave, rótulo, máximo]
const TEXT = [['rights_label', 'Disquera o sello', 120], ['rights_distributor', 'Distribuidor digital', 120], ['rights_society', 'Sociedad de gestión', 80], ['rights_society_id', 'N.º de socio o IPI/CAE', 60]];
const CODES = [['isrc', 'ISRC'], ['iswc', 'ISWC'], ['upc', 'UPC / EAN']];
const FIELDS = [...TEXT.map(([k, l]) => [k, l]), ...CODES];

// Devuelve { v: valores limpios, error } a partir de lo que llega del formulario o la API
function parse(b = {}) {
  const v = {}; let error = '';
  for (const [k, , n] of TEXT) v[k] = squash(b[k], n) || null;
  const isrc = String(b.isrc || '').toUpperCase().replace(/[\s-]/g, '');
  const iswc = String(b.iswc || '').toUpperCase().replace(/[\s.-]/g, '');
  const upc = String(b.upc || '').replace(/[\s-]/g, '');
  if (isrc && !/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(isrc)) error = 'El ISRC no tiene el formato correcto (12 caracteres, por ejemplo CO-A1B-26-00001).';
  else if (iswc && !/^T\d{10}$/.test(iswc)) error = 'El ISWC no tiene el formato correcto (por ejemplo T-123.456.789-0).';
  else if (upc && !/^\d{12,14}$/.test(upc)) error = 'El UPC/EAN debe tener entre 12 y 14 números.';
  v.isrc = isrc && !error ? isrc : null; v.iswc = iswc && !error ? iswc.replace(/^T(\d{3})(\d{3})(\d{3})(\d)$/, 'T-$1.$2.$3-$4') : null; v.upc = upc && !error ? upc : null;
  return { v, error };
}
// Filas para mostrar en el certificado: [rótulo, valor]
const rows = (r) => FIELDS.map(([k, l]) => [l, r[k]]).filter((x) => x[1]);
// Versión compacta para el certificado (tres filas como máximo, para que quepa en una hoja)
function grouped(r) {
  const out = [];
  const lab = [r.rights_label, r.rights_distributor].filter(Boolean);
  if (lab.length) out.push([r.rights_label && r.rights_distributor ? 'Disquera / Distribuidor' : r.rights_label ? 'Disquera o sello' : 'Distribuidor digital', lab.join(' · ')]);
  if (r.rights_society) out.push(['Sociedad de gestión', r.rights_society + (r.rights_society_id ? ' · ' + r.rights_society_id : '') + ' (declarado)']);
  else if (r.rights_society_id) out.push(['N.º de socio o IPI/CAE', r.rights_society_id]);
  const cod = [r.isrc && 'ISRC ' + r.isrc, r.iswc && 'ISWC ' + r.iswc, r.upc && 'UPC ' + r.upc].filter(Boolean);
  if (cod.length) out.push(['Códigos', cod.join(' · ')]);
  return out;
}
module.exports = { SOCIETIES, DISTRIBUTORS, FIELDS, TEXT, parse, rows, grouped };
