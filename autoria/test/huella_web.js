process.env.SESSION_SECRET='test';process.env.R2_ACCOUNT_ID='a';process.env.R2_BUCKET='b';process.env.R2_ACCESS_KEY_ID='k';process.env.R2_SECRET_ACCESS_KEY='s';process.env.BASE_URL='http://localhost';process.env.RSS_SYNC='off';
const A=require('path').join(__dirname,'..')+'/';
// Huella acústica desde el navegador (registro "solo huella"): la misma grabación en MP3 coincide, una canción distinta no
const assert=require('assert');const fs=require('fs'),path=require('path'),os=require('os'),{execFileSync}=require('child_process');
const app=require(A+'server');const db=require(A+'lib/db');const {chromium}=require('playwright');const {createRegistration}=require(A+'lib/register');const ac=require(A+'lib/acoustic');
function wav(seed,file){let s=seed*2654435761>>>0;const rnd=()=>(s=(s*1664525+1013904223)>>>0)/4294967296;const sr=22050,notes=[220,247,262,294,330,349,392,440,494,523,587,659],n=sr/2,data=Buffer.alloc(140*n*2);let o=0;for(let i=0;i<140;i++){const f=notes[Math.floor(rnd()*12)];for(let t=0;t<n;t++){const x=(0.4*Math.sin(2*Math.PI*f*t/sr)+0.2*Math.sin(4*Math.PI*f*t/sr))*Math.min(1,t/800)*Math.min(1,(n-t)/800);data.writeInt16LE(Math.round(x*20000),o);o+=2}}const h=Buffer.alloc(44);h.write('RIFF',0);h.writeUInt32LE(36+data.length,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(sr,24);h.writeUInt32LE(sr*2,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(data.length,40);fs.writeFileSync(file,Buffer.concat([h,data]))}
(async()=>{if(!(await require(A+'lib/acoustic').available())){console.log('· fpcalc no instalado: se omite');console.log('\nTODO OK (huella web)');process.exit(0)}
const d=fs.mkdtempSync(path.join(os.tmpdir(),'e2e-'));const seed=Date.now()%90000+1000;wav(seed,d+'/orig.wav');wav(seed+9,d+'/otra.wav');
execFileSync('ffmpeg',['-loglevel','error','-y','-i',d+'/orig.wav','-b:a','96k','-af','volume=0.7',d+'/copia.mp3']);
const s=app.listen(0);const b='http://127.0.0.1:'+s.address().port;const br=await chromium.launch({executablePath:'/opt/pw-browsers/chromium',args:['--no-sandbox']});
const bc=require(A+'node_modules/bcryptjs');const mkU=async(t)=>{const em=`e2e${t}${Date.now()}@ex.com`;const [r]=await db.query("INSERT INTO users (email,name,password_hash,plan_id,plan_until) VALUES (?,?,?,'gratis',NULL)",[em,'Usuario '+t,bc.hashSync('Clave12345!',4)]);return {id:r.insertId,em}};
const U1=await mkU('1'),U2=await mkU('2');
// U1 ya tiene la obra original registrada (con huella)
const {workId,code}=await createRegistration({uid:U1.id,fileHash:'c'.repeat(64),ctx:{ip:'1.1.1.1'},file:{filename:'orig.wav',mime:'audio/wav',size:1,stored:null},work:{title:'Original de U1',type:'musica'}});
const [[rg]]=await db.query('SELECT id FROM registrations WHERE code=?',[code]);await ac.store({registrationId:rg.id,workId,userId:U1.id,file:d+'/orig.wav'});
// U2 registra desde el navegador (solo huella) el MP3 de otra calidad
async function registrar(U,file,titulo){const p=await br.newPage({viewport:{width:1100,height:900}});p.on('pageerror',e=>console.log('[pageerror]',e.message));
await p.goto(b+'/entrar');await p.fill('input[type=email]',U.em);await p.fill('input[type=password]','Clave12345!');await Promise.all([p.waitForNavigation(),p.click('form button')]);
await p.goto(b+'/registrar');await p.setInputFiles('#pick',file);await p.waitForFunction(()=>document.getElementById('fh').value.length===64&&!/Analizando|Calculando/.test(document.getElementById('st').textContent),null,{timeout:60000});
const afp=await p.inputValue('#afp');console.log(titulo,'→ afp enviada por el navegador:',afp.length,'caracteres');
await p.click('#next');await p.fill('#ttl',titulo);await p.click('#next');await p.click('#next').catch(()=>{});await p.check('#decl');
await Promise.all([p.waitForNavigation({timeout:30000}),p.evaluate(()=>document.getElementById('f').requestSubmit())]);const url=p.url();await p.close();return url}
const u1=await registrar(U2,d+'/copia.mp3','Mi copia en MP3');assert.match(u1,/\/obras\/\d+/);
await new Promise(r=>setTimeout(r,2500));
const [m]=await db.query('SELECT m.similarity,m.user_id,m.other_user_id FROM audio_matches m WHERE m.user_id=? AND m.other_user_id=?',[U2.id,U1.id]);
assert.strictEqual(m.length,1,'el MP3 registrado desde el navegador coincide con el original de otro usuario');assert.ok(Number(m[0].similarity)>=0.9);console.log('✔ registro solo-huella desde el navegador: coincide con el original (similitud '+m[0].similarity+')');
const u2=await registrar(U2,d+'/otra.wav','Una canción distinta');await new Promise(r=>setTimeout(r,2500));
const [m2]=await db.query("SELECT COUNT(*) n FROM audio_matches m JOIN works w ON w.id=m.work_id WHERE w.title='Una canción distinta' AND w.user_id=?",[U2.id]);assert.strictEqual(m2[0].n,0);console.log('✔ una canción distinta no coincide');console.log('\nTODO OK (huella web)');
await br.close();s.close();process.exit(0)})().catch(e=>{console.error('✖',e);process.exit(1)})
