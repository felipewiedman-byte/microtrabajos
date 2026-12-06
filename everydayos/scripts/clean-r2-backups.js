// Limpieza puntual de backups/ en R2: deja SOLO el más reciente de cada tipo
// (vitrina-*.db, everydayos_*.enc, ...) y borra el resto.
//
//   node scripts/clean-r2-backups.js           -> muestra qué haría (NO borra)
//   node scripts/clean-r2-backups.js --apply   -> borra
//
// Solo considera archivos que parecen backups (.db, .sql, .sql.gz, .enc) dentro
// de backups/; cualquier otro objeto se ignora.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const BACKUP_FILE = /\.(db|sql|sql\.gz|sql\.gz\.enc|enc)$/i;

// "backups/nexora/everydayos_2026..." y "backups/vitrina-2026-12-05.db" -> grupos distintos.
function groupOf(key) {
  const base = key.split('/').pop();
  const m = /^(.*?)[-_]\d{4}-?\d{2}-?\d{2}/.exec(base);
  return (key.split('/').slice(0, -1).join('/') + '/' + (m ? m[1] : base)).toLowerCase();
}

// Devuelve { keep: [...], remove: [...] } conservando el más reciente por grupo.
function plan(objects) {
  const groups = new Map();
  for (const o of objects) {
    if (!o.Key || !BACKUP_FILE.test(o.Key) || !o.LastModified) continue;
    const g = groupOf(o.Key);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(o);
  }
  const keep = []; const remove = [];
  for (const [g, list] of groups) {
    list.sort((a, b) => new Date(b.LastModified) - new Date(a.LastModified));
    keep.push({ group: g, key: list[0].Key });
    list.slice(1).forEach((o) => remove.push({ group: g, key: o.Key }));
  }
  return { keep, remove };
}

async function main() {
  const apply = process.argv.includes('--apply');
  const { ListObjectsV2Command, DeleteObjectsCommand } = require('@aws-sdk/client-s3');
  const settings = require('../lib/settings');
  const { getClient } = require('../lib/storage');
  const client = await getClient();
  const bucket = await settings.getSetting('r2_bucket');
  const listed = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: 'backups/' }));
  const { keep, remove } = plan(listed.Contents || []);

  console.log('SE CONSERVA (el más reciente de cada tipo):');
  keep.forEach((k) => console.log('  +', k.key));
  console.log(`\n${apply ? 'SE BORRA' : 'SE BORRARÍA'} (${remove.length}):`);
  remove.forEach((r) => console.log('  -', r.key));

  if (!apply) { console.log('\nNo se borró nada. Si es correcto, corre de nuevo con --apply.'); return; }
  for (let i = 0; i < remove.length; i += 1000) {
    await client.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: remove.slice(i, i + 1000).map((r) => ({ Key: r.key })) } }));
  }
  console.log(`\nBorrados ${remove.length}.`);
}

module.exports = { plan, groupOf };
if (require.main === module) main().then(() => process.exit(0)).catch((e) => { console.error('Error:', e.message); process.exit(1); });
