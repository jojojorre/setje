import { useState } from 'react'
import models from './data/models.json'
import { db, MUSCLES, type Data, type Exercise } from './db'
import { go, NumField, parse, Sheet } from './ui'

const clean = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const LOADS = { external: 'Gewicht en reps', bodyweight: 'Lichaamsgewicht', assisted: 'Met ondersteuning', duration: 'Op tijd' }
const UNITS = { external: 'kg', bodyweight: 'kg extra', assisted: 'kg hulp', duration: '' }

export function Picker({ data, muscle }: { data: Data; muscle: string }) {
  const [q, setQ] = useState(''), [m, setM] = useState(muscle in MUSCLES ? muscle : ''), [own, setOwn] = useState(false)
  const words = clean(q).split(' ').filter(Boolean)
  const hit = (s: string) => { const c = clean(s); return words.every(w => c.includes(w)) }
  const used = new Set(data.sets.map(s => s.exerciseId))
  const rank = (e: Exercise) => (used.has(e.id) ? 4 : 0) + (m && e.muscles[m] === 1 ? 2 : 0) + (e.start || data.own.includes(e) ? 1 : 0)
  const filtered = data.exercises.filter(e => (!m || m in e.muscles) && (!words.length || hit(`${e.name} ${e.tool} ${Object.keys(e.muscles).map(k => MUSCLES[k]).join(' ')}`)))
    .sort((a, b) => rank(b) - rank(a))
  const short = !words.length && !m ? filtered.filter(e => rank(e) > 0) : filtered
  const brands = words.length ? models.filter(x => hit(`${x.brand} ${x.name}`)).flatMap(x => x.ids.map(id => ({ ...x, ex: data.byId.get(id)! }))).filter(x => !m || m in x.ex.muscles).slice(0, 30) : []

  // Kies je een merktoestel, dan krijgt dat meteen zijn eigen gewichten.
  const pickBrand = async (brand: string, name: string, ex: Exercise) => {
    const full = `${brand.split(' / ')[0]} ${name}`
    const known = data.machines.find(x => x.exerciseId === ex.id && x.name === full)
    const id = known?.id ?? crypto.randomUUID()
    if (!known) await db.machines.add({ id, exerciseId: ex.id, name: full, step: ex.step, note: '' })
    go(`log/${ex.id}/${id}`)
  }
  return <>
    <h1>Kies een oefening</h1>
    <input type="search" className="search" placeholder="Oefening, spier of naam op het toestel" aria-label="Zoek een oefening" value={q} onChange={e => setQ(e.target.value)} />
    <label className="field">Spiergroep<select value={m} onChange={e => setM(e.target.value)}><option value="">Alle spieren</option>{Object.entries(MUSCLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
    <ul className="list">{short.map(e => <li key={e.id}><a href={`#/log/${e.id}`}><strong>{e.name}</strong>
      <span>{e.tool} · {Object.entries(e.muscles).filter(([, f]) => f === 1).map(([k]) => MUSCLES[k]).join(', ')}</span></a></li>)}</ul>
    {brands.length > 0 && <><h2>Naam op het toestel</h2><ul className="list">{brands.map(x => <li key={x.brand + x.name + x.ex.id}>
      <button onClick={() => pickBrand(x.brand, x.name, x.ex)}><strong>{x.name}</strong><span>{x.brand} · {x.ex.name}</span></button></li>)}</ul></>}
    {!short.length && !brands.length && <p>Niets gevonden. Probeer een ander woord of maak zelf een oefening.</p>}
    {!words.length && !m && <p className="muted">Dit is een korte lijst. Zoek of kies een spiergroep voor alle {data.exercises.length} oefeningen.</p>}
    <button onClick={() => setOwn(true)}>Eigen oefening maken</button>
    {own && <OwnExercise name={q} onClose={() => setOwn(false)} />}
  </>
}

function OwnExercise({ name: first, onClose }: { name: string; onClose: () => void }) {
  const [name, setName] = useState(first), [load, setLoad] = useState<Exercise['load']>('external'), [main, setMain] = useState('borst'), [help, setHelp] = useState('')
  const [min, setMin] = useState('8'), [max, setMax] = useState('12'), [error, setError] = useState('')
  const save = async () => {
    const lo = parse(min), hi = parse(max)
    if (!name.trim()) return setError('Geef de oefening een naam.')
    if (!(Number.isInteger(lo) && Number.isInteger(hi) && lo >= 1 && hi > lo && hi <= 600)) return setError('Het maximum moet hoger zijn dan het minimum.')
    const id = 'eigen-' + crypto.randomUUID()
    await db.exercises.add({ id, name: name.trim().slice(0, 80), tool: 'Eigen oefening', load, min: lo, max: hi, step: load === 'duration' ? 0 : 2.5, unit: UNITS[load], muscles: { ...(help && { [help]: .5 }), [main]: 1 }, start: true })
    go(`log/${id}`)
  }
  const options = Object.entries(MUSCLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)
  return <Sheet title="Eigen oefening" onClose={onClose}>
    <label className="field">Naam<input value={name} maxLength={80} onChange={e => setName(e.target.value)} /></label>
    <label className="field">Soort<select value={load} onChange={e => { const l = e.target.value as Exercise['load']; setLoad(l); setMin(l === 'duration' ? '30' : '8'); setMax(l === 'duration' ? '60' : '12') }}>{Object.entries(LOADS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
    <label className="field">Hoofdspier<select value={main} onChange={e => setMain(e.target.value)}>{options}</select></label>
    <label className="field">Hulpspier<select value={help} onChange={e => setHelp(e.target.value)}><option value="">Geen</option>{options}</select></label>
    <NumField label={load === 'duration' ? 'Minimum seconden' : 'Minimum reps'} value={min} onChange={setMin} step={1} whole />
    <NumField label={load === 'duration' ? 'Maximum seconden' : 'Maximum reps'} value={max} onChange={setMax} step={1} whole />
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary" onClick={save}>Oefening maken</button></Sheet>
}
