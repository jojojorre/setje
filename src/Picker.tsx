import { useState } from 'react'
import models from './data/models.json'
import { db, MUSCLES, type Data, type Exercise } from './db'
import { STRONG } from './plan'
import { setText } from './stats'
import { go, Head, Icon, NumField, parse, Sheet, Tile, toCenter } from './ui'

export const clean = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const LOADS = { external: 'Gewicht en reps', bodyweight: 'Lichaamsgewicht', assisted: 'Met ondersteuning', duration: 'Op tijd' }
const UNITS = { external: 'kg', bodyweight: 'kg extra', assisted: 'kg hulp', duration: '' }

/** Zoekveld met hoogstens zes treffers; zonder zoekwoord toont het de voorgestelde oefeningen. */
export function Search({ data, label, skip, first = [], onPick }: { data: Data; label: string; skip: string[]; first?: string[]; onPick: (e: Exercise) => void }) {
  const [q, setQ] = useState(''), words = clean(q).split(' ').filter(Boolean)
  const hits = (words.length ? data.exercises.filter(e => words.every(w => clean(`${e.name} ${e.tool}`).includes(w))) : [...new Set(first)].flatMap(id => data.byId.get(id) ?? [])).filter(e => !skip.includes(e.id)).slice(0, 6)
  return <><label className="field">{label}<input type="search" value={q} placeholder="Zoek een oefening" onChange={e => setQ(e.target.value)} /></label>
    {hits.length > 0 && <ul className="rows">{hits.map(e => <li key={e.id}><button onClick={() => { onPick(e); setQ('') }}><Tile ex={e} /><div className="two"><strong>{e.name}</strong><span>{e.tool}</span></div><Icon name="plus" /></button></li>)}</ul>}
    {words.length > 0 && !hits.length && <p className="muted">Niets gevonden. Probeer een ander woord.</p>}</>
}

// Privépagina op claude.ai: zonder toegang kan niemand anders ze openen.
const PHOTO = 'https://claude.ai/artifact/PQ8MchYKd9SQNS7193UMPn'

/** Een gekozen oefening; brand is ingevuld bij een merktoestel. */
interface Choice { ex: Exercise; name: string; brand?: string }

export function Picker({ data, muscle }: { data: Data; muscle: string }) {
  const [q, setQ] = useState(''), [m, setM] = useState(muscle in MUSCLES ? muscle : ''), [own, setOwn] = useState(false)
  // Na een foto bevestig je de gekozen oefening. sessionStorage onthoudt dat als iOS de app herlaadt.
  const [photo, setPhoto] = useState(() => sessionStorage.getItem('foto') === '1'), [check, setCheck] = useState<Choice | null>(null)
  const waitForPhoto = (on: boolean) => { sessionStorage.setItem('foto', on ? '1' : '0'); setPhoto(on) }
  const words = clean(q).split(' ').filter(Boolean)
  const hit = (s: string) => { const c = clean(s); return words.every(w => c.includes(w)) }
  const lastOf = new Map(data.sets.filter(s => !s.warmup).map(s => [s.exerciseId, s])), used = new Set(data.sets.map(s => s.exerciseId))
  const rank = (e: Exercise) => (used.has(e.id) ? 4 : 0) + (m && e.muscles[m] === 1 ? (STRONG.has(e.id) ? 3.5 : 2) : 0) + (e.start || data.own.includes(e) ? 1 : 0)
  const filtered = data.exercises.filter(e => (!m || m in e.muscles) && (!words.length || hit(`${e.name} ${e.tool} ${Object.keys(e.muscles).map(k => MUSCLES[k]).join(' ')}`)))
    .sort((a, b) => rank(b) - rank(a))
  const short = !words.length && !m ? filtered.filter(e => rank(e) > 0) : filtered
  const brands = words.length ? models.filter(x => hit(`${x.brand} ${x.name}`)).flatMap(x => x.ids.map(id => ({ ...x, ex: data.byId.get(id)! }))).filter(x => !m || m in x.ex.muscles).slice(0, 30) : []

  // Kies je een merktoestel, dan krijgt dat meteen zijn eigen gewichten.
  const pickBrand = async (brand: string, name: string, ex: Exercise) => {
    const full = `${brand.split(' / ')[0]} ${name}`
    const known = data.machines.find(x => x.exerciseId === ex.id && x.name === full)
    // Een vaste id, zodat een dubbele tik geen tweede toestel maakt.
    const id = known?.id ?? `${ex.id}~${clean(full).replaceAll(' ', '-')}`
    if (!known) await db.machines.add({ id, exerciseId: ex.id, name: full, step: ex.step, note: '' }).catch(e => { if (e.name !== 'ConstraintError') throw e })
    go(`log/${ex.id}/${id}`)
  }
  const open = (c: Choice) => { waitForPhoto(false); if (c.brand) void pickBrand(c.brand, c.name, c.ex); else go(`log/${c.ex.id}`) }
  const choose = (c: Choice) => photo ? setCheck(c) : open(c)
  return <>
    <Head title="Oefeningen" back />
    <div className="searchbox"><Icon name="search" /><input type="search" className="search" placeholder="Zoek oefening of toestel" aria-label="Zoek een oefening" value={q} onChange={e => setQ(e.target.value)} /></div>
    {photo && <div className="tip card"><div className="two"><strong>Welke naam gaf de foto?</strong><span>Zoek die hierboven op. Daarna bevestig je de oefening.</span></div><button className="quiet" onClick={() => waitForPhoto(false)}>Stoppen</button></div>}
    <div className="scroller filters" role="group" aria-label="Spiergroep">{[['', 'Alle'], ...Object.entries(MUSCLES)].map(([k, v]) => <button key={k} aria-pressed={m === k} ref={m === k ? toCenter : undefined} onClick={() => setM(k)}>{v}</button>)}</div>
    {m && short.some(e => STRONG.has(e.id)) && <p className="muted">Een sterke keuze rekt de spier goed, is stabiel en laat je makkelijk gewicht opbouwen. Voelt een andere oefening beter, dan is die ook goed.</p>}
    <ul className="list">{short.map(e => { const last = lastOf.get(e.id)
      return <li key={e.id}><a href={`#/log/${e.id}`} onClick={x => { x.preventDefault(); choose({ ex: e, name: e.name }) }}><Tile ex={e} /><div className="two"><strong>{e.name}</strong>
        <span>{STRONG.has(e.id) && 'Sterke keuze · '}{e.tool} · {Object.entries(e.muscles).filter(([, f]) => f === 1).map(([k]) => MUSCLES[k]).join(', ')}{last && ` · ${setText({ ...last, rir: null }, e.load)}`}</span></div><Icon name="next" /></a></li> })}</ul>
    {brands.length > 0 && <><h2>Naam op het toestel</h2><ul className="list">{brands.map(x => <li key={x.brand + x.name + x.ex.id}>
      <button onClick={() => choose(x)}><Tile ex={x.ex} /><div className="two"><strong>{x.name}</strong><span>{x.brand} · {x.ex.name}</span></div><Icon name="next" /></button></li>)}</ul></>}
    {!short.length && !brands.length && <p>Niets gevonden. Probeer een ander woord of maak zelf een oefening.</p>}
    {!words.length && !m && <p className="muted">Dit is een korte lijst. Zoek of kies een spiergroep voor alle {data.exercises.length} oefeningen.</p>}
    {data.prefs.photo && !photo && <a className="tip card" href={PHOTO} target="_blank" rel="noopener noreferrer" onClick={() => waitForPhoto(true)}><div className="two"><strong>Toestel herkennen met een foto</strong><span>Opent Claude. Kom daarna terug en zoek de naam hier op.</span></div><Icon name="next" /></a>}
    <button onClick={() => setOwn(true)}>Eigen oefening maken</button>
    {check && <Sheet title="Is dit jouw toestel?" onClose={() => setCheck(null)}><div className="line chosen"><Tile ex={check.ex} /><div className="two"><strong>{check.name}</strong><span>{check.brand ? `${check.brand} · ${check.ex.name}` : check.ex.tool}</span></div></div>
      <p>Een foto kan zich vergissen. Vergelijk de naam met het toestel voor je.</p>
      <button className="primary" onClick={() => open(check)}>Ja, dit is het</button><button onClick={() => setCheck(null)}>Nee, iets anders kiezen</button></Sheet>}
    {own && <OwnExercise name={q} onClose={() => setOwn(false)} />}
  </>
}

function OwnExercise({ name: first, onClose }: { name: string; onClose: () => void }) {
  const [name, setName] = useState(first), [load, setLoad] = useState<Exercise['load']>('external'), [main, setMain] = useState('borst'), [help, setHelp] = useState('')
  const [id] = useState(() => 'eigen-' + crypto.randomUUID()), [min, setMin] = useState('8'), [max, setMax] = useState('12'), [error, setError] = useState('')
  const save = async () => {
    const lo = parse(min), hi = parse(max)
    if (!name.trim()) return setError('Geef de oefening een naam.')
    if (!(Number.isInteger(lo) && Number.isInteger(hi) && lo >= 1 && hi > lo && hi <= 600)) return setError('Het maximum moet hoger zijn dan het minimum.')
    await db.exercises.put({ id, name: name.trim().slice(0, 80), tool: 'Eigen oefening', load, min: lo, max: hi, step: load === 'duration' ? 0 : 2.5, unit: UNITS[load], muscles: { ...(help && { [help]: .5 }), [main]: 1 }, start: true })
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
