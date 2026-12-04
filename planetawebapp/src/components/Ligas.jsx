import { useEffect, useState } from 'react'
import { X, Trophy, Copy, Plus } from 'lucide-react'
import { useSite } from '../site'

const PROV = { mercadopago: 'Mercado Pago', paypal: 'PayPal', stripe: 'Tarjeta (Stripe)' }
async function req(method, url, body) {
  const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
  let d = {}; try { d = await r.json() } catch {}
  if (!r.ok) throw new Error(d.error || 'Error del servidor.'); return d
}
const n = new Intl.NumberFormat('es-CO'), day = t => new Date(t).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })

// botón del menú lateral: solo aparece si el administrador activó las ligas
export function LigasRail() {
  const site = useSite()
  if (site.leaguesOn !== true) return null
  return <button className="rail-plans" onClick={() => dispatchEvent(new CustomEvent('planeta:ligas'))} aria-label="Ligas de pronósticos" data-tip="Ligas de pronósticos"><Trophy size={20} strokeWidth={1.75} /></button>
}

function Pay({ league, cur }) {
  const [opts, setOpts] = useState(null), [busy, setBusy] = useState(''), [err, setErr] = useState('')
  useEffect(() => { req('GET', '/api/pay/options').then(setOpts).catch(() => setOpts({ providers: [] })) }, [])
  const go = async prov => { setErr(''); setBusy(prov); try { const d = await req('POST', '/api/pay', { item: 'liga', targetId: league.id, provider: prov }); if (!d.url) throw new Error('La pasarela no devolvió el enlace de pago.'); location.href = d.url } catch (e) { setErr(e.message); setBusy('') } }
  if (!opts) return <div className="empty">Cargando…</div>
  if (!opts.providers.length) return <div className="banner">Los pagos en línea aún no están activos.</div>
  return <div className="sell-pay"><div className="meta" style={{ display: 'block' }}>Entrada: {n.format(league.fee)} {cur}. Pagas y entras al instante.</div>
    {opts.providers.map((p, i) => <button key={p} className={'btn block' + (i ? ' ghost' : '')} disabled={!!busy} onClick={() => go(p)}>{busy === p ? 'Abriendo el pago…' : 'Pagar con ' + PROV[p]}</button>)}
    {err && <div className="banner">{err}</div>}</div>
}

function Detail({ id, cfg, onBack }) {
  const [l, setL] = useState(null), [err, setErr] = useState(''), [ok, setOk] = useState('')
  useEffect(() => { req('GET', '/api/ligas/' + id).then(setL).catch(e => setErr(e.message)) }, [id])
  if (!l) return <div className="empty">{err || 'Cargando…'}</div>
  const copy = () => { navigator.clipboard?.writeText(l.code).then(() => setOk('Código copiado')).catch(() => setOk('Código: ' + l.code)) }
  const st = l.status === 'open' ? 'Termina el ' + day(l.ends) : l.status === 'void' ? 'Anulada: se devuelve la entrada' : 'Terminó'
  return <div className="sell-item">
    <button className="btn ghost sm" onClick={onBack}>← Mis ligas</button>
    <h3 style={{ margin: '8px 0 2px' }}>{l.duel ? '⚔️ ' : ''}{l.name}</h3>{l.duel && <div className="meta" style={{ display: 'block' }}>Duelo: solo 2 jugadores. Pásale el código a tu rival.</div>}
    <div className="meta" style={{ display: 'block' }}>{l.fee ? `Entrada ${n.format(l.fee)} ${cfg.currency}` : 'Gratis'} · {st}</div>
    <div className="row" style={{ gap: 8, margin: '8px 0' }}><b style={{ letterSpacing: 2 }}>Código: {l.code}</b><button className="btn ghost sm" onClick={copy}><Copy size={13} /> Copiar</button></div>
    {ok && <div className="meta" style={{ display: 'block' }}>{ok}</div>}
    {l.fee > 0 && <div className="meta" style={{ display: 'block' }}>Bote actual: {n.format(l.pot.prize)} {cfg.currency} ({l.pot.payers} pagaron, la casa se queda el {l.commission}%)</div>}
    {l.fee > 0 && !l.paid && l.joinOpen && <Pay league={l} cur={cfg.currency} />}
    {l.member && <><h4 style={{ margin: '12px 0 4px' }}>Tabla</h4>
      <ol style={{ paddingLeft: 20, margin: 0 }}>{l.standings.map(r => <li key={r.uid} style={{ margin: '3px 0' }}><b>{r.name}</b> · {r.pts} pts <span className="meta">({r.n} pronósticos){l.fee > 0 && !r.paid ? ' · sin pagar' : ''}</span></li>)}</ol>
      <p className="meta" style={{ display: 'block', marginTop: 8 }}>Suma puntos con tus pronósticos de los partidos. Lo que pronostiques entre ahora y el final de la liga cuenta.</p>
      <a className="btn block" href="/partidos">Ir a pronosticar partidos</a></>}
    {l.prizes.length > 0 && <div className="banner" style={{ marginTop: 8 }}>{l.prizes.map((p, i) => <div key={i}>{p.kind === 'reembolso' ? 'Reembolso' : 'Premio'}: {p.name} · {n.format(p.amount)} {cfg.currency}{p.paid ? ' (pagado)' : ' (pendiente de pago)'}</div>)}</div>}
  </div>
}

export default function Ligas({ user, onAuth }) {
  const [open, setOpen] = useState(false), [cfg, setCfg] = useState(null), [view, setView] = useState('list'), [sel, setSel] = useState(null), [err, setErr] = useState('')
  const [name, setName] = useState(''), [duel, setDuel] = useState(false), [fee, setFee] = useState(0), [period, setPeriod] = useState('week'), [code, setCode] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { const f = () => setOpen(true); addEventListener('planeta:ligas', f); if (new URLSearchParams(location.search).has('ligas')) setOpen(true); return () => removeEventListener('planeta:ligas', f) }, [])
  const load = () => req('GET', '/api/ligas').then(setCfg).catch(e => setErr(e.message))
  useEffect(() => { if (open && user) load() }, [open, user])
  if (!open) return null
  const close = () => { setOpen(false); setView('list'); setSel(null); setErr('') }
  const create = async () => { setErr(''); setBusy(true); try { const d = await req('POST', '/api/ligas', { name, fee: +fee || 0, period, duel }); setName(''); setFee(0); await load(); setSel(d.id); setView('one') } catch (e) { setErr(e.message) } setBusy(false) }
  const join = async () => { setErr(''); setBusy(true); try { const d = await req('POST', '/api/ligas/join', { code }); setCode(''); await load(); setSel(d.id); setView('one') } catch (e) { setErr(e.message) } setBusy(false) }
  return <div className="sheet-bg" onClick={close}><div className="auth sell" onClick={e => e.stopPropagation()}>
    <div className="row"><h2 className="grow" style={{ margin: 0 }}><Trophy size={18} /> Ligas de pronósticos</h2><button className="icon" onClick={close} aria-label="Cerrar"><X size={16} /></button></div>
    {!user ? <div className="sell-item"><p className="meta" style={{ display: 'block' }}>Entra para crear o unirte a una liga.</p><div className="row"><button className="btn" onClick={() => { close(); onAuth('register') }}>Crear cuenta</button><button className="btn ghost" onClick={() => { close(); onAuth('login') }}>Entrar</button></div></div>
      : !cfg ? <div className="empty">{err || 'Cargando…'}</div> : !cfg.on ? <div className="empty">Las ligas no están activas todavía.</div>
      : view === 'one' && sel ? <Detail id={sel} cfg={cfg} onBack={() => { setView('list'); load() }} />
      : <div className="sell-list-wrap">
        <p className="meta" style={{ display: 'block' }}>Compite con tus amigos: gana quien más puntos sume con sus pronósticos.</p>
        {err && <div className="banner">{err}</div>}
        <div className="sell-item"><b>Unirme con un código</b><div className="row" style={{ gap: 8, marginTop: 6 }}><input className="field grow" placeholder="Código (6 letras)" value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={8} /><button className="btn" disabled={busy || code.length < 4} onClick={join}>Entrar</button></div></div>
        <div className="sell-item"><b>Crear una liga</b>
          <input className="field" style={{ margin: '6px 0' }} placeholder="Nombre (ej. Los parceros)" value={name} maxLength={40} onChange={e => setName(e.target.value)} />
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <select className="field" value={period} onChange={e => setPeriod(e.target.value)}><option value="week">Hasta el domingo</option><option value="month">30 días</option></select>
            {cfg.paid && <input className="field" type="number" min="0" style={{ width: 150 }} placeholder={`Entrada (0 = gratis)`} value={fee || ''} onChange={e => setFee(e.target.value)} />}
            <label className="row" style={{ gap: 6, fontSize: 13 }}><input type="checkbox" checked={duel} onChange={e => setDuel(e.target.checked)} /> Duelo 1 contra 1</label>
            <button className="btn grow" disabled={busy || name.trim().length < 3} onClick={create}><Plus size={14} /> Crear</button></div>
          {cfg.paid && <small className="meta" style={{ display: 'block', marginTop: 6 }}>Con entrada: de {n.format(cfg.min)} a {n.format(cfg.max)} {cfg.currency}. El ganador se lleva el bote menos {cfg.commission}% de la casa.</small>}</div>
        <h4 style={{ margin: '12px 0 4px' }}>Mis ligas</h4>
        {!cfg.leagues.length ? <p className="meta" style={{ display: 'block' }}>Aún no estás en ninguna.</p> : cfg.leagues.map(l => <button key={l.id} className="pl-item" onClick={() => { setSel(l.id); setView('one') }}><span><b>{l.name}</b><small style={{ display: 'block' }}>{l.fee ? n.format(l.fee) + ' ' + cfg.currency : 'Gratis'} · {l.status === 'open' ? (l.member || !l.fee ? 'en juego' : 'falta pagar tu entrada') : 'terminada'}</small></span></button>)}
      </div>}
  </div></div>
}
