import { useState } from 'react'
import { activeWorkout, db, defaultPrefs, finishWorkout, startWorkout, type Data, type Prefs } from './db'
import { DAY } from './scores'
import { ago, muscleStats, needsWork, why } from './stats'
import { daysBetween } from './scores'
import { go, NumField, parse, Sheet, toast } from './ui'

export function Welcome({ prefs }: { prefs: Prefs }) {
  const start = (target: number) => db.prefs.put({ ...defaultPrefs(target), rest: prefs.rest, onboarded: true })
  return <main className="screen welcome"><h1>Setje</h1>
    <p className="lead">Log je sets, zie welke spiergroep achterloopt en weet wat je volgende keer doet.</p>
    <ul>
      <li>Alles blijft op dit toestel. Geen account, geen kosten, geen internet nodig.</li>
      <li>Na elke set tik je aan hoeveel reps je er nog had gekund. Dat heet RIR en stuurt je voorstel.</li>
      <li>De voorstellen zijn geen medisch advies. Stop bij pijn.</li>
    </ul>
    <h2>Hoe lang train je al?</h2>
    <button className="primary" onClick={() => start(6)}>Minder dan een jaar</button>
    <button className="primary" onClick={() => start(12)}>Langer dan een jaar</button>
    <p className="muted">Dit bepaalt je weekdoel: 6 of 12 sets per spiergroep. Je kunt het later per spier aanpassen.</p>
  </main>
}

export function Today({ data }: { data: Data }) {
  const [cardio, setCardio] = useState(false)
  const active = activeWorkout(data.workouts, data.sets)
  const now = active ? data.sets.filter(s => s.workoutId === active.id) : []
  const list = active ? [...new Set([...active.plan, ...now.map(s => s.exerciseId)])].filter(id => data.byId.has(id)) : []
  const advice = needsWork(muscleStats(data)).slice(0, 3)
  const last = data.workouts.find(w => w !== active && data.sets.some(s => s.workoutId === w.id))
  const lastIds = last ? [...new Set(data.sets.filter(s => s.workoutId === last.id).map(s => s.exerciseId))].filter(id => data.byId.has(id)) : []
  const recent = [...new Set(data.sets.map(s => s.exerciseId).reverse())].filter(id => data.byId.has(id) && !list.includes(id)).slice(0, 6)
  const overdue = data.sets.length > 0 && Date.now() - Math.max(data.prefs.lastBackup, data.sets[0].at) > 14 * DAY
  const ios = /iPhone|iPad/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches

  return <>
    <h1>Vandaag</h1>
    {ios && <p className="note">Zet de app op je beginscherm: tik in Safari op Deel en dan op “Zet op beginscherm”. Zo wist je iPhone je trainingen niet.</p>}
    {overdue && <p className="note">Je laatste back-up is meer dan twee weken oud. <a href="#/instellingen">Maak een back-up</a></p>}
    {active ? <section><h2>Bezig met trainen</h2>
      <ul className="list">{list.map(id => { const n = now.filter(s => s.exerciseId === id && !s.warmup).length
        return <li key={id}><a href={`#/log/${id}`}><strong>{data.byId.get(id)!.name}</strong><span>{n ? `${n} ${n === 1 ? 'set' : 'sets'}` : 'nog te doen'}</span></a></li> })}</ul>
      <button className="primary" onClick={() => go('kies')}>Oefening toevoegen</button>
      <button onClick={async () => { await finishWorkout(active); toast(now.length ? 'Training bewaard' : 'Lege training gewist') }}>Training afronden</button>
    </section> : <section>
      <button className="primary" onClick={() => go('kies')}>Training starten</button>
      {last && lastIds.length > 0 && <button onClick={() => startWorkout(lastIds)}>Herhaal vorige training
        <small>{lastIds.slice(0, 3).map(id => data.byId.get(id)!.name).join(', ')}{lastIds.length > 3 && ` en ${lastIds.length - 3} meer`}</small></button>}
    </section>}
    {data.sets.length > 0 && advice.length > 0 && <section><h2>Deze spieren vragen aandacht</h2>
      <ul className="list">{advice.map(m => <li key={m.id}><a href={`#/kies/${m.id}`}><strong>{m.name}</strong><span>{why(m)}</span></a></li>)}</ul></section>}
    {recent.length > 0 && <section><h2>Recente oefeningen</h2>
      <ul className="list">{recent.map(id => <li key={id}><a href={`#/log/${id}`}><strong>{data.byId.get(id)!.name}</strong>
        <span>{ago(daysBetween(data.sets.findLast(s => s.exerciseId === id)!.at, Date.now()))}</span></a></li>)}</ul></section>}
    <button onClick={() => setCardio(true)}>Cardio toevoegen</button>
    {cardio && <CardioSheet onClose={() => setCardio(false)} />}
  </>
}

function CardioSheet({ onClose }: { onClose: () => void }) {
  const [type, setType] = useState('Loopband'), [min, setMin] = useState('20'), [km, setKm] = useState(''), [error, setError] = useState('')
  const save = async () => {
    const minutes = parse(min), dist = km.trim() ? parse(km) : null
    if (!(minutes > 0 && minutes <= 1440)) return setError('Vul het aantal minuten in.')
    if (dist !== null && !(dist <= 1000)) return setError('Vul een geldige afstand in, of laat het veld leeg.')
    await db.cardio.add({ id: crypto.randomUUID(), at: Date.now(), type, minutes, km: dist })
    toast('Cardio bewaard')
    onClose()
  }
  return <Sheet title="Cardio" onClose={onClose}>
    <label className="field">Toestel<select value={type} onChange={e => setType(e.target.value)}>{['Loopband', 'Fiets', 'Crosstrainer', 'Roeitoestel', 'Buiten lopen', 'Andere'].map(t => <option key={t}>{t}</option>)}</select></label>
    <NumField label="Minuten" value={min} onChange={setMin} step={5} />
    <NumField label="Kilometer (mag leeg)" value={km} onChange={setKm} step={0.5} />
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary" onClick={save}>Opslaan</button></Sheet>
}
