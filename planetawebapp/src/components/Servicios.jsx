import { useEffect, useState } from 'react'
import { X, Wrench, Plus, MessageCircle, Trash2 } from 'lucide-react'
import { useSite } from '../site'
import { PayButtons } from './Sell'

async function req(method, url, body) {
  const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
  let d = {}; try { d = await r.json() } catch {}
  if (!r.ok) throw new Error(d.error || 'Error del servidor.'); return d
}
const n = new Intl.NumberFormat('es-CO'), until = t => new Date(t).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })

// botón del menú lateral: solo aparece si el administrador activó los servicios
export function ServiciosRail() {
  const site = useSite()
  if (site.servicesOn !== true) return null
  return <button className="rail-plans" onClick={() => dispatchEvent(new CustomEvent('planeta:servicios'))} aria-label="Servicios" data-tip="Servicios"><Wrench size={20} strokeWidth={1.75} /></button>
}

function Mine({ cats, opts, onNew }) {
  const site = useSite(), [list, setList] = useState(null), [err, setErr] = useState('')
  const load = () => req('GET', '/api/my/services').then(d => setList(d.services)).catch(e => setErr(e.message))
  useEffect(() => { load() }, [])
  const del = async id => { if (!confirm('¿Borrar este servicio?')) return; try { await req('DELETE', '/api/services/' + id); load() } catch (e) { setErr(e.message) } }
  if (!list) return <div className="empty">{err || 'Cargando…'}</div>
  return <div className="sell-list-wrap">
    {err && <div className="banner">{err}</div>}
    {!list.length && <p className="meta" style={{ display: 'block' }}>Aún no has publicado ningún servicio.</p>}
    {list.map(s => { const on = s.active_until > Date.now(); return <div key={s.id} className="sell-item">
      <div className="row"><b className="grow">{s.title}</b><button className="icon" onClick={() => del(s.id)} aria-label="Borrar"><Trash2 size={15} /></button></div>
      <div className="meta" style={{ display: 'block' }}>{cats[s.cat]} · {on ? <span style={{ color: '#4cc9a0' }}>Visible hasta el {until(s.active_until)}</span> : <span style={{ color: '#ff8a8a' }}>No visible: renueva para publicarlo</span>}</div>
      <ul className="sell-list">{(site.planServicio?.perks || []).map((x, i) => <li key={i}>{x}</li>)}</ul>
      <PayButtons opts={opts} item="servicio" targetId={s.id} label={on ? `Extender ${site.planServicio?.days || 30} días más:` : `Publícalo ${site.planServicio?.days || 30} días:`} /></div> })}
    <button className="btn block" onClick={onNew}><Plus size={14} /> Publicar otro servicio</button>
  </div>
}

function Form({ cats, user, onDone }) {
  const [f, setF] = useState({ title: '', cat: '', text: '', price: '', city: user?.city || '', whatsapp: user?.bizWhatsapp || '' }), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const set = (k, v) => setF({ ...f, [k]: v })
  const send = async () => { setErr(''); setBusy(true); try { const d = await req('POST', '/api/services', { ...f, price: +f.price || 0 }); onDone(d) } catch (e) { setErr(e.message); setBusy(false) } }
  return <div className="sell-item">
    <input className="field" style={{ margin: '4px 0' }} placeholder="Qué ofreces (ej. Plomero a domicilio 24 h)" maxLength={70} value={f.title} onChange={e => set('title', e.target.value)} />
    <select className="field" style={{ margin: '4px 0' }} value={f.cat} onChange={e => set('cat', e.target.value)}><option value="">Categoría…</option>{Object.entries(cats).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
    <textarea className="field" style={{ margin: '4px 0' }} rows={4} placeholder="Qué incluye, cómo trabajas, zonas que cubres…" maxLength={600} value={f.text} onChange={e => set('text', e.target.value)} />
    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
      <input className="field grow" placeholder="Ciudad" value={f.city} onChange={e => set('city', e.target.value)} />
      <input className="field grow" type="number" min="0" placeholder="Precio desde (opcional)" value={f.price} onChange={e => set('price', e.target.value)} />
      <input className="field grow" placeholder="WhatsApp con código de país" value={f.whatsapp} onChange={e => set('whatsapp', e.target.value)} />
    </div>
    {err && <div className="banner">{err}</div>}
    <button className="btn block" disabled={busy} onClick={send}>{busy ? 'Publicando…' : 'Publicar servicio'}</button>
  </div>
}

export default function Servicios({ user, onAuth }) {
  const site = useSite(), [open, setOpen] = useState(false), [view, setView] = useState('list'), [data, setData] = useState(null), [opts, setOpts] = useState(null)
  const [cat, setCat] = useState(''), [q, setQ] = useState(''), [city, setCity] = useState(''), [err, setErr] = useState(''), [msg, setMsg] = useState('')
  useEffect(() => { const f = () => setOpen(true); addEventListener('planeta:servicios', f); return () => removeEventListener('planeta:servicios', f) }, [])
  useEffect(() => { if (!open) return; const t = setTimeout(() => req('GET', '/api/services?' + new URLSearchParams({ cat, q, city })).then(setData).catch(e => setErr(e.message)), 250); return () => clearTimeout(t) }, [open, cat, q, city, view])
  useEffect(() => { if (open && user && !opts) req('GET', '/api/pay/options').then(setOpts).catch(() => setOpts({ providers: [] })) }, [open, user])
  if (!open) return null
  const close = () => { setOpen(false); setView('list'); setMsg('') }
  const cats = data?.cats || {}
  const wa = s => 'https://wa.me/' + s.whatsapp + '?text=' + encodeURIComponent('Hola, vi tu servicio "' + s.title + '" en ' + (site.name || 'la web') + '.')
  return <div className="sheet-bg" onClick={close}><div className="auth sell" onClick={e => e.stopPropagation()}>
    <div className="row"><h2 className="grow" style={{ margin: 0 }}><Wrench size={18} /> Servicios</h2><button className="icon" onClick={close} aria-label="Cerrar"><X size={16} /></button></div>
    {data && !data.on ? <div className="empty">Los servicios no están activos todavía.</div> : <>
      <div className="row" style={{ gap: 6, margin: '8px 0' }}>
        <button className={'btn sm' + (view === 'list' ? '' : ' ghost')} onClick={() => setView('list')}>Buscar</button>
        <button className={'btn sm' + (view === 'mine' || view === 'new' ? '' : ' ghost')} onClick={() => user ? setView('mine') : (close(), onAuth('login'))}>Mis servicios</button></div>
      {msg && <div className="banner">{msg}</div>}
      {view === 'new' && user && <Form cats={cats} user={user} onDone={d => { setMsg(d.freeDays ? `¡Publicado! Estará visible ${d.freeDays} días gratis. Después lo renuevas aquí.` : 'Publicado. Actívalo con el pago para que se vea.'); setView('mine') }} />}
      {view === 'mine' && user && opts && <Mine cats={cats} opts={opts} onNew={() => { setMsg(''); setView('new') }} />}
      {view === 'list' && <div className="sell-list-wrap">
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <input className="field grow" placeholder="Buscar (plomero, clases…)" value={q} onChange={e => setQ(e.target.value)} />
          <input className="field" style={{ width: 140 }} placeholder="Ciudad" value={city} onChange={e => setCity(e.target.value)} /></div>
        <div className="chips" style={{ margin: '6px 0' }}><button className={'chip' + (cat === '' ? ' on' : '')} onClick={() => setCat('')}>Todo</button>{Object.entries(cats).map(([k, v]) => <button key={k} className={'chip' + (cat === k ? ' on' : '')} onClick={() => setCat(k)}>{v}</button>)}</div>
        {err && <div className="banner">{err}</div>}
        {!data ? <div className="empty">Cargando…</div> : !data.services.length ? <div className="empty">Aún no hay servicios aquí. ¡Sé el primero en publicar!</div> : data.services.map(s => <div key={s.id} className="sell-item">
          <b>{s.title}</b><div className="meta" style={{ display: 'block' }}>{cats[s.cat]} · {s.city}{s.price > 0 ? ' · desde ' + n.format(s.price) + ' ' + (site.currency || 'COP') : ''} · por {s.name}</div>
          <p style={{ margin: '6px 0' }}>{s.text}</p>
          <a className="btn block" href={wa(s)} target="_blank" rel="noopener noreferrer"><MessageCircle size={14} /> Escribir por WhatsApp</a></div>)}
        <button className="btn block ghost" onClick={() => user ? (setMsg(''), setView('new')) : (close(), onAuth('register'))}><Plus size={14} /> Publicar mi servicio</button>
      </div>}</>}
  </div></div>
}
