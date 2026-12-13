// Paquete de evidencia en ZIP: todo lo necesario para comprobar un registro sin depender de este sitio.
const db = require('./db');
const zip = require('./zip');
const signer = require('./sign');
const bitacora = require('./bitacora');
const decl = require('./declaracion');
const proceso = require('./proceso');
const divulgacion = require('./divulgacion');

const leeme = ({ r, base, S, tieneDecl, tieneBit, declCode, nProc, nDiv }) => `PAQUETE DE EVIDENCIA · ${S.site_name}
Registro ${r.code} · ${r.title}

QUÉ ES
Un conjunto de archivos que permite a un tercero (un perito, una autoridad, la otra parte) comprobar por su cuenta que la huella
de la obra existía en la fecha indicada y que el registro no fue alterado. No reemplaza el registro oficial ante la Dirección
Nacional de Derecho de Autor ni es asesoría legal; es una prueba técnica de existencia y de lo que el titular declaró.

QUÉ CONTIENE
- evidencia.json ........ datos del registro, huellas, cadena del libro, firma del servicio y eventos.
- llave-publica.pem ..... llave con la que el servicio firma cada registro (Ed25519).
- ${r.code}.ots ........... prueba OpenTimestamps (Bitcoin) de la huella del registro${r.has_ots ? '' : ' [aún no disponible al generar este paquete]'}.
- ${r.code}.tsr ........... sello de tiempo RFC 3161 de una autoridad externa${r.has_tsr ? '' : ' [aún no disponible al generar este paquete]'}.
${tieneDecl ? `- declaracion-autoria.txt .. declaración de autoría del titular; su huella SHA-256 es la del registro ${declCode} (${base}/v/${declCode}).\n` : ''}${nProc ? `- proceso.json ........... ${nProc} archivo(s) de proceso (bocetos, stems, sesiones) con su huella, fecha y código de certificado.\n` : ''}${nDiv ? `- divulgaciones.txt ...... ${nDiv} registro(s) de divulgación (dónde y cuándo se publicó), cada uno sellado.\n` : ''}${tieneBit ? '- bitacora.txt ............ bitácora de creación sellada del titular; su huella SHA-256 coincide con la de su registro.\n' : ''}
LA OBRA
El archivo de la obra NO va en este ZIP. Quien lo tenga puede calcular su huella SHA-256 y compararla con la de "evidencia.json"
(campo obra.sha256):  sha256sum ARCHIVO     (en Windows: certutil -hashfile ARCHIVO SHA256)
Huella registrada: ${r.file_hash}
Si coincide, ese archivo exacto es el que se registró en la fecha del registro. Si se cambia un solo byte, la huella cambia.

CÓMO VERIFICAR
1. Huella de la obra: ver arriba.
2. Cadena del libro: hash_registro = SHA256(hash_anterior|sha256_archivo|id_usuario|fecha_registro_ISO). Los datos están en evidencia.json.
3. Firma del servicio: el mensaje firmado y la firma (base64) están en evidencia.json; se verifica con llave-publica.pem (Ed25519).
4. Sello de Bitcoin:   ots verify -d ${r.entry_hash} ${r.code}.ots
5. Sello RFC 3161:     openssl ts -verify -digest ${r.entry_hash} -in ${r.code}.tsr -CAfile <cadena_de_la_autoridad.pem>
   (la cadena de certificados de la autoridad la publica el proveedor del sello${r.tsa_name ? ': ' + r.tsa_name : ''}).
Guía paso a paso: ${base}/verificacion-tecnica
Verificación pública del certificado: ${base}/v/${r.code}

LÍMITES
- La huella prueba que ese archivo existía en esa fecha; no prueba por sí sola quién lo creó. La autoría se apoya además en lo que el titular declaró
  y en la demás evidencia (versiones previas, bitácora, borradores, testigos, publicaciones).
- La declaración de autoría es del propio titular; ${S.site_name} no verifica que sea cierta.
- Para un proceso concreto, consulta a un abogado especializado en propiedad intelectual. Su valor lo decide la autoridad competente.

Generado: ${new Date().toISOString()}
`;

async function zipPaquete({ r, j, base, S }) {
  const [[ev]] = await db.query('SELECT ots, tsr FROM registrations WHERE id=?', [r.id]);
  const [[w]] = await db.query('SELECT * FROM works WHERE id=?', [r.work_id]);
  const d = await decl.latest(r.work_id); const bit = await bitacora.sealedText(w);
  const k = await signer.getKeys();
  const files = [];
  files.push({ name: 'evidencia.json', data: JSON.stringify(j, null, 2) }, { name: 'llave-publica.pem', data: k.pem });
  if (ev.ots) files.push({ name: r.code + '.ots', data: ev.ots });
  if (ev.tsr) files.push({ name: r.code + '.tsr', data: ev.tsr });
  if (d) files.push({ name: 'declaracion-autoria.txt', data: d.body });
  if (bit) files.push({ name: 'bitacora.txt', data: bit });
  const pr = await proceso.list(r.work_id); const dv = await divulgacion.list(r.work_id);
  if (pr.length) files.push({ name: 'proceso.json', data: JSON.stringify(pr.map((p) => ({ tipo: p.kind, archivo: p.filename, sha256: p.file_hash, tamano_bytes: Number(p.size_bytes), registrado_utc: new Date(p.registered_at).toISOString(), certificado: `${base}/v/${p.code}`, nota: p.note })), null, 2) });
  if (dv.length) files.push({ name: 'divulgaciones.txt', data: dv.slice().reverse().map((d) => d.body + 'Certificado: ' + base + '/v/' + d.code + '\n').join('\n---\n\n') });
  files.unshift({ name: 'LEEME.txt', data: leeme({ r, base, S, tieneDecl: !!d, tieneBit: !!bit, declCode: d && d.code, nProc: pr.length, nDiv: dv.length }) });
  return zip.build(files);
}
module.exports = { zip: zipPaquete };
